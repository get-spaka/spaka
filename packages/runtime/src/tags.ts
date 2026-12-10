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

/** Where a tag's name ends: <form-field> is not a <form>. */
export const NAME_END = String.raw`(?=[\t\n\f\r />])`;

/** A regular expression that finds every opening tag of an element: openingTags("form"). */
export function openingTags(name: string): RegExp {
  return new RegExp(`<${name}${NAME_END}${TAG_REST}>`, "gi");
}

const isSpace = (c: string | undefined) => c === " " || c === "\t" || c === "\n" || c === "\f" || c === "\r";

/** An attribute of an opening tag, where it is in the tag, and where its value is (start = end without one). */
export type Attribute = {
  name: string;
  value: string | undefined;
  start: number;
  end: number;
  valueStart: number;
  valueEnd: number;
};

/**
 * The attributes of an opening tag, read as the browser reads them: a name
 * ends at a space, "/", ">" or "=", a value is quoted or ends at a space or
 * ">", and the next attribute may follow a quoted value with no space
 * (class="a"id="b"). A quoted value is never searched for another.
 */
export function attributesOf(tag: string): Attribute[] {
  const out: Attribute[] = [];
  let i = 1;
  while (i < tag.length && !isSpace(tag[i]) && tag[i] !== "/" && tag[i] !== ">") i++;
  while (i < tag.length && tag[i] !== ">") {
    if (isSpace(tag[i]) || tag[i] === "/") {
      i++;
      continue;
    }
    const start = i;
    i++; // A first "=" belongs to the name.
    while (i < tag.length && !isSpace(tag[i]) && !"/>=".includes(tag[i] as string)) i++;
    const name = tag.slice(start, i);
    let j = i;
    while (isSpace(tag[j])) j++;
    if (tag[j] !== "=") {
      out.push({ name, value: undefined, start, end: i, valueStart: i, valueEnd: i });
      continue;
    }
    j++;
    while (isSpace(tag[j])) j++;
    const quote = tag[j];
    if (quote === '"' || quote === "'") {
      const close = tag.indexOf(quote, j + 1);
      const valueEnd = close < 0 ? tag.length : close;
      i = close < 0 ? tag.length : close + 1;
      out.push({ name, value: tag.slice(j + 1, valueEnd), start, end: i, valueStart: j + 1, valueEnd });
    } else {
      i = j;
      while (i < tag.length && !isSpace(tag[i]) && tag[i] !== ">") i++;
      out.push({ name, value: tag.slice(j, i), start, end: i, valueStart: j, valueEnd: i });
    }
  }
  return out;
}

/** An attribute's value in an opening tag ("" when it has none), or undefined when the tag lacks it. */
export function attributeOf(tag: string, name: string): string | undefined {
  const found = attributesOf(tag).find((a) => a.name.toLowerCase() === name.toLowerCase());
  return found ? (found.value ?? "") : undefined;
}

/**
 * An opening tag without the attributes whose name passes the test (a regular
 * expression without the g flag), each with the space before it, unless the
 * next one follows with no space: <form hx-post="/x"class="a"> gives <form class="a">.
 */
export function withoutAttributes(tag: string, names: RegExp): string {
  let out = tag;
  for (const a of attributesOf(tag).reverse()) {
    if (!names.test(a.name)) continue;
    const spaced = isSpace(tag[a.start - 1]);
    const joined = a.end < tag.length && !isSpace(tag[a.end]) && tag[a.end] !== ">" && tag[a.end] !== "/";
    out = out.slice(0, spaced ? a.start - 1 : a.start) + (spaced && joined ? " " : "") + out.slice(a.end);
  }
  return out;
}
