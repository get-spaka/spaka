// apply_patch, the file tool OpenAI trains its GPT models on, for the trial
// that measures it against Write and Edit in Spaka's own harness
// (docs/spikes/apply-patch.md). Sent as a custom tool whose input is held to
// a Lark grammar, it streams as text, which the live preview reads as it
// comes (live/tap.ts). A patch adds, updates or deletes files:
//
//   *** Begin Patch
//   *** Add File: pages/about.liquid
//   +<section>…
//   *** Update File: theme.css
//   @@ :root {
//   -  --color-primary: #224;
//   +  --color-primary: #a33;
//   *** End Patch

/** The tool's name, as OpenAI's models know it. */
export const APPLY_PATCH = "apply_patch";

/** The patch's language, for the provider's constrained sampling. */
export const PATCH_GRAMMAR = String.raw`start: begin_patch hunk+ end_patch
begin_patch: "*** Begin Patch" LF
end_patch: "*** End Patch" LF?

hunk: add_hunk | delete_hunk | update_hunk
add_hunk: "*** Add File: " filename LF add_line+
delete_hunk: "*** Delete File: " filename LF
update_hunk: "*** Update File: " filename LF change_move? change?

filename: /(.+)/
add_line: "+" /(.*)/ LF -> line

change_move: "*** Move to: " filename LF
change: (change_context | change_line)+ eof_line?
change_context: ("@@" | "@@ " /(.+)/) LF
change_line: ("+" | "-" | " ") /(.*)/ LF
eof_line: "*** End of File" LF

%import common.LF
`;

export const APPLY_PATCH_DESCRIPTION = `Adds, changes and deletes files of the project, with a patch:

*** Begin Patch
*** Add File: <path>
+<each line of the new file, after a +>
*** Update File: <path>
@@ <a line just above the change, such as the tag or rule it sits in, to place it>
 <unchanged lines around the change, after a space>
-<a line to remove>
+<a line to add>
*** Delete File: <path>
*** End Patch

Paths are relative to the project folder. A change shows about three unchanged lines above and below it, copied exactly as the file has them; several changes in one file each start with @@. One patch may touch several files. A new file is written top to bottom, in reading order.`;

type Chunk = {
  /** The line after "@@ ", which places the change. */
  context?: string;
  old: string[];
  new: string[];
  /** The change is at the file's end ("*** End of File"). */
  eof: boolean;
};

export type PatchOp =
  | { kind: "add"; path: string; lines: string[] }
  | { kind: "delete"; path: string }
  | { kind: "update"; path: string; moveTo?: string; chunks: Chunk[] };

export type Parsed = {
  ops: PatchOp[];
  /** "*** End Patch" was read. */
  ended: boolean;
  /** The last line arrived whole (it ends with a line feed); always so for a whole patch. */
  lastLineWhole: boolean;
};

const BEGIN = "*** Begin Patch";
const END = "*** End Patch";
const ADD = "*** Add File: ";
const DELETE = "*** Delete File: ";
const UPDATE = "*** Update File: ";
const MOVE = "*** Move to: ";
const EOF_LINE = "*** End of File";

/**
 * A patch read: whole (`partial` false), or as far as it has arrived while
 * the model writes it. A whole patch that does not read throws why.
 */
