import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

describe("loadConfig", () => {
  it("throws when DATABASE_URL is missing", () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it("throws when NODE_ENV is missing", () => {
    const DATABASE_URL = "postgres://user:s3cret@localhost:5434/felloff";

    expect(() => loadConfig({ DATABASE_URL })).toThrow(/NODE_ENV/);
  });

  it("rejects an http:// DATABASE_URL without echoing it", () => {
    const load = () => loadConfig({ DATABASE_URL: "http://user:s3cret@localhost:5434/felloff" });

    expect(load).toThrow(/DATABASE_URL/);
    expect(load).not.toThrow(/s3cret/);
  });

  it("accepts a valid DATABASE_URL and applies defaults", () => {
    const DATABASE_URL = "postgres://user:s3cret@localhost:5434/felloff";

    expect(loadConfig({ NODE_ENV: "development", DATABASE_URL })).toEqual({
      NODE_ENV: "development",
      PORT: 3000,
      DATABASE_URL,
    });
  });
});
