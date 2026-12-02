import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, expect, test } from "vitest";
import { fetchRelease, megabytes, readRelease } from "./release";

const answer = {
  tag_name: "v0.2.0",
  published_at: "2026-12-10T09:30:00Z",
  html_url: "https://github.com/get-spaka/spaka/releases/tag/v0.2.0",
  assets: [
    { name: "latest-mac.yml", browser_download_url: "https://example.test/latest-mac.yml", size: 400 },
    {
      name: "Spaka-0.2.0-arm64.dmg",
      browser_download_url: "https://example.test/Spaka-0.2.0-arm64.dmg",
      size: 141_600_000,
    },
    {
      name: "Spaka-Setup-0.2.0-x64.exe",
      browser_download_url: "https://example.test/Spaka-Setup-0.2.0-x64.exe",
      size: 98_200_000,
    },
  ],
};

const folder = mkdtempSync(join(tmpdir(), "site-release-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

test("a release from GitHub's answer: its version, day, the .dmg and the Windows installer", () => {
  expect(readRelease(answer)).toEqual({
    version: "0.2.0",
    date: "2026-12-10",
    url: "https://github.com/get-spaka/spaka/releases/tag/v0.2.0",
    mac: { name: "Spaka-0.2.0-arm64.dmg", url: "https://example.test/Spaka-0.2.0-arm64.dmg", size: 141_600_000 },
    windows: {
      name: "Spaka-Setup-0.2.0-x64.exe",
      url: "https://example.test/Spaka-Setup-0.2.0-x64.exe",
      size: 98_200_000,
    },
  });
  expect(readRelease({ ...answer, assets: [] })?.mac).toBeUndefined();
  expect(readRelease({ message: "Not Found" })).toBeUndefined();
  expect(readRelease(null)).toBeUndefined();
});

test("no release published is no release; GitHub failing fails the CI's build only (Q593)", async () => {
  const answering = (status: number, body: unknown = {}) =>
    (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
  expect(await fetchRelease({}, answering(404))).toBeUndefined();
  expect((await fetchRelease({}, answering(200, answer)))?.version).toBe("0.2.0");
  expect(await fetchRelease({}, answering(503))).toBeUndefined();
  await expect(fetchRelease({ CI: "true" }, answering(503))).rejects.toThrow("503");
});

test("a file named by SPAKA_SITE_RELEASE stands for GitHub, for the checks", async () => {
  const file = join(folder, "release.json");
  writeFileSync(file, JSON.stringify(answer));
  expect((await fetchRelease({ SPAKA_SITE_RELEASE: file }))?.windows?.name).toBe("Spaka-Setup-0.2.0-x64.exe");
  writeFileSync(file, "null");
  expect(await fetchRelease({ SPAKA_SITE_RELEASE: file })).toBeUndefined();
});

test("sizes in megabytes", () => {
  expect(megabytes(141_600_000)).toBe("142 MB");
  expect(megabytes(10)).toBe("1 MB");
});
