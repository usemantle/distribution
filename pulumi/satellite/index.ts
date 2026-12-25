import * as pulumi from "@pulumi/pulumi"
import { SatelliteEcs } from "./ecs.ts"
import { SatelliteEks } from "./eks.ts"

const config = new pulumi.Config()
const target = config.get("target") ?? "eks"

const optional = <T extends Record<string, unknown>>(
  key: keyof T,
  value: T[keyof T] | undefined,
): Partial<T> => (value === undefined ? {} : ({ [key]: value } as Partial<T>))

function createSatellite() {
  if (target === "ecs") {
    const name = config.get("name") ?? "mantle-satellite"
    const satellite = new SatelliteEcs(name, {
      vpcId: config.require("vpcId"),
      subnetIds: config.requireObject<string[]>("subnetIds"),
      region: config.get("region") ?? "us",
      ...optional("imageRepository", config.get("imageRepository")),
      ...optional("imageTag", config.get("imageTag")),
      ...optional("seed", config.getSecret("seed")),
      ...optional("seedSecretArn", config.get("seedSecretArn")),
      ...optional("clusterArn", config.get("clusterArn")),
      ...optional("logRetentionDays", config.getNumber("logRetentionDays")),
      ...optional("cpu", config.getNumber("cpu")),
      ...optional("memory", config.getNumber("memory")),
      ...optional("databaseCidrBlocks", config.getObject<string[]>("databaseCidrs")),
      ...optional("databasePort", config.getNumber("databasePort")),
      ...optional(
        "databaseSecurityGroupIds",
        config.getObject<string[]>("databaseSecurityGroupIds"),
      ),
    })
    return {
      target: "ecs",
      clusterArn: satellite.clusterArn,
      serviceName: satellite.serviceName,
      taskDefinitionArn: satellite.taskDefinitionArn,
      securityGroupId: satellite.securityGroupId,
      taskRoleArn: satellite.taskRoleArn,
      executionRoleArn: satellite.executionRoleArn,
      seedSecretArn: satellite.seedSecretArn,
      logGroupName: satellite.logGroupName,
    }
  }

  if (target !== "eks") {
    throw new Error(`unsupported target ${target}; expected eks or ecs`)
  }

  const satellite = new SatelliteEks("satellite", {
    vpcId: config.require("vpcId"),
    namespace: config.get("namespace") ?? "mantle-satellite",
    region: config.get("region") ?? "us",
    networkPolicyEnabled: config.getBoolean("networkPolicyEnabled") ?? true,
    ...optional("chartVersion", config.get("chartVersion")),
    ...optional("imageRepository", config.get("imageRepository")),
    ...optional("imageTag", config.get("imageTag")),
    ...optional("seed", config.getSecret("seed")),
    ...optional("existingSecret", config.get("existingSecret")),
    ...optional("awsRegion", config.get("awsRegion")),
    ...optional("oidcProviderArn", config.get("oidcProviderArn")),
    ...optional("oidcProviderUrl", config.get("oidcProviderUrl")),
    ...optional("serviceAccountRoleArn", config.get("serviceAccountRoleArn")),
    ...optional("databaseCidrs", config.getObject<string[]>("databaseCidrs")),
    ...optional("databasePort", config.getNumber("databasePort")),
  })
  return {
    target: "eks",
    namespace: satellite.namespace,
    releaseName: satellite.releaseName,
    serviceAccountName: satellite.serviceAccountName,
    irsaRoleArn: satellite.irsaRoleArn,
  }
}

export const outputs = createSatellite()
