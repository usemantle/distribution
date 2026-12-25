resource "aws_secretsmanager_secret" "seed" {
  count = var.seed_secret_arn == "" ? 1 : 0
  name  = "${var.name}-seed"
  tags  = var.tags

  lifecycle {
    precondition {
      condition     = var.seed != ""
      error_message = "seed must be set when seed_secret_arn is empty."
    }
  }
}

resource "aws_secretsmanager_secret_version" "seed" {
  count         = var.seed_secret_arn == "" ? 1 : 0
  secret_id     = aws_secretsmanager_secret.seed[0].id
  secret_string = var.seed
}
