import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { reloadConfig } from "../../src/config/env";
import { headerSize, webpSize } from "../../src/routes/media";
import { inside } from "../../src/services/storage";

describe("files", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "tps-test-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("storage keys cannot escape the storage root", () => {
    expect(inside(dir, "a.png")).toBe(path.join(dir, "a.png"));
    expect(inside(dir, "../a.png")).toBeNull();
    expect(inside(dir, "/etc/passwd")).toBeNull();
    expect(inside(dir, "")).toBeNull();
  });

  it("reads image sizes from headers without decoding", () => {
    const png = new Uint8Array(24);
    png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(png.buffer).setUint32(16, 3000);
    new DataView(png.buffer).setUint32(20, 2000);
    expect(headerSize(png)).toEqual([3000, 2000]);
    // JPEG: SOI, APP0 (length 16), SOF0 with height 480 / width 640.
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...new Array(14).fill(0), 0xff, 0xc0, 0, 17, 8, 0x01, 0xe0, 0x02, 0x80, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(headerSize(jpg)).toEqual([640, 480]);
    expect(headerSize(new Uint8Array([1, 2, 3]))).toBeNull();
    const webp = new Uint8Array(30);
    webp.set([..."RIFF"].map((c) => c.charCodeAt(0)), 0);
    webp.set([..."WEBPVP8X"].map((c) => c.charCodeAt(0)), 8);
    webp.set([0x7f, 0x07, 0x00, 0xcf, 0x04, 0x00], 24); // 1920 x 1232
    expect(webpSize(webp)).toEqual([1920, 1232]);
  });

  it("backup status file states", async () => {
    const file = path.join(dir, "status.json");
    process.env.BACKUP_STATUS_FILE = file; reloadConfig();
    const { backup } = await import("../../src/services/ops");
    expect((await backup()).state).toBe("MISSING");
    writeFileSync(file, JSON.stringify({ status: "success", finishedAt: new Date().toISOString(), sizeBytes: 10 }));
    expect((await backup()).state).toBe("OK");
    writeFileSync(file, JSON.stringify({ status: "success", finishedAt: "2020-01-01T00:00:00Z" }));
    expect((await backup()).state).toBe("STALE");
    writeFileSync(file, "{not json");
    expect(await backup()).toMatchObject({ state: "FAILED" });
    delete process.env.BACKUP_STATUS_FILE; reloadConfig();
    expect((await backup()).state).toBe("NOT_CONFIGURED");
  });
});
