output "release_name" {
  value       = helm_release.this.name
  description = "Helm release name."
}

output "namespace" {
  value       = helm_release.this.namespace
  description = "Kubernetes namespace for the release."
}

output "status" {
  value       = helm_release.this.status
  description = "Helm release status."
}

output "service_account_name" {
  value       = local.service_account_name
  description = "Kubernetes ServiceAccount name."
}

output "irsa_role_arn" {
  value       = local.effective_role_arn
  description = "IRSA role ARN attached to the ServiceAccount when configured or created."
}
