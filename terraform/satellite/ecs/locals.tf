locals {
  aws_region = data.aws_region.current.name
  server_url = "wss://tunnel.${var.region}.usemantle.io/v1/tunnels/connect"
  api_url    = "https://api.${var.region}.usemantle.io"

  cluster_arn     = var.cluster_arn != "" ? var.cluster_arn : aws_ecs_cluster.this[0].arn
  seed_secret_arn = var.seed_secret_arn != "" ? var.seed_secret_arn : aws_secretsmanager_secret.seed[0].arn
  secret_arns     = [local.seed_secret_arn]

  environment = [
    { name = "MANTLE_SATELLITE_SERVER_URL", value = local.server_url },
    { name = "MANTLE_SATELLITE_API_URL", value = local.api_url },
    { name = "MANTLE_SATELLITE_NAME", value = var.name },
    { name = "MANTLE_SATELLITE_KEY_DIR", value = "/tmp/satellite" },
    { name = "MANTLE_SATELLITE_HEALTH_STATE_PATH", value = "/tmp/mantle-satellite-health.json" },
    { name = "MANTLE_SATELLITE_ENV_RESOLVER", value = "aws" },
    { name = "MANTLE_SATELLITE_VPC_ID", value = var.vpc_id },
    { name = "AWS_REGION", value = local.aws_region },
    { name = "AWS_DEFAULT_REGION", value = local.aws_region },
  ]

  secrets = [
    {
      name      = "MANTLE_SATELLITE_SEED"
      valueFrom = local.seed_secret_arn
    }
  ]
}
