// Reading an opening tag in a page's HTML. A quoted attribute value may hold
// ">" in valid HTML, as a handler's `() =>` or `>=` does: the tag ends at the
// first ">" outside quotes, not at the first ">". A quote counts as the start
// of a value only right after "=", as for the browser; anywhere else (an
// unquoted value such as alt=don't) it is a character like any other. Each
// character of a tag can be read one way only, so reading one tag takes time
// in proportion to its length.

/** HTML's whitespace, which a regular expression's \s exceeds (it holds the no-break space). */
const SPACE = String.raw`[\t\n\f\r ]`;

/** One piece of a tag after its name: a character other than ">", or a quoted value whole. */
const PIECE = `(?:[^>"']|(?<==${SPACE}*)"[^"]*"|(?<==${SPACE}*)'[^']*'|(?<!=${SPACE}*)["'])`;

/** What follows a tag's name up to its closing ">", for a regular expression's source. */
export const TAG_REST = `${PIECE}*`;

/** The same, as few pieces as needed: for a pattern that looks for an attribute inside the tag. */
export const TAG_REST_LAZY = `${PIECE}*?`;

/** Where a tag's name ends: <form-field> is not a <form>. */
export const NAME_END = String.raw`(?=[\t\n\f\r />])`;

/** A regular expression that finds every opening tag of an element: openingTags("form"). */
export function openingTags(name: string): RegExp {
  return new RegExp(`<${name}${NAME_END}${TAG_REST}>`, "gi");
}

/**
 * Each attribute of a tag in turn, its name and value in groups. The next one
 * starts after a space or right after a quoted value (class="a"id="b", which
 * browsers read), so a quoted value is never searched for another.
 */
const ATTRIBUTE = /(?:\s|(?<=["']))([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

/** An attribute's value in an opening tag ("" when it has none), or undefined when the tag lacks it. */
export function attributeOf(tag: string, name: string): string | undefined {
  for (const [, n, dq, sq, bare] of tag.matchAll(ATTRIBUTE))
    if (n?.toLowerCase() === name.toLowerCase()) return dq ?? sq ?? bare ?? "";
  return undefined;
}

/** An opening tag without the attributes whose name passes the test (a regular expression without the g flag). */
export function withoutAttributes(tag: string, names: RegExp): string {
  return tag.replace(ATTRIBUTE, (all, name: string) => (names.test(name) ? "" : all));
}
