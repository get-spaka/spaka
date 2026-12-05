/** What is wrong with a subject's first word, or nothing. */
export function imperative(subject: string): string | undefined;
/** What is wrong with a Conventional Commits header ("type(scope): subject"), or nothing. */
export function header(line: string): string | undefined;
