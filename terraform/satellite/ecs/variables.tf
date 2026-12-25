variable "name" {
  type        = string
  default     = "mantle-satellite"
  description = "Base name for ECS, IAM, security group, log group and secret resources."
}

variable "vpc_id" {
  type        = string
  description = "VPC id where the satellite Fargate task runs."
}

variable "subnet_ids" {
  type        = list(string)
  description = "Private subnet ids with outbound access to Mantle and the target databases."
}

variable "seed" {
  type        = string
  default     = ""
  sensitive   = true
  description = "ML-DSA-65 seed as standard base64 of 32 bytes. Required unless seed_secret_arn is set."
}

variable "seed_secret_arn" {
  type        = string
  default     = ""
  description = "Existing Secrets Manager secret ARN holding the raw ML-DSA-65 seed string. When empty, the module creates one from seed."
}

variable "image_repository" {
  type        = string
  default     = "public.ecr.aws/usemantle/mantle-satellite"
  description = "Container image repository for mantle-satellite."
}

variable "image_tag" {
  type        = string
  default     = "latest"
  description = "Container image tag."
}

variable "region" {
  type        = string
  default     = "us"
  description = "Mantle residency region used to derive tunnel and API URLs."
}

variable "cluster_arn" {
  type        = string
  default     = ""
  description = "Existing ECS cluster ARN. When empty, the module creates one."
}

variable "log_retention_days" {
  type        = number
  default     = 14
  description = "Retention in days for the CloudWatch Logs group."
}

variable "cpu" {
  type        = number
  default     = 256
  description = "Fargate task CPU units."
}

variable "memory" {
  type        = number
  default     = 512
  description = "Fargate task memory in MiB."
}

variable "database_port" {
  type        = number
  default     = 5432
  description = "Database TCP port admitted by the security group egress rules."
}

variable "database_cidr_blocks" {
  type        = list(string)
  default     = []
  description = "CIDRs the task may dial on database_port. Empty defaults to the VPC CIDR."
}

variable "database_security_group_ids" {
  type        = list(string)
  default     = []
  description = "Optional database security group ids admitted on database_port."
}

variable "tags" {
  type        = map(string)
  default     = {}
  description = "Tags applied to created AWS resources."
}
