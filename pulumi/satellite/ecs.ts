import * as aws from "@pulumi/aws"
import * as pulumi from "@pulumi/pulumi"

export type SatelliteEcsArgs = {
  readonly vpcId: pulumi.Input<string>
  readonly subnetIds: pulumi.Input<ReadonlyArray<pulumi.Input<string>>>
  readonly seed?: pulumi.Input<string>
  readonly seedSecretArn?: pulumi.Input<string>
  readonly imageRepository?: pulumi.Input<string>
  readonly imageTag?: pulumi.Input<string>
  readonly region?: pulumi.Input<string>
  readonly clusterArn?: pulumi.Input<string>
  readonly logRetentionDays?: pulumi.Input<number>
  readonly cpu?: pulumi.Input<number>
  readonly memory?: pulumi.Input<number>
  readonly databasePort?: pulumi.Input<number>
  readonly databaseCidrBlocks?: pulumi.Input<ReadonlyArray<pulumi.Input<string>>>
  readonly databaseSecurityGroupIds?: pulumi.Input<ReadonlyArray<pulumi.Input<string>>>
  readonly tags?: pulumi.Input<Record<string, pulumi.Input<string>>>
}

const defaultImageRepository = "public.ecr.aws/usemantle/mantle-satellite"

export class SatelliteEcs extends pulumi.ComponentResource {
  readonly clusterArn: pulumi.Output<string>
  readonly serviceName: pulumi.Output<string>
  readonly taskDefinitionArn: pulumi.Output<string>
  readonly securityGroupId: pulumi.Output<string>
  readonly taskRoleArn: pulumi.Output<string>
  readonly executionRoleArn: pulumi.Output<string>
  readonly seedSecretArn: pulumi.Output<string>
  readonly logGroupName: pulumi.Output<string>

