variable "name" {
  type        = string
  default     = "satellite"
  description = "Helm release name."
}

variable "namespace" {
  type        = string
  default     = "mantle-satellite"
  description = "Kubernetes namespace for the release."
}

variable "create_namespace" {
  type        = bool
  default     = true
  description = "Create the namespace when it does not exist."
}

variable "chart_version" {
  type        = string
  default     = "0.1.0"
  description = "Helm chart version."
}

variable "image_repository" {
  type        = string
  default     = "public.ecr.aws/usemantle/mantle-satellite"
  description = "Container image repository for mantle-satellite."
}

variable "image_tag" {
  type        = string
  default     = ""
  description = "Image tag. Empty uses the chart appVersion."
}

variable "image_pull_secrets" {
  type        = list(object({ name = string }))
  default     = []
  description = "Image pull secrets already present in the namespace."
}

variable "vpc_id" {
  type        = string
  description = "VPC id for RDS discovery and default database egress CIDR lookup."
}

variable "seed" {
  type        = string
  default     = ""
  sensitive   = true
  description = "ML-DSA-65 seed as standard base64 of 32 bytes. Required unless existing_secret is set."
}

variable "existing_secret" {
  type        = string
  default     = ""
  description = "Existing Secret that already holds MANTLE_SATELLITE_SEED. When set, the chart does not create a Secret."
}

variable "region" {
  type        = string
  default     = "us"
  description = "Mantle residency region used to derive tunnel and API URLs."
}

variable "aws_region" {
  type        = string
  default     = ""
  description = "AWS region for RDS discovery. Empty uses the current AWS provider region."
}

variable "oidc_provider_arn" {
  type        = string
  default     = ""
  description = "EKS OIDC provider ARN used to create an IRSA role when service_account_role_arn is empty."
}

variable "oidc_provider_url" {
  type        = string
  default     = ""
  description = "EKS OIDC provider URL (with or without https://) paired with oidc_provider_arn."
}

variable "irsa_role_name" {
  type        = string
  default     = ""
  description = "Optional IAM role name when creating the IRSA role."
}

variable "service_account_name" {
  type        = string
  default     = ""
  description = "Kubernetes ServiceAccount name. Empty defaults to var.name."
}

variable "service_account_annotations" {
  type        = map(string)
  default     = {}
  description = "Additional ServiceAccount annotations."
}

variable "service_account_role_arn" {
  type        = string
  default     = ""
  description = "Existing EKS IRSA role ARN. When set, no IAM role is created."
}

variable "network_policy_enabled" {
  type        = bool
  default     = true
  description = "Create a NetworkPolicy. Disable on clusters that do not enforce NetworkPolicy."
}

variable "database_cidrs" {
  type        = list(string)
  default     = []
  description = "CIDRs the satellite may dial on database_port. Empty defaults to the VPC CIDR."
}

variable "database_port" {
  type        = number
  default     = 5432
  description = "Database TCP port admitted by the NetworkPolicy."
}

variable "tags" {
  type        = map(string)
  default     = {}
  description = "Tags applied to created AWS IAM resources."
}
