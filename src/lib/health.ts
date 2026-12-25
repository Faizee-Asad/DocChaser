export interface HealthPayload {
  status: "ok";
  app: "docchaser";
  version: string;
  region: string;
  timestamp: string;
}

const ALLOWED_DEFAULT_REGION = "ap-south-1";

export function getHealthPayload(now: Date = new Date()): HealthPayload {
  const configuredRegion =
    process.env.BUCKET_REGION ||
    process.env.AWS_REGION ||
    ALLOWED_DEFAULT_REGION;

  return {
    status: "ok",
    app: "docchaser",
    version: "0.1.0",
    region: configuredRegion,
    timestamp: now.toISOString(),
  };
}
