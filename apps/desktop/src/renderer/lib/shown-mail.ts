// An e-mail the preview kept, opened from the Content tab in the page's place
// (Q660), as a published record is (Q651): the Content tab says which one,
// the window shows it instead of the preview.
import { useSyncExternalStore } from "react";
import type { KeptMail } from "../../shared/ipc";

export type ShownMail = {
  /** The kept e-mails in the list's order, to go through them. */
  mails: KeptMail[];
  id: string;
  /** Opens another e-mail of the list, or none. */
  open: (id: string | undefined) => void;
};

let shown: ShownMail | null = null;
const listeners = new Set<() => void>();

export function showMail(next: ShownMail | null) {
  shown = next;
  for (const listener of listeners) listener();
}

/** The e-mail shown closed, the page shown again. */
export function closeShownMail() {
  shown?.open(undefined);
}

export function useShownMail(): ShownMail | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => shown,
  );
}
