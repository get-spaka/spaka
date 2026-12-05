// How Changesets writes a changeset into apps/desktop/CHANGELOG.md (Q757): its
// Conventional Commits line, followed by the pull request it was merged in, read
// from the squash commit's title ("… (#145)"); the lines after it, indented under
// it. The paragraph that starts "Notes:" is for the release notes alone
// (scripts/release-notes.mjs) and stays out.
import { execFileSync } from "node:child_process";

/** The changeset's summary without its "Notes:" paragraph. */
export function technical(summary) {
  return summary
    .split(/\n\s*\n/)
    .filter((paragraph) => !/^Notes:/.test(paragraph.trim()))
    .join("\n\n")
    .trim();
}

function pullRequest(commit) {
  if (!commit) return undefined;
  try {
    const title = execFileSync("git", ["log", "-1", "--format=%s", commit], { encoding: "utf8" }).trim();
    return title.match(/\(#(\d+)\)$/)?.[1];
  } catch {
    return undefined;
  }
}

export default {
  async getReleaseLine(changeset, _type, options) {
    const [first = "", ...rest] = technical(changeset.summary)
      .split("\n")
      .map((line) => line.trimEnd());
    const number = pullRequest(changeset.commit);
    const link = number && options?.repo ? ` ([#${number}](https://github.com/${options.repo}/pull/${number}))` : "";
    const more = rest.map((line) => (line ? `  ${line}` : ""));
    return [`- ${first}${link}`, ...more].join("\n");
  },
  async getDependencyReleaseLine() {
    return "";
  },
};