export function parsePatch(text: string, partial = false): Parsed {
  const lastLineWhole = !partial || text.endsWith("\n");
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  if (lines.at(-1) === "") lines.pop();
  // Blank lines before the patch's first line are let go.
  while (lines.length && !lines[0]!.trim()) lines.shift();
  const ops: PatchOp[] = [];
  let ended = false;
  if (!lines.length) {
    if (partial) return { ops, ended, lastLineWhole };
    throw new Error(`The patch is empty: it starts with "${BEGIN}".`);
  }
  if (lines[0]!.trim() !== BEGIN) {
    if (partial && BEGIN.startsWith(lines[0]!)) return { ops, ended, lastLineWhole };
    throw new Error(`A patch starts with "${BEGIN}".`);
  }
  let op: PatchOp | undefined;
  let chunk: Chunk | undefined;
  const newChunk = (context?: string) => {
    if (op?.kind !== "update") return;
    chunk = { ...(context !== undefined ? { context } : {}), old: [], new: [], eof: false };
    op.chunks.push(chunk);
  };
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]!;
    const lineNo = i + 1;
    if (line.trim() === END) {
      ended = true;
      break;
    }
    if (line.startsWith(ADD) || line.startsWith(DELETE) || line.startsWith(UPDATE)) {
      const path = line.slice(line.indexOf(": ") + 2).trim();
      if (!path) throw new Error(`Line ${lineNo}: the file's path is missing.`);
      op = line.startsWith(ADD)
        ? { kind: "add", path, lines: [] }
        : line.startsWith(DELETE)
          ? { kind: "delete", path }
          : { kind: "update", path, chunks: [] };
      chunk = undefined;
      ops.push(op);
      continue;
    }
    if (!op) {
      if (partial && i === lines.length - 1 && !lastLineWhole) break;
      throw new Error(`Line ${lineNo}: expected "${ADD}", "${UPDATE}" or "${DELETE}", not "${line}".`);
    }
    if (op.kind === "add") {
      if (line.startsWith("+")) op.lines.push(line.slice(1));
      else if (partial && i === lines.length - 1 && !lastLineWhole) break;
      else throw new Error(`Line ${lineNo}: each line of a new file starts with +.`);
      continue;
    }
    if (op.kind === "delete") {
      if (partial && i === lines.length - 1 && !lastLineWhole) break;
      throw new Error(`Line ${lineNo}: a deleted file has no lines.`);
    }
    if (line.startsWith(MOVE) && !op.chunks.length) {
      op.moveTo = line.slice(MOVE.length).trim();
      continue;
    }
    if (line === "@@" || line.startsWith("@@ ")) {
      const context = line.slice(2).trim();
      newChunk(context || undefined);
      continue;
    }
    if (line.trim() === EOF_LINE) {
      if (chunk) chunk.eof = true;
      continue;
    }
    const sign = line[0];
    // An empty line in a change is an unchanged empty line, as models often write it.
    if (line === "" || sign === " " || sign === "-" || sign === "+") {
      // A line under way that must match the file is read once whole.
      if (partial && i === lines.length - 1 && !lastLineWhole && sign !== "+") break;
      if (!chunk) newChunk();
      const rest = line.slice(1);
      if (line === "" || sign === " ") {
        chunk!.old.push(rest);
        chunk!.new.push(rest);
      } else if (sign === "-") chunk!.old.push(rest);
      else chunk!.new.push(rest);
      continue;
    }
    if (partial && i === lines.length - 1 && !lastLineWhole) break;
    throw new Error(`Line ${lineNo}: a changed line starts with a space, - or +, not "${line}".`);
  }
  if (!partial && !ended) throw new Error(`The patch ends with "${END}".`);
  if (!partial && !ops.length) throw new Error("The patch changes no file.");
  return { ops, ended, lastLineWhole };
}

/** The files a patch names, for the checks after it; none when it does not read. */
export function patchedPaths(text: unknown): string[] {
  if (typeof text !== "string") return [];
  try {
    const { ops } = parsePatch(text, true);
    return [...new Set(ops.flatMap((op) => (op.kind === "update" && op.moveTo ? [op.path, op.moveTo] : [op.path])))];
  } catch {
    return [];
  }
}

/** A file's lines, without the empty one after its last line feed. */
const linesOf = (text: string) => {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines;
};

