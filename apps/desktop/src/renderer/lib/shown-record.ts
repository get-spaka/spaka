// A published record of a collected datasource, opened from the Content tab
// in the page's place (Q651): the Content tab says which one, the window
// shows it instead of the preview.
import { useSyncExternalStore } from "react";
import type { ContentDatasource, PublishedRecord } from "../../shared/ipc";

export type ShownRecord = {
  ds: ContentDatasource;
  /** The published records in the list's order, to go through them. */
  records: PublishedRecord[];
  id: string;
  /** Opens another record of the list, or none. */
  open: (id: string | undefined) => void;
  /** The published records read again, once one changed. */
  changed: () => void;
};

let shown: ShownRecord | null = null;
const listeners = new Set<() => void>();

export function showRecord(next: ShownRecord | null) {
  shown = next;
  for (const listener of listeners) listener();
}

/** The record shown closed, the page shown again (the tour shows the page). */
export function closeShownRecord() {
  shown?.open(undefined);
}

export function useShownRecord(): ShownRecord | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => shown,
  );
}
