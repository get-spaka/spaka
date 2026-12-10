// The base path (Q586): where a website starts in its address, "/" at the root
// of a domain, "/<repository>/" for a project site on GitHub Pages. A static
// export writes every address it makes from the root ("/assets/site.css",
// "/about"), so under a base path each one is written again with it in front:
// in the pages' attributes, their inline styles and import map, and in the
// stylesheets. The site's own scripts are copied as they are.

import { attributeOf, attributesOf, NAME_END, TAG_REST } from "@spaka/runtime";

/**
 * A base path as written by the maker, made into "/" or "/a/b/": a leading and
 * a trailing slash, no empty part, nor a part that is "." or "..". Undefined
 * for what cannot be one: a full address, spaces, a query.
 */
export function normalBasePath(value: string): string | undefined {
  const parts = value.trim().split("/").filter(Boolean);
  if (parts.some((p) => p === "." || p === ".." || !/^[\w.~@!$&'()*+,;=%-]+$/.test(p))) return undefined;
  return parts.length ? `/${parts.join("/")}/` : "/";
}

/** The base path given, or "/" when it is none or not one. */
const prefixOf = (base: string | undefined) => {
  const normal = base === undefined ? "/" : normalBasePath(base);
  return normal && normal !== "/" ? normal.slice(0, -1) : "";
};

/** An address from the root ("/x", not "//host/x") with the base path in front. */
function rebase(url: string, prefix: string): string {
  return url.startsWith("/") && !url.startsWith("//") ? `${prefix}${url}` : url;
}

/** The attributes whose value is one address. */
const ONE =
  "href|src|action|formaction|poster|data|hx-get|hx-post|hx-put|hx-patch|hx-delete|hx-push-url|hx-replace-url";
const REBASED = new RegExp(`^(?:${ONE}|srcset|imagesrcset|data-modules|style|content)$`, "i");
/** A tag's addresses from the root, under the base path: its attributes read as the browser reads them, so a handler's `href = '/a'` stays as written. */
function rebaseTag(tag: string, prefix: string): string {
  let out = tag;
  for (const a of attributesOf(tag).reverse()) {
    if (a.value === undefined || !REBASED.test(a.name)) continue;
    out = out.slice(0, a.valueStart) + rebaseAttr(a.name, a.value, prefix) + out.slice(a.valueEnd);
  }
  return out;
}

function rebaseAttr(name: string, value: string, prefix: string): string {
  const n = name.toLowerCase();
  if (n === "srcset" || n === "imagesrcset")
    return value.replace(/(^|,)(\s*)(\S+)/g, (_m, comma, space, url) => `${comma}${space}${rebase(url, prefix)}`);
  if (n === "data-modules") return value.replace(/\S+/g, (url) => rebase(url, prefix));
  if (n === "style") return cssUrls(value, prefix);
  // content: only an address from the root (a meta's picture), never a sentence.
  if (n === "content") return /^\/(?!\/)\S*$/.test(value) ? rebase(value, prefix) : value;
  return rebase(value, prefix);
}

function cssUrls(css: string, prefix: string): string {
  return css
    .replace(/url\(\s*(["']?)(\/(?!\/)[^"')]*)\1\s*\)/gi, (_m, q, url) => `url(${q}${prefix}${url}${q})`)
    .replace(/@import\s+(["'])(\/(?!\/)[^"']*)\1/gi, (_m, q, url) => `@import ${q}${prefix}${url}${q}`);
}

/** A stylesheet's addresses from the root, under the base path. */
export function cssWithBasePath(css: string, base: string | undefined): string {
  const prefix = prefixOf(base);
  return prefix ? cssUrls(css, prefix) : css;
}

/** A page's or a fragment's addresses from the root, under the base path. */
export function htmlWithBasePath(html: string, base: string | undefined): string {
  const prefix = prefixOf(base);
  if (!prefix) return html;
  // What a script writes in its strings, or a comment holds, is read as before:
  // each style block whole, each other tag up to its first ">".
  const tagsIn = (text: string) =>
    text.replace(
      /(<style\b[^>]*>)([\s\S]*?)(<\/style>)|<[a-z][^>]*>/gi,
      (tag, open?: string, css?: string, close?: string) =>
        open !== undefined ? open + cssUrls(css ?? "", prefix) + close : rebaseTag(tag, prefix),
    );
  return html.replace(
    CHUNKS,
    (
      chunk,
      comment?: string,
      styleOpen?: string,
      style?: string,
      styleClose?: string,
      scriptOpen?: string,
      script?: string,
      scriptClose?: string,
    ) => {
      if (comment !== undefined) return tagsIn(comment);
      if (styleOpen !== undefined) return styleOpen + cssUrls(style ?? "", prefix) + styleClose;
      if (scriptOpen !== undefined) {
        const text = script ?? "";
        if (/^\s*importmap\s*$/i.test(attributeOf(scriptOpen, "type") ?? ""))
          return scriptOpen + text.replace(/"(\/(?!\/)[^"]*)"/g, (_m, url) => `"${prefix}${url}"`) + scriptClose;
        // A script's text is code, not HTML: its quotes need not pair.
        return rebaseTag(scriptOpen, prefix) + tagsIn(text) + scriptClose;
      }
      return rebaseTag(chunk, prefix);
    },
  );
}

/**
 * The comments, the style blocks and the scripts first, whole, a script's or a
 * style's opening tag, content and closing tag in groups; then every other
 * opening tag. A tag ends at the first ">" outside its quoted values; a script
 * or a style at its closing tag, which may hold spaces (</script >).
 */
const CHUNKS = new RegExp(
  [
    // <!--> and <!---> end where they start, and --!> ends one too, as for the browser.
    "(<!--(?:-?>|[\\s\\S]*?(?:--!?>|$)))",
    `(<style${NAME_END}${TAG_REST}>)([\\s\\S]*?)(<\\/style[\\t\\n\\f\\r ]*>)`,
    `(<script${NAME_END}${TAG_REST}>)([\\s\\S]*?)(<\\/script[\\t\\n\\f\\r ]*>)`,
    `<[a-z]${TAG_REST}>`,
  ].join("|"),
  "gi",
);