  constructor(name: string, args: SatelliteEcsArgs, opts?: pulumi.ComponentResourceOptions) {
    super("mantle:distribution:SatelliteEcs", name, {}, opts)

    const child: pulumi.CustomResourceOptions = { parent: this }
    const tags = args.tags ?? {}
    const region = args.region ?? "us"
    const awsRegion = aws.getRegionOutput(undefined, { parent: this }).name
    const vpc = aws.ec2.getVpcOutput({ id: args.vpcId }, { parent: this })
    const databasePort = args.databasePort ?? 5432

    const databaseCidrBlocks =
      args.databaseCidrBlocks !== undefined
        ? pulumi.output(args.databaseCidrBlocks).apply((cidrs) => [...cidrs])
        : vpc.cidrBlock.apply((cidr) => [cidr])

    const securityGroup = new aws.ec2.SecurityGroup(
      `${name}-sg`,
      {
        name,
        description: "Outbound-only security group for the Mantle satellite.",
        vpcId: args.vpcId,
        tags,
      },
      child,
    )

    new aws.vpc.SecurityGroupEgressRule(
      `${name}-egress-dns-udp`,
      {
        securityGroupId: securityGroup.id,
        cidrIpv4: "0.0.0.0/0",
        ipProtocol: "udp",
        fromPort: 53,
        toPort: 53,
        tags,
      },
      child,
    )

    new aws.vpc.SecurityGroupEgressRule(
      `${name}-egress-dns-tcp`,
      {
        securityGroupId: securityGroup.id,
        cidrIpv4: "0.0.0.0/0",
        ipProtocol: "tcp",
        fromPort: 53,
        toPort: 53,
        tags,
      },
      child,
    )

    new aws.vpc.SecurityGroupEgressRule(
      `${name}-egress-https`,
      {
        securityGroupId: securityGroup.id,
        cidrIpv4: "0.0.0.0/0",
        ipProtocol: "tcp",
        fromPort: 443,
        toPort: 443,
        tags,
      },
      child,
    )

    const dbEgress = databaseCidrBlocks.apply((cidrs) => cidrs)
    new aws.vpc.SecurityGroupEgressRule(
      `${name}-egress-db-primary`,
      {
        securityGroupId: securityGroup.id,
        cidrIpv4: dbEgress.apply((cidrs) => cidrs[0] ?? "0.0.0.0/0"),
        ipProtocol: "tcp",
        fromPort: databasePort,
        toPort: databasePort,
        tags,
      },
      child,
    )

    if (args.databaseCidrBlocks !== undefined) {
      pulumi.output(args.databaseCidrBlocks).apply((cidrs) => {
        for (const [index, cidr] of cidrs.slice(1).entries()) {
          new aws.vpc.SecurityGroupEgressRule(
            `${name}-egress-db-${index + 1}`,
            {
              securityGroupId: securityGroup.id,
              cidrIpv4: cidr,
              ipProtocol: "tcp",
              fromPort: databasePort,
              toPort: databasePort,
              tags,
            },
            child,
          )
        }
      })
    }

    if (args.databaseSecurityGroupIds !== undefined) {
      pulumi.output(args.databaseSecurityGroupIds).apply((sgIds) => {
        for (const [index, sgId] of sgIds.entries()) {
          new aws.vpc.SecurityGroupEgressRule(
            `${name}-egress-db-sg-${index}`,
            {
              securityGroupId: securityGroup.id,
              referencedSecurityGroupId: sgId,
              ipProtocol: "tcp",
              fromPort: databasePort,
              toPort: databasePort,
              tags,
            },
            child,
          )
        }
      })
    }

    let seedSecretArn: pulumi.Output<string>
    let seedSecretVersion: aws.secretsmanager.SecretVersion | undefined
    if (args.seedSecretArn !== undefined) {
      seedSecretArn = pulumi.output(args.seedSecretArn)
    } else {
      if (args.seed === undefined) {
        throw new Error("seed must be set when seedSecretArn is not provided")
      }
      const seedSecret = new aws.secretsmanager.Secret(
        `${name}-seed`,
        {
          name: `${name}-seed`,
          tags,
        },
        child,
      )
      seedSecretVersion = new aws.secretsmanager.SecretVersion(
        `${name}-seed-version`,
        {
          secretId: seedSecret.id,
          secretString: pulumi.secret(args.seed),
        },
        child,
      )
      seedSecretArn = seedSecret.arn
    }

    const trustPolicy = aws.iam.getPolicyDocumentOutput({
      statements: [
        {
          effect: "Allow",
          actions: ["sts:AssumeRole"],
          principals: [{ type: "Service", identifiers: ["ecs-tasks.amazonaws.com"] }],
        },
      ],
    })

    const executionRole = new aws.iam.Role(
      `${name}-execution`,
      {
        name: `${name}-execution`,
        assumeRolePolicy: trustPolicy.json,
        tags,
      },
      child,
    )

    const executionPolicyAttachment = new aws.iam.RolePolicyAttachment(
      `${name}-execution-policy`,
      {
        role: executionRole.name,
        policyArn: "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy",
      },
      child,
    )

    const executionSecretsPolicy = aws.iam.getPolicyDocumentOutput({
      statements: [
        {
          sid: "ReadSatelliteSecrets",
          effect: "Allow",
          actions: ["secretsmanager:GetSecretValue"],
          resources: [seedSecretArn],
        },
      ],
    })

    const executionSecretsRolePolicy = new aws.iam.RolePolicy(
      `${name}-execution-secrets`,
      {
        name: `${name}-secrets`,
        role: executionRole.id,
        policy: executionSecretsPolicy.json,
      },
      child,
    )

    const taskRole = new aws.iam.Role(
      `${name}-task`,
      {
        name: `${name}-task`,
        assumeRolePolicy: trustPolicy.json,
        tags,
      },
      child,
    )

    const rdsDiscoveryPolicy = aws.iam.getPolicyDocumentOutput({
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
        name: `${name}-rds-discovery`,
        role: taskRole.id,
        policy: rdsDiscoveryPolicy.json,
      },
      child,
    )

    const logGroup = new aws.cloudwatch.LogGroup(
      `${name}-logs`,
      {
        name: `/aws/ecs/${name}`,
        retentionInDays: args.logRetentionDays ?? 14,
        tags,
      },
      child,
    )

    const clusterArn =
      args.clusterArn !== undefined
        ? pulumi.output(args.clusterArn)
        : new aws.ecs.Cluster(`${name}-cluster`, { name, tags }, child).arn

    const containerDefinitions = pulumi
      .all([
        pulumi.output(args.imageRepository ?? defaultImageRepository),
        pulumi.output(args.imageTag ?? "latest"),
        pulumi.output(region),
        pulumi.output(args.vpcId),
        awsRegion,
        seedSecretArn,
        logGroup.name,
      ])
      .apply(
        ([imageRepository, imageTag, regionCode, vpcId, currentRegion, seedRef, logGroupName]) => {
          const environment = [
            {
              name: "MANTLE_SATELLITE_SERVER_URL",
              value: `wss://tunnel.${regionCode}.usemantle.io/v1/tunnels/connect`,
            },
            {
              name: "MANTLE_SATELLITE_API_URL",
              value: `https://api.${regionCode}.usemantle.io`,
            },
            { name: "MANTLE_SATELLITE_NAME", value: name },
            { name: "MANTLE_SATELLITE_KEY_DIR", value: "/tmp/satellite" },
            {
              name: "MANTLE_SATELLITE_HEALTH_STATE_PATH",
              value: "/tmp/mantle-satellite-health.json",
            },
            { name: "MANTLE_SATELLITE_ENV_RESOLVER", value: "aws" },
            { name: "MANTLE_SATELLITE_VPC_ID", value: vpcId },
            { name: "AWS_REGION", value: currentRegion },
            { name: "AWS_DEFAULT_REGION", value: currentRegion },
          ]
          return JSON.stringify([
            {
              name: "satellite",
              image: `${imageRepository}:${imageTag}`,
              essential: true,
              user: "65532:65532",
              readonlyRootFilesystem: false,
              command: ["run"],
              environment,
              secrets: [{ name: "MANTLE_SATELLITE_SEED", valueFrom: seedRef }],
              linuxParameters: { capabilities: { drop: ["ALL"] } },
              healthCheck: {
                command: ["CMD", "mantle-satellite", "healthcheck"],
                interval: 10,
                timeout: 5,
                retries: 3,
                startPeriod: 30,
              },
              logConfiguration: {
                logDriver: "awslogs",
                options: {
                  "awslogs-group": logGroupName,
                  "awslogs-region": currentRegion,
                  "awslogs-stream-prefix": "satellite",
                },
              },
            },
          ])
        },
      )

    const taskDefinition = new aws.ecs.TaskDefinition(
      `${name}-task`,
      {
        family: name,
        requiresCompatibilities: ["FARGATE"],
        networkMode: "awsvpc",
        cpu: pulumi.output(args.cpu ?? 256).apply(String),
        memory: pulumi.output(args.memory ?? 512).apply(String),
        executionRoleArn: executionRole.arn,
        taskRoleArn: taskRole.arn,
        runtimePlatform: {
          operatingSystemFamily: "LINUX",
          cpuArchitecture: "X86_64",
        },
        containerDefinitions,
        tags,
      },
      child,
    )

    const service = new aws.ecs.Service(
      `${name}-service`,
      {
        name,
        cluster: clusterArn,
        taskDefinition: taskDefinition.arn,
        desiredCount: 1,
        launchType: "FARGATE",
        enableExecuteCommand: false,
        networkConfiguration: {
          subnets: pulumi.output(args.subnetIds).apply((subnets) => [...subnets]),
          securityGroups: [securityGroup.id],
          assignPublicIp: false,
        },
        tags,
      },
      {
        ...child,
        dependsOn: [
          executionPolicyAttachment,
          executionSecretsRolePolicy,
          rdsDiscoveryRolePolicy,
          ...(seedSecretVersion === undefined ? [] : [seedSecretVersion]),
        ],
      },
    )

    this.clusterArn = clusterArn
    this.serviceName = service.name
    this.taskDefinitionArn = taskDefinition.arn
    this.securityGroupId = securityGroup.id
    this.taskRoleArn = taskRole.arn
    this.executionRoleArn = executionRole.arn
    this.seedSecretArn = seedSecretArn
    this.logGroupName = logGroup.name

    this.registerOutputs({
      clusterArn: this.clusterArn,
      serviceName: this.serviceName,
      taskDefinitionArn: this.taskDefinitionArn,
      securityGroupId: this.securityGroupId,
      taskRoleArn: this.taskRoleArn,
      executionRoleArn: this.executionRoleArn,
      seedSecretArn: this.seedSecretArn,
      logGroupName: this.logGroupName,
    })
  }
}
