// A record opened from the Content tab, shown in the page's place: a
// published record of a collected datasource (Q651), or a record in the
// project's files, authored or a test record (Q713). The Content tab says
// which one, the window shows it instead of the preview, or the record's own
// page under its bar when the maker chose Page (Q713).
import { useSyncExternalStore } from "react";
import type { ContentDatasource, PublishedRecord } from "../../shared/ipc";

export type ShownPublished = {
  kind: "published";
  ds: ContentDatasource;
  /** The published records in the list's order, to go through them. */
  records: PublishedRecord[];
  id: string;
  /** Opens another record of the list, or none. */
  open: (id: string | undefined) => void;
  /** The published records read again, once one changed. */
  changed: () => void;
};

export type ShownFile = {
  kind: "file";
  ds: ContentDatasource;
  /** null: a new record, written once the maker types (or saves a test record). */
  id: string | null;
  /** Changes when another record is opened, so the form starts again. */
  key: number;
  /** The records' ids in the list's order, to go through them. */
  ids: string[];
  working: boolean;
  /** Opens another record of the list, or none. */
  open: (id: string | undefined) => void;
  /** The record now has this id: written for the first time, or renamed. */
  opened: (id: string) => void;
  /** Deleted, with the Content tab's undo. */
  deleted: (title: string) => void;
  onAsk: (text: string) => void;
};

export type ShownRecord = ShownPublished | ShownFile;

let shown: ShownRecord | null = null;
// Fields or Page (Q713): kept from one record to the next, back to Fields once none is open.
let page = false;
const listeners = new Set<() => void>();
const notify = () => {
  for (const listener of listeners) listener();
};

export function showRecord(next: ShownRecord | null) {
  shown = next;
  if (!next) page = false;
  notify();
}

/** The record shown now, outside React. */
export function currentShownRecord(): ShownRecord | null {
  return shown;
}

/** The record's page shown under its bar, or its fields. */
export function showRecordPage(on: boolean) {
  if (page === on) return;
  page = on;
  notify();
}

/** The record shown closed, the page shown again (the tour shows the page). */
export function closeShownRecord() {
  shown?.open(undefined);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useShownRecord(): ShownRecord | null {
  return useSyncExternalStore(subscribe, () => shown);
}

export function useRecordPage(): boolean {
  return useSyncExternalStore(subscribe, () => page);
}
