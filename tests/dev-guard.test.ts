import { describe, expect, it } from "vitest";
import { guardDevEnv } from "../scripts/guard-dev.mjs";

const DATABASE_URL = "postgres://fake:fake@production.example.invalid/db";

describe("dev server guard", () => {
  it("accepts the dev marker", () => {
    expect(guardDevEnv({ NEON_BRANCH: "dev", DATABASE_URL })).toEqual({ ok: true });
  });

  it.each(["production", "test", "Dev", ""])("refuses the marker %j", (marker) => {
    expect(guardDevEnv({ NEON_BRANCH: marker }).ok).toBe(false);
  });

  it.each(["DATABASE_URL", "DATABASE_URL_UNPOOLED"])("refuses an unmarked %s", (key) => {
    expect(guardDevEnv({ [key]: DATABASE_URL }).ok).toBe(false);
  });

  it("accepts an empty environment", () => {
    expect(guardDevEnv({})).toEqual({ ok: true });
  });

  it("gives startup instructions without exposing either address", () => {
    const unpooledUrl = "postgres://fake:fake@direct.example.invalid/db";
    const result = guardDevEnv({
      NEON_BRANCH: "production",
      DATABASE_URL,
      DATABASE_URL_UNPOOLED: unpooledUrl,
    });

    expect(result.message).toContain("NEON_BRANCH=dev");
    expect(result.message).toContain("npm run dev");
    expect(result.message).not.toContain(DATABASE_URL);
    expect(result.message).not.toContain(unpooledUrl);
  });
});
