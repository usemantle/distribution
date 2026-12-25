locals {
  values = {
    image = {
      repository  = var.image_repository
      tag         = var.image_tag
      pullSecrets = var.image_pull_secrets
    }
    satellite = {
      region    = var.region
      vpcId     = var.vpc_id
      awsRegion = local.aws_region
    }
    secrets = {
      existingSecret = var.existing_secret
      seed           = var.existing_secret == "" ? var.seed : ""
    }
    serviceAccount = {
      create      = true
      name        = local.service_account_name
      annotations = var.service_account_annotations
      roleArn     = local.effective_role_arn
    }
    networkPolicy = {
      enabled       = var.network_policy_enabled
      databasePort  = var.database_port
      databaseCidrs = local.database_cidrs
    }
  }
}

resource "helm_release" "this" {
  name             = var.name
  namespace        = var.namespace
  create_namespace = var.create_namespace
  repository       = "oci://public.ecr.aws/usemantle/charts"
  chart            = "mantle-satellite"
  version          = var.chart_version
  values           = [yamlencode(local.values)]

  depends_on = [aws_iam_role_policy.rds_discovery]

  lifecycle {
    precondition {
      condition     = var.existing_secret != "" || var.seed != ""
      error_message = "seed is required when existing_secret is empty."
    }
    precondition {
      condition     = var.service_account_role_arn != "" || (var.oidc_provider_arn != "" && var.oidc_provider_url != "")
      error_message = "service_account_role_arn or both oidc_provider_arn and oidc_provider_url must be set."
    }
  }
}
