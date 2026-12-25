# Mantle Distribution

Public launch artifacts for running a standalone [Mantle](https://usemantle.io) satellite inside your network:

- **Helm chart** (`helm/satellite`): Kubernetes / EKS install path
- **Terraform modules** (`terraform/satellite/ecs`, `terraform/satellite/eks`): AWS ECS Fargate and EKS
- **Pulumi components** (`pulumi/satellite`): `SatelliteEcs` and `SatelliteEks`

Full documentation: [docs.usemantle.io/data-governance/setup](https://docs.usemantle.io/data-governance/setup)

## Public ECR artifacts

No AWS account or registry authentication is required to pull:

| Artifact | Public URI |
| --- | --- |
| Container image (`linux/amd64` only) | `public.ecr.aws/usemantle/mantle-satellite` |
| OCI Helm chart (`0.1.0`) | `oci://public.ecr.aws/usemantle/charts/mantle-satellite` |

While AWS finishes activating the `usemantle` custom alias, both artifacts are also served from `public.ecr.aws/y5r0c5p9`.

## Generate a seed and public key

1. Generate a 32-byte seed encoded as standard base64:

```sh
export MANTLE_SATELLITE_SEED="$(openssl rand -base64 32)"
```

2. Derive the ML-DSA-65 public key using the public image:

```sh
docker run --rm \
  -e MANTLE_SATELLITE_SEED \
  public.ecr.aws/usemantle/mantle-satellite:latest keygen
```

Store the seed in your secret manager. Register only the public key under **Data Governance** > **Satellites** in Mantle.

## Helm (EKS)

```sh
helm upgrade --install satellite oci://public.ecr.aws/usemantle/charts/mantle-satellite \
  --version 0.1.0 \
  --namespace mantle-satellite --create-namespace \
  --set satellite.vpcId=<vpc-id> \
  --set satellite.awsRegion=<aws-region> \
  --set serviceAccount.roleArn=<irsa-role-arn> \
  --set secrets.seed=<seed>
```

- Set `secrets.existingSecret` instead of `secrets.seed` to reference an existing Kubernetes Secret containing `MANTLE_SATELLITE_SEED`.
- Set `image.repository` and `image.tag` to pull from a private mirror.
- Set `networkPolicy.enabled=false` on clusters that do not enforce NetworkPolicy.

## Terraform (ECS Fargate and EKS)

- `terraform/satellite/ecs`: Single `X86_64` Fargate task with no public IP assigned, outbound-only security group (DNS 53, HTTPS 443, database egress defaulting to the VPC CIDR), CloudWatch Logs, execution role, RDS discovery task role, and Secrets Manager seed secret (or existing `seed_secret_arn` holding the raw seed string).
- `terraform/satellite/eks`: Installs the ECR Public OCI Helm chart and accepts an existing `service_account_role_arn` or creates an IRSA role from `oidc_provider_arn` and `oidc_provider_url`.

```sh
terraform -chdir=terraform/satellite/ecs init -backend=false
terraform -chdir=terraform/satellite/ecs validate
terraform -chdir=terraform/satellite/eks init -backend=false
terraform -chdir=terraform/satellite/eks validate
```

## Pulumi (ECS Fargate and EKS)

`pulumi/satellite` exports `SatelliteEcs` (`ecs.ts`) and `SatelliteEks` (`eks.ts`), plus a standalone program (`index.ts`) that switches on `target` (`eks` by default, or `ecs`):

```sh
cd pulumi/satellite
npm install
pulumi stack init dev
pulumi config set target eks
pulumi config set vpcId <vpc-id>
pulumi config set oidcProviderArn <oidc-provider-arn>
pulumi config set oidcProviderUrl <oidc-provider-url>
pulumi config set --secret seed <seed>
pulumi up
```

For ECS Fargate, set `target` to `ecs` and provide `vpcId`, `subnetIds`, and `seed` (or `seedSecretArn`).

## Runtime and security

- Outbound-only WebSocket tunnel to `wss://tunnel.<region>.usemantle.io/v1/tunnels/connect` (never listens on an inbound port).
- Reports discovered database hosts and databases to `https://api.<region>.usemantle.io`.
- Targets `linux/amd64` (`x86-64`) only, runs as uid `65532` with all capabilities dropped, and writes key/health state under `/tmp`.
- AWS RDS discovery requires `rds:DescribeDBInstances`, `rds:DescribeDBClusters`, and `rds:DescribeDBSubnetGroups`.

## License

Apache-2.0. See [LICENSE](LICENSE).