/** Where `wanted` starts in `lines`, from `from`: exactly, then with its spaces let go at the ends of lines. */
function seek(lines: string[], wanted: string[], from: number, atEnd: boolean): number {
  if (!wanted.length) return from;
  const ways = [(s: string) => s, (s: string) => s.trimEnd(), (s: string) => s.trim()];
  for (const way of ways) {
    const want = wanted.map(way);
    const matches = (at: number) => want.every((w, k) => way(lines[at + k]!) === w);
    if (atEnd) {
      const at = lines.length - wanted.length;
      if (at >= from && matches(at)) return at;
    }
    for (let at = from; at + wanted.length <= lines.length; at++) if (matches(at)) return at;
  }
  return -1;
}

/** A file's new text after an update's changes; throws which change could not be placed. */
export function applyChunks(text: string, chunks: Chunk[], path: string): string {
  const lines = linesOf(text);
  const replacements: { at: number; remove: number; insert: string[] }[] = [];
  let cursor = 0;
  for (const chunk of chunks) {
    if (chunk.context !== undefined) {
      const at = seek(lines, [chunk.context], cursor, false);
      if (at < 0) throw new Error(`${path}: the line "${chunk.context}" after @@ is not in the file.`);
      cursor = at + 1;
    }
    if (!chunk.old.length) {
      // Lines added alone: after the line that places them, else at the end.
      replacements.push({ at: chunk.context !== undefined ? cursor : lines.length, remove: 0, insert: chunk.new });
      continue;
    }
    let old = chunk.old;
    let added = chunk.new;
    let at = seek(lines, old, cursor, chunk.eof);
    if (at < 0 && old.at(-1) === "") {
      old = old.slice(0, -1);
      if (added.at(-1) === "") added = added.slice(0, -1);
      at = seek(lines, old, cursor, chunk.eof);
    }
    if (at < 0)
      throw new Error(
        `${path}: these lines are not in the file (read it again and copy them exactly):\n${chunk.old.join("\n")}`,
      );
    replacements.push({ at, remove: old.length, insert: added });
    cursor = at + old.length;
  }
  for (const r of [...replacements].sort((a, b) => b.at - a.at)) lines.splice(r.at, r.remove, ...r.insert);
  return `${lines.join("\n")}\n`;
}

/** A new file's text. */
export const addedText = (lines: string[]) => (lines.length ? `${lines.join("\n")}\n` : "");

/**
 * What each file a patch under way will hold, as far as it has arrived, for
 * the live preview: a new file's lines so far; a changed file with its
 * changes so far, the one being written as far as it reads. `read` gives a
 * file as it is; `repair` closes what an unfinished piece of a page leaves open.
 */
export function previewPatch(
  text: string,
  read: (path: string) => string | undefined,
  repair: (piece: string, path: string) => string | undefined,
): { path: string; content: string }[] {
  let parsed: Parsed;
  try {
    parsed = parsePatch(text, true);
  } catch {
    return [];
  }
  const out: { path: string; content: string }[] = [];
  parsed.ops.forEach((op, index) => {
    const last = index === parsed.ops.length - 1 && !parsed.ended;
    if (op.kind === "add") {
      // The line under way is among its lines, as far as it has arrived.
      if (op.lines.length || !last) out.push({ path: op.path, content: addedText(op.lines) });
      return;
    }
    if (op.kind !== "update") return;
    const base = read(op.path);
    if (base === undefined) return;
    let content = base;
    const chunks = op.chunks;
    const done = last ? chunks.slice(0, -1) : chunks;
    try {
      content = applyChunks(base, done, op.path);
    } catch {
      return;
    }
    const current = last ? chunks.at(-1) : undefined;
    if (current) {
      const piece = current.new.join("\n");
      const repaired = repair(piece, op.path);
      if (repaired !== undefined) {
        try {
          // The change under way, as far as it has arrived.
          content = applyChunks(content, [{ ...current, new: repaired ? linesOf(repaired) : [] }], op.path);
        } catch {}
      }
    }
    out.push({ path: op.moveTo ?? op.path, content });
  });
  return out;
}
