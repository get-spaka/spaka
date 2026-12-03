import { readFile } from "node:fs/promises";

// Spaka's latest published version, read from GitHub when the site is built
// (the plan's slice 3): its download buttons lead to its files. Until one is
// published they say "Coming soon" and lead to the repository (Q593).

export type Download = { name: string; url: string; size: number };

export type Release = {
  version: string;
  /** The day it was published, YYYY-MM-DD. */
  date: string;
  /** Its page on GitHub. */
  url: string;
  mac?: Download;
  windows?: Download;
};

const LATEST = "https://api.github.com/repos/get-spaka/spaka/releases/latest";

type GitHubAsset = { name?: unknown; browser_download_url?: unknown; size?: unknown };

/** A release from GitHub's answer for the latest one: the Mac's .dmg for Apple silicon and the Windows installer. */
export function readRelease(answer: unknown): Release | undefined {
  if (!answer || typeof answer !== "object") return undefined;
  const r = answer as { tag_name?: unknown; published_at?: unknown; html_url?: unknown; assets?: unknown };
  if (typeof r.tag_name !== "string" || typeof r.published_at !== "string" || typeof r.html_url !== "string")
    return undefined;
  const assets = (Array.isArray(r.assets) ? r.assets : []) as GitHubAsset[];
  const find = (pattern: RegExp): Download | undefined => {
    const a = assets.find((x) => typeof x.name === "string" && pattern.test(x.name));
    return a && typeof a.browser_download_url === "string"
      ? { name: a.name as string, url: a.browser_download_url, size: Number(a.size) || 0 }
      : undefined;
  };
  return {
    version: r.tag_name.replace(/^v/, ""),
    date: r.published_at.slice(0, 10),
    url: r.html_url,
    mac: find(/-arm64\.dmg$/),
    windows: find(/-x64\.exe$/),
  };
}

/**
 * Asks GitHub for the latest release. None published is no release; GitHub
 * unreachable fails the build in the CI (the site online keeps its last
 * version) and, on a computer, leaves the buttons at "Coming soon" with a
 * warning. SPAKA_SITE_RELEASE names a JSON file to read instead, GitHub's
 * answer or `null`, for the checks.
 */
export async function fetchRelease(
  env: NodeJS.ProcessEnv = process.env,
  get: typeof fetch = fetch,
): Promise<Release | undefined> {
  if (env.SPAKA_SITE_RELEASE) return readRelease(JSON.parse(await readFile(env.SPAKA_SITE_RELEASE, "utf8")));
  const token = env.GH_TOKEN ?? env.GITHUB_TOKEN;
  try {
    const response = await get(LATEST, {
      headers: { accept: "application/vnd.github+json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    });
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for the latest release`);
    return readRelease(await response.json());
  } catch (error) {
    if (env.CI) throw error;
    console.warn(`[site] No release read from GitHub (${(error as Error).message}): the buttons say "Coming soon".`);
    return undefined;
  }
}

let latest: Promise<Release | undefined> | undefined;

/** The latest release, asked once per build. */
export function latestRelease(): Promise<Release | undefined> {
  latest ??= fetchRelease();
  return latest;
}

/** A file's size the way people read it: "142 MB". */
export function megabytes(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;
}
