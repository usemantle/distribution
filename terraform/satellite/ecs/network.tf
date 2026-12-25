data "aws_region" "current" {}

data "aws_vpc" "this" {
  id = var.vpc_id
}

resource "aws_security_group" "this" {
  name        = var.name
  description = "Outbound-only security group for the Mantle satellite."
  vpc_id      = var.vpc_id
  tags        = var.tags
}

resource "aws_vpc_security_group_egress_rule" "dns_udp" {
  security_group_id = aws_security_group.this.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "udp"
  from_port         = 53
  to_port           = 53
  tags              = var.tags
}

resource "aws_vpc_security_group_egress_rule" "dns_tcp" {
  security_group_id = aws_security_group.this.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 53
  to_port           = 53
  tags              = var.tags
}

resource "aws_vpc_security_group_egress_rule" "https" {
  security_group_id = aws_security_group.this.id
  cidr_ipv4         = "0.0.0.0/0"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  tags              = var.tags
}

resource "aws_vpc_security_group_egress_rule" "database_cidr" {
  count             = length(var.database_cidr_blocks) > 0 ? length(var.database_cidr_blocks) : 1
  security_group_id = aws_security_group.this.id
  cidr_ipv4         = length(var.database_cidr_blocks) > 0 ? var.database_cidr_blocks[count.index] : data.aws_vpc.this.cidr_block
  ip_protocol       = "tcp"
  from_port         = var.database_port
  to_port           = var.database_port
  tags              = var.tags
}

resource "aws_vpc_security_group_egress_rule" "database_sg" {
  count                        = length(var.database_security_group_ids)
  security_group_id            = aws_security_group.this.id
  referenced_security_group_id = var.database_security_group_ids[count.index]
  ip_protocol                  = "tcp"
  from_port                    = var.database_port
  to_port                      = var.database_port
  tags                         = var.tags
}
