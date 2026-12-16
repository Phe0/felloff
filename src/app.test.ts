import { describe, expect, it } from "vitest";
import { app } from "./app.js";

describe("GET /health", () => {
  it("returns 200 with the expected JSON body", async () => {
    const res = await app.request("/health");

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/^application\/json/);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("exposes no fields beyond status", async () => {
    const res = await app.request("/health");
    const body = (await res.json()) as Record<string, unknown>;

    expect(Object.keys(body)).toEqual(["status"]);
  });
});

describe("unknown routes", () => {
  it("returns 404", async () => {
    const res = await app.request("/does-not-exist");

    expect(res.status).toBe(404);
  });
});
