import { afterAll, describe, expect, it } from "vitest";
import { reloadConfig } from "../../src/config/env";
import { Ctx } from "../../src/http/context";
import { mapError } from "../../src/http/dispatch";
import { HttpError, TooLarge, TypeMismatch, Unreadable, ValidationError } from "../../src/http/errors";
import { enforceTurnstile } from "../../src/middleware/turnstile";

describe("Turnstile (TurnstileFilterTest)", () => {
  const ctx = (method: string, p: string, token?: string) => {
    const c = new Ctx(new Request(`http://localhost/backend${p}`, { method, headers: token ? { "X-Turnstile-Token": token } : {} }), p);
    c.clientIp = "203.0.113.9";
    return c;
  };
  afterAll(() => { delete process.env.TURNSTILE_SECRET_KEY; reloadConfig(); });

  it("is off without a key", async () => {
    delete process.env.TURNSTILE_SECRET_KEY; reloadConfig();
    await expect(enforceTurnstile(ctx("POST", "/enquiries"), async () => false)).resolves.toBeUndefined();
  });
  it("forms need a valid token when on; other endpoints are untouched; an outage lets forms through", async () => {
    process.env.TURNSTILE_SECRET_KEY = "unit-test-value"; reloadConfig();
    let seenIp: string | null = null;
    const verify = async (t: string, ip: string | null) => { seenIp = ip; return t === "good"; };
    await expect(enforceTurnstile(ctx("POST", "/enquiries"), verify)).rejects.toMatchObject({ status: 403 });
    await expect(enforceTurnstile(ctx("POST", "/requests/custom", "forged"), verify)).rejects.toMatchObject({ status: 403 });
    await expect(enforceTurnstile(ctx("POST", "/leads/catalogue", "good"), verify)).resolves.toBeUndefined();
    expect(seenIp).toBe("203.0.113.9");
    await expect(enforceTurnstile(ctx("GET", "/catalogue/projects"), verify)).resolves.toBeUndefined();
    await expect(enforceTurnstile(ctx("POST", "/analytics/events"), verify)).resolves.toBeUndefined();
    await expect(enforceTurnstile(ctx("POST", "/enquiries", "any"), async () => null)).resolves.toBeUndefined();
  });
});

describe("error mapping (ApiExceptionHandler)", () => {
  const ctx = () => new Ctx(new Request("http://localhost/backend/x"), "/x");
  const body = async (r: Response) => JSON.parse(await r.text());

  it("maps exceptions to Spring's status codes and messages", async () => {
    let r = mapError(ctx(), new HttpError(404, "Project not found"));
    expect(r.status).toBe(404);
    expect((await body(r)).message).toBe("Project not found");
    r = mapError(ctx(), new ValidationError({ name: "must not be blank" }));
    expect(r.status).toBe(400);
    expect(await body(r)).toMatchObject({ message: "Request validation failed", fields: { name: "must not be blank" } });
    expect(mapError(ctx(), new TypeMismatch()).status).toBe(400);
    expect(mapError(ctx(), new Unreadable()).status).toBe(400);
    expect(mapError(ctx(), new TooLarge()).status).toBe(413);
    const hidden = mapError(ctx(), new Error("SELECT hidden_column FROM somewhere"));
    expect(hidden.status).toBe(500);
    expect(await hidden.text()).not.toContain("hidden_column");
  });
  it("adds Spring Security's default headers", () => {
    const r = mapError(ctx(), new HttpError(400, "x"));
    expect(r.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r.headers.get("x-frame-options")).toBe("DENY");
    expect(r.headers.get("cache-control")).toContain("no-store");
  });
});
