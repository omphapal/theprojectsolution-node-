import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import { passwordMatches, safeNext } from "../../src/routes/auth";

/** Existing Spring BCrypt hashes must keep working after the switch (no password resets). */
describe("passwordMatches (Spring BCryptPasswordEncoder compatibility)", () => {
  it("accepts published $2a$ test vectors", async () => {
    expect(await passwordMatches("U*U", "$2a$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW")).toBe(true);
    expect(await passwordMatches("", "$2a$06$DCq7YPn5Rq63x1Lad4cll.TV4S6ytwfsfvkgY8jIucDrjc8deX1s.")).toBe(true);
    expect(await passwordMatches("U*V", "$2a$05$CCCCCCCCCCCCCCCCCCCCC.E5YPO9kmyuRGyh0XouQYb4YMJKvyOeW")).toBe(false);
  });

  it("accepts $2b$ and $2y$ hashes", async () => {
    const h = await bcrypt.hash("sample phrase", 4);
    expect(await passwordMatches("sample phrase", h)).toBe(true);
    expect(await passwordMatches("sample phrase", h.replace(/^\$2[ab]\$/, "$2y$"))).toBe(true);
    expect(await passwordMatches("other", h)).toBe(false);
  });

  it("refuses missing and malformed hashes, and input over 72 bytes", async () => {
    const h = await bcrypt.hash("x".repeat(72), 4);
    expect(await passwordMatches("x".repeat(72), h)).toBe(true);
    expect(await passwordMatches("x".repeat(73), h)).toBe(false);
    expect(await passwordMatches("a", null)).toBe(false);
    expect(await passwordMatches("a", "{noop}a")).toBe(false);
    expect(await passwordMatches("a", "$2a$05$short")).toBe(false);
  });
});

describe("safeNext", () => {
  it.each([
    [null, "/admin"], ["/admin/enquiries", "/admin/enquiries"], ["https://example.org", "/admin"], ["//example.org", "/admin"],
    ["/admin//x", "/admin"], ["/admin\\x", "/admin"], ["/admin/login", "/admin"], ["/projects", "/admin"],
  ])("%s -> %s", (input, expected) => expect(safeNext(input)).toBe(expected));
});
