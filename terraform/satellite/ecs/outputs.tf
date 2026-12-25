output "cluster_arn" {
  value       = local.cluster_arn
  description = "ECS cluster ARN running the satellite service."
}

output "service_name" {
  value       = aws_ecs_service.this.name
  description = "ECS service name."
}

output "task_definition_arn" {
  value       = aws_ecs_task_definition.this.arn
  description = "ECS task definition ARN."
}

output "security_group_id" {
  value       = aws_security_group.this.id
  description = "Outbound-only security group id attached to the task."
}

output "task_role_arn" {
  value       = aws_iam_role.task.arn
  description = "IAM task role ARN."
}

output "execution_role_arn" {
  value       = aws_iam_role.execution.arn
  description = "IAM task execution role ARN."
}

output "seed_secret_arn" {
  value       = local.seed_secret_arn
  description = "Secrets Manager ARN holding MANTLE_SATELLITE_SEED."
}

output "log_group_name" {
  value       = aws_cloudwatch_log_group.this.name
  description = "CloudWatch Logs group name."
}
