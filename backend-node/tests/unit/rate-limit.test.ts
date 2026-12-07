import { afterEach, describe, expect, it } from "vitest";
import { reloadConfig } from "../../src/config/env";
import { applyOverrides, clientAddress, matchRule, network, normalise, resetRateLimitState, RULES } from "../../src/middleware/rateLimit";

/** Port of the address/override parts of the Java RateLimitFilterTest (the counting parts run against MySQL in integration). */
function withProxies(spec: string) {
  process.env.TRUSTED_PROXIES = spec;
  reloadConfig();
  resetRateLimitState();
}
const xff = (value: string) => new Headers({ "x-forwarded-for": value });

describe("client address (RateLimitFilter.clientAddress)", () => {
  afterEach(() => { delete process.env.TRUSTED_PROXIES; reloadConfig(); resetRateLimitState(); });

  it("uses the right-most untrusted forwarded address; spoofed left-most entries are ignored", () => {
    withProxies("127.0.0.1,::1");
    expect(clientAddress(xff("10.9.9.1, 198.51.100.7"))).toBe("198.51.100.7");
    expect(clientAddress(xff("1.1.1.1, 198.51.100.7"))).toBe("198.51.100.7");
    expect(clientAddress(xff("198.51.100.7, 127.0.0.1"))).toBe("198.51.100.7");
  });

  it("trusts proxy CIDR ranges and IPv4-mapped addresses", () => {
    withProxies("10.0.0.0/8, 172.16.0.0/12");
    expect(clientAddress(xff("8.8.8.8, 198.51.100.44, 172.20.3.4"))).toBe("198.51.100.44");
    expect(clientAddress(xff("198.51.100.44, 172.32.0.1")), "just outside 172.16.0.0/12").toBe("172.32.0.1");
    expect(clientAddress(xff("198.51.100.44, ::ffff:10.1.2.3"))).toBe("198.51.100.44");
  });

  it("never resolves host names; falls back to X-Real-IP, then unknown", () => {
    withProxies("10.0.0.0/8");
    expect(clientAddress(xff("evil.example.com, 10.1.2.3"))).toBe("unknown");
    expect(clientAddress(new Headers({ "x-forwarded-for": "evil.example.com", "x-real-ip": "198.51.100.9" }))).toBe("198.51.100.9");
    expect(normalise("[2001:db8::1]")).toBe("2001:db8::1");
    expect(normalise("203.0.113.5:4433")).toBe("203.0.113.5");
    expect(normalise("localhost")).toBeNull();
  });

  it("rejects an invalid TRUSTED_PROXIES entry", () => {
    withProxies("not-an-ip");
    expect(() => clientAddress(xff("198.51.100.7"))).toThrow(/TRUSTED_PROXIES/);
  });
});

describe("rules, overrides and masking", () => {
  it("limits only the listed writes, not reads or other paths", () => {
    expect(matchRule("POST", "/auth/login")?.name).toBe("login");
    expect(matchRule("GET", "/projects")).toBeNull();
    expect(matchRule("GET", "/auth/login")).toBeNull();
    expect(RULES.find((r) => r.name === "login")).toMatchObject({ limit: 10, windowSeconds: 300 });
  });

  it("overrides change limits and reject unknown rules", () => {
    const login = applyOverrides("login=2/60").find((r) => r.name === "login")!;
    expect(login).toMatchObject({ limit: 2, windowSeconds: 60 });
    expect(() => applyOverrides("nosuchrule=1/60")).toThrow();
  });

  it("refusals are recorded with the masked network only", () => {
    expect(network("203.0.113.88")).toBe("203.0.113.0/24");
    expect(network("2001:db8:1:2:3:4:5:6")).toBe("2001:db8:1::/48");
    expect(network("nonsense")).toBe("unknown");
  });
});
