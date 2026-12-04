// The runtime a site is served by in the preview, as the window shows it and
// as an app template's tests meet it without a window (Q666): its pages, its
// collected datasources' test records, and its server modules' process.
import { kitOf, Overlay, previewHead, Runtime } from "@spaka/runtime";
import { diskSource } from "@spaka/runtime/node";
import { VENDOR_BASE } from "./server";
import type { ServerProcess, ServerSaid } from "./server-process";
import { TestRecordStore, testRecordsSource } from "./test-records";

export type SiteRuntime = { overlay: Overlay; runtime: Runtime };

export function siteRuntime(
  root: string,
  o: {
    server?: ServerProcess | undefined;
    /** What the server said: a failed action or route (a failed load is a note of the page). */
    hear: (said: ServerSaid) => void;
    /** A form tried in the preview wrote this test record (Q172). */
    onRecordFile?: (file: string) => void;
  },
): SiteRuntime {
  const overlay = new Overlay(diskSource(root));
  const runtime: Runtime = new Runtime(overlay, {
    // Server modules (ADR 0014): a failed load is a note of the page; a failed action or route is said.
    ...(o.server
      ? {
          server: o.server,
          onServerError: ({ module, kind, message }) => {
            if (kind !== "load") o.hear({ kind: "error", source: `server/${module}`, message, at: Date.now() });
          },
        }
      : {}),
    markPageStyles: true,
    standIns: true,
    // Collected datasources show their test records; a form tried here adds one (Q172).
    testRecords: testRecordsSource(root, overlay),
    collected: new TestRecordStore(
      root,
      () => runtime.data,
      (file) => o.onRecordFile?.(file),
    ),
    head: () =>
      previewHead({
        vendorBase: VENDOR_BASE,
        theme: runtime.theme(),
        assets: runtime.assets(),
        styles: runtime.styles(),
        kit: kitOf(overlay),
      }),
  });
  return { overlay, runtime };
}
