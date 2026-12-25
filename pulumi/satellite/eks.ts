import * as aws from "@pulumi/aws"
import * as k8s from "@pulumi/kubernetes"
import * as pulumi from "@pulumi/pulumi"

export type SatelliteEksArgs = {
  readonly vpcId: pulumi.Input<string>
  readonly namespace?: pulumi.Input<string>
  readonly createNamespace?: boolean
  readonly chartVersion?: string
  readonly imageRepository?: pulumi.Input<string>
  readonly imageTag?: pulumi.Input<string>
  readonly imagePullSecrets?: ReadonlyArray<{ readonly name: string }>
  readonly seed?: pulumi.Input<string>
  readonly existingSecret?: pulumi.Input<string>
  readonly region?: pulumi.Input<string>
  readonly awsRegion?: pulumi.Input<string>
  readonly oidcProviderArn?: pulumi.Input<string>
  readonly oidcProviderUrl?: pulumi.Input<string>
  readonly irsaRoleName?: pulumi.Input<string>
  readonly serviceAccountName?: pulumi.Input<string>
  readonly serviceAccountAnnotations?: pulumi.Input<Record<string, string>>
  readonly serviceAccountRoleArn?: pulumi.Input<string>
  readonly networkPolicyEnabled?: pulumi.Input<boolean>
  readonly databaseCidrs?: pulumi.Input<ReadonlyArray<string>>
  readonly databasePort?: pulumi.Input<number>
  readonly tags?: pulumi.Input<Record<string, pulumi.Input<string>>>
}

const defaultChart = "oci://public.ecr.aws/usemantle/charts/mantle-satellite"

const defaultChartVersion = "0.1.0"

const defaultImageRepository = "public.ecr.aws/usemantle/mantle-satellite"

export class SatelliteEks extends pulumi.ComponentResource {
  readonly release: k8s.helm.v3.Release
  readonly namespace: pulumi.Output<string>
  readonly releaseName: pulumi.Output<string>
  readonly serviceAccountName: pulumi.Output<string>
  readonly irsaRoleArn: pulumi.Output<string>

  constructor(name: string, args: SatelliteEksArgs, opts?: pulumi.ComponentResourceOptions) {
    super("mantle:distribution:SatelliteEks", name, {}, opts)

    const child: pulumi.CustomResourceOptions = { parent: this }
    const namespace = pulumi.output(args.namespace ?? "mantle-satellite")
    const serviceAccountName = pulumi.output(args.serviceAccountName ?? name)
    const existingSecret = pulumi.output(args.existingSecret ?? "")
    const awsRegion =
      args.awsRegion !== undefined
        ? pulumi.output(args.awsRegion)
        : aws.getRegionOutput(undefined, { parent: this }).name
    const tags = args.tags ?? {}

    if (args.existingSecret === undefined && args.seed === undefined) {
      throw new Error("seed must be set when existingSecret is not provided")
    }

    const databaseCidrs: pulumi.Output<ReadonlyArray<string>> =
      args.databaseCidrs !== undefined
        ? pulumi.output(args.databaseCidrs)
        : aws.ec2.getVpcOutput({ id: args.vpcId }, { parent: this }).cidrBlock.apply((c) => [c])

    let irsaRoleArn: pulumi.Output<string>
    let irsaDependencies: pulumi.Resource[]
    if (args.serviceAccountRoleArn !== undefined) {
      irsaRoleArn = pulumi.output(args.serviceAccountRoleArn)
      irsaDependencies = []
    } else if (args.oidcProviderArn !== undefined) {
      if (args.oidcProviderUrl === undefined) {
        throw new Error(
          "oidcProviderUrl must be set when oidcProviderArn is set and serviceAccountRoleArn is empty",
        )
      }
      const roleName = args.irsaRoleName ?? `${name}-satellite`
      const providerHost = pulumi
        .output(args.oidcProviderUrl)
        .apply((url) => url.replace(/^https:\/\//, ""))
      const trustPolicy = aws.iam.getPolicyDocumentOutput({
        statements: [
          {
            effect: "Allow",
            actions: ["sts:AssumeRoleWithWebIdentity"],
            principals: [{ type: "Federated", identifiers: [args.oidcProviderArn] }],
            conditions: [
              {
                test: "StringEquals",
                variable: pulumi.interpolate`${providerHost}:sub`,
                values: [
                  pulumi.interpolate`system:serviceaccount:${namespace}:${serviceAccountName}`,
                ],
              },
              {
                test: "StringEquals",
                variable: pulumi.interpolate`${providerHost}:aud`,
                values: ["sts.amazonaws.com"],
              },
            ],
          },
        ],
      })
      const role = new aws.iam.Role(
        `${name}-irsa`,
        {
          name: roleName,
          assumeRolePolicy: trustPolicy.json,
          tags,
        },
        child,
      )
      const discoveryPolicy = aws.iam.getPolicyDocumentOutput({
        statements: [
          {
            sid: "DiscoverDatabases",
            effect: "Allow",
            actions: [
              "rds:DescribeDBInstances",
              "rds:DescribeDBClusters",
              "rds:DescribeDBSubnetGroups",
            ],
            resources: ["*"],
          },
        ],
      })
      const rdsDiscoveryRolePolicy = new aws.iam.RolePolicy(
        `${name}-rds-discovery`,
        {
          name: pulumi.interpolate`${roleName}-rds-discovery`,
          role: role.id,
          policy: discoveryPolicy.json,
        },
        child,
      )
      irsaRoleArn = role.arn
      irsaDependencies = [role, rdsDiscoveryRolePolicy]
    } else {
      throw new Error(
        "serviceAccountRoleArn or both oidcProviderArn and oidcProviderUrl must be set",
      )
    }

    this.release = new k8s.helm.v3.Release(
      name,
      {
        name,
        chart: defaultChart,
        version: args.chartVersion ?? defaultChartVersion,
        namespace,
        createNamespace: args.createNamespace ?? true,
        values: {
          image: {
            repository: args.imageRepository ?? defaultImageRepository,
            tag: args.imageTag ?? "",
            pullSecrets: args.imagePullSecrets ?? [],
          },
          satellite: {
            region: args.region ?? "us",
            vpcId: args.vpcId,
            awsRegion,
          },
          secrets: {
            existingSecret,
            seed: existingSecret.apply((secret) =>
              secret === "" ? pulumi.secret(args.seed ?? "") : "",
            ),
          },
          serviceAccount: {
            create: true,
            name: serviceAccountName,
            annotations: args.serviceAccountAnnotations ?? {},
            roleArn: irsaRoleArn,
          },
          networkPolicy: {
            enabled: args.networkPolicyEnabled ?? true,
            databaseCidrs,
            databasePort: args.databasePort ?? 5432,
          },
        },
      },
      {
        ...child,
        ...(irsaDependencies.length === 0 ? {} : { dependsOn: irsaDependencies }),
      },
    )

    this.namespace = namespace
    this.releaseName = this.release.name
    this.serviceAccountName = serviceAccountName
    this.irsaRoleArn = irsaRoleArn

    this.registerOutputs({
      namespace: this.namespace,
      releaseName: this.releaseName,
      serviceAccountName: this.serviceAccountName,
      irsaRoleArn: this.irsaRoleArn,
    })
  }
}
