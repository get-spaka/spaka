// A hosting service puts a builder's bundle online (ADR 0018, Q575): a folder on
// this computer, and later Spaka's own hosting and others. The app builds the
// bundle, asks the service what the one it replaces left, and hands it over.
import { createHash } from "node:crypto";
import type { BundleKind, ManifestEntry, SiteBundle } from "@spaka/builder";

/** Where a website is published (Q572: at one place): at a service, under its id there. */
export type Place = {
  service: string;
  /** The folder for the folder service; the website's id at an online one. */
  id: string;
  /** The published site's address, when the service gives one. */
  url?: string;
};

/** What the bundle published earlier at a place left there, which the next build keeps (Q556). */
export type Earlier = { env?: string; wranglerConfig?: string };

/** A bundle put at its place: when, and the fingerprint of its manifest. */
export type Deployment = { place: Place; at: string; manifest: string };

/** How putting a bundle online is followed and stopped. */
export type DeployIO = {
  onProgress?: (done: number, total: number) => void;
  /** A step of its own after the upload: GitHub building the website (Q584). */
  onStep?: (step: "build") => void;
  signal?: AbortSignal;
};

export interface HostingService {
  readonly id: string;
  /** The kinds of bundle it puts online. */
  readonly accepts: readonly BundleKind[];
  /** What the bundle published earlier at the place left there. */
  earlier(place: Place): Promise<Earlier>;
  /** Puts the bundle at the place, replacing what was published there. */
  deploy(bundle: SiteBundle, place: Place, io?: DeployIO): Promise<Deployment>;
}

/** One fingerprint for a whole manifest: two bundles with the same files have the same. */
export function manifestPrint(manifest: Record<string, ManifestEntry>): string {
  const hash = createHash("sha256");
  for (const path of Object.keys(manifest).sort()) hash.update(`${path}\0${manifest[path]!.sha256}\n`);
  return hash.digest("hex");
}
