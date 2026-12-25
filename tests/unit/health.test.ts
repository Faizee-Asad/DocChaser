import { afterEach, describe, expect, it, vi } from "vitest";
import { getHealthPayload } from "@/lib/health";

describe("getHealthPayload", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns ok payload with default ap-south-1 region and no extra keys", () => {
    vi.stubEnv("BUCKET_REGION", "");
    vi.stubEnv("AWS_REGION", "");
    vi.stubEnv("RATE_LIMIT_SALT", "super-secret-value-should-never-leak");

    const now = new Date("2026-12-25T12:00:00.000Z");
    const payload = getHealthPayload(now);

    expect(payload).toEqual({
      status: "ok",
      app: "docchaser",
      version: "0.1.0",
      region: "ap-south-1",
      timestamp: "2026-12-25T12:00:00.000Z",
    });
    expect(Object.keys(payload).sort()).toEqual([
      "app",
      "region",
      "status",
      "timestamp",
      "version",
    ]);
    expect(JSON.stringify(payload)).not.toContain("super-secret");
  });

  it("prefers BUCKET_REGION over AWS_REGION", () => {
    vi.stubEnv("BUCKET_REGION", "eu-west-1");
    vi.stubEnv("AWS_REGION", "us-east-1");

    expect(getHealthPayload().region).toBe("eu-west-1");
  });
});
