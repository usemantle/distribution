data "aws_region" "current" {}

data "aws_vpc" "this" {
  count = length(var.database_cidrs) == 0 ? 1 : 0
  id    = var.vpc_id
}

locals {
  service_account_name = var.service_account_name != "" ? var.service_account_name : var.name
  aws_region           = var.aws_region != "" ? var.aws_region : data.aws_region.current.name
  database_cidrs = (
    length(var.database_cidrs) > 0
    ? var.database_cidrs
    : (length(data.aws_vpc.this) > 0 ? [data.aws_vpc.this[0].cidr_block] : [])
  )
  create_irsa_role   = var.oidc_provider_arn != "" && var.service_account_role_arn == ""
  irsa_role_name     = var.irsa_role_name != "" ? var.irsa_role_name : "${var.name}-satellite"
  oidc_provider_host = trimprefix(var.oidc_provider_url, "https://")
  effective_role_arn = (
    var.service_account_role_arn != ""
    ? var.service_account_role_arn
    : (local.create_irsa_role ? aws_iam_role.irsa[0].arn : "")
  )
}

data "aws_iam_policy_document" "irsa_trust" {
  count = local.create_irsa_role ? 1 : 0

  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRoleWithWebIdentity"]

    principals {
      type        = "Federated"
      identifiers = [var.oidc_provider_arn]
    }

    condition {
      test     = "StringEquals"
      variable = "${local.oidc_provider_host}:sub"
      values   = ["system:serviceaccount:${var.namespace}:${local.service_account_name}"]
    }

    condition {
      test     = "StringEquals"
      variable = "${local.oidc_provider_host}:aud"
      values   = ["sts.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "irsa" {
  count              = local.create_irsa_role ? 1 : 0
  name               = local.irsa_role_name
  assume_role_policy = data.aws_iam_policy_document.irsa_trust[0].json
  tags               = var.tags

  lifecycle {
    precondition {
      condition     = var.oidc_provider_url != ""
      error_message = "oidc_provider_url must be set when oidc_provider_arn is set and service_account_role_arn is empty."
    }
  }
}

data "aws_iam_policy_document" "rds_discovery" {
  count = local.create_irsa_role ? 1 : 0

  statement {
    sid    = "DiscoverDatabases"
    effect = "Allow"
    actions = [
      "rds:DescribeDBInstances",
      "rds:DescribeDBClusters",
      "rds:DescribeDBSubnetGroups",
    ]
    resources = ["*"]
  }
}

resource "aws_iam_role_policy" "rds_discovery" {
  count  = local.create_irsa_role ? 1 : 0
  name   = "${local.irsa_role_name}-rds-discovery"
  role   = aws_iam_role.irsa[0].id
  policy = data.aws_iam_policy_document.rds_discovery[0].json
}
