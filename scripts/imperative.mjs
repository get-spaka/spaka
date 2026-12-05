// A Conventional Commits subject starts with a verb in the imperative, as Git's
// own messages do: "fix(preview): wait for the server", not "the reset waits",
// "a template's check takes" or "waited". Used by commitlint.config.mjs (each
// commit, each pull request's title) and scripts/changeset-check.ts (each
// changeset's first line, which goes into CHANGELOG.md). Plain JavaScript with
// no import, so that pr-title.yml can copy it beside commitlint.config.mjs.
// A guess from the first word alone: it refuses what plainly is no verb in the
// imperative (an article, a determiner, a pronoun, a conjugated verb).

const NOT_A_VERB = new Set([
  "a",
  "an",
  "the",
  "this",
  "that",
  "these",
  "those",
  "it",
  "its",
  "it's",
  "their",
  "his",
  "her",
  "our",
  "my",
  "your",
  "each",
  "every",
  "all",
  "some",
  "any",
  "no",
  "both",
  "one",
  "two",
  "three",
  "new",
  "now",
  "when",
  "why",
  "how",
  "what",
  "which",
  "who",
  "we",
  "i",
  "they",
  "you",
  "he",
  "she",
]);
// Verbs in the imperative that end as a conjugated one would.
const ENDS_LIKE_CONJUGATED = new Set([
  "embed",
  "proceed",
  "exceed",
  "succeed",
  "speed",
  "seed",
  "feed",
  "need",
  "bleed",
  "breed",
  "shed",
  "bring",
  "sing",
  "ring",
  "string",
  "swing",
  "sting",
  "wring",
  "ping",
]);

/** What is wrong with a subject's first word, or nothing. */
export function imperative(subject) {
  const word = (subject.trim().split(/\s+/)[0] ?? "").toLowerCase().replace(/[^a-z0-9'-]/g, "");
  if (!word) return undefined;
  const why = NOT_A_VERB.has(word)
    ? `"${word}" is no verb`
    : ENDS_LIKE_CONJUGATED.has(word)
      ? undefined
      : /..ed$/.test(word)
        ? `"${word}" is in the past`
        : /...ing$/.test(word)
          ? `"${word}" is a present participle`
          : /[^su']s$/.test(word)
            ? `"${word}" is conjugated, or a plural`
            : undefined;
  return why && `The subject starts with a verb in the imperative, "fix(preview): wait for …" (Q759): ${why}.`;
}

/** What is wrong with a Conventional Commits header ("type(scope): subject"), or nothing. */
export function header(line) {
  const subject = line.match(/^\w+(\([^)]*\))?!?: (.*)$/)?.[2];
  if (subject === undefined) return `"${line}" is no Conventional Commits line, "fix(preview): what to change" (Q756).`;
  return imperative(subject);
}
