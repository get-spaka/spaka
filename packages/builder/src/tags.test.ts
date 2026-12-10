// A ">" inside a quoted attribute value, as in a handler's `() =>` or `>=`,
// does not end the tag for the export's rewriting of a page.
import { describe, expect, test } from "vitest";
import { htmlWithBasePath } from "./base-path.ts";
import { formsToServices } from "./builders/static.ts";
import { formsIn } from "./shared.ts";

/** Handlers holding ">", in double and single quotes. */
const HANDLERS = [
  `hx-on::after-request="if (event.detail.xhr.status >= 200) { this.reset() }"`,
  `hx-on::after-request='if (event.detail.xhr.status >= 200) { this.reset() }'`,
  `x-on:submit="items.filter((i) => i.done)"`,
  `x-on:submit='items.filter((i) => i.done)'`,
];

describe("a form with > in a handler", () => {
  test("is counted with its datasource", () => {
    for (const handler of HANDLERS)
      expect(formsIn(`<form ${handler} hx-post="/_data/newsletter" class="row"></form>`)).toEqual(["newsletter"]);
    expect(formsIn(`<form x-on:submit="go(' action=/_data/x') > 0"></form>`)).toEqual([]);
  });

  test("sent to a form service keeps its class and loses all of htmx's attributes", () => {
    for (const handler of HANDLERS) {
      const warnings: string[] = [];
      const html = formsToServices(
        `<form hx-post="/_data/newsletter" ${handler} class="row"><input name="email"></form>`,
        { newsletter: "https://formspree.io/f/abc" },
        "pages/index.liquid",
        warnings,
      );
      const kept = handler.startsWith("x-on") ? ` ${handler}` : "";
      expect(html).toBe(
        `<form action="https://formspree.io/f/abc" method="post"${kept} class="row"><input name="email"></form>`,
      );
      expect(warnings).toEqual([]);
    }
  });

  test("keeps the next attribute apart from the tag's name", () => {
    const html = formsToServices(
      `<form hx-post="/_data/contact"class="a"></form>`,
      { contact: "https://formspree.io/f/abc" },
      "pages/index.liquid",
      [],
    );
    expect(html).toBe(`<form action="https://formspree.io/f/abc" method="post" class="a"></form>`);
  });

  test("keeps a class that names an htmx attribute", () => {
    const html = formsToServices(
      `<form hx-post="/_data/contact" class="a hx-post b"></form>`,
      { contact: "https://formspree.io/f/abc" },
      "pages/index.liquid",
      [],
    );
    expect(html).toBe(`<form action="https://formspree.io/f/abc" method="post" class="a hx-post b"></form>`);
  });
});

describe("a page under a base path with > in an attribute", () => {
  const page = (html: string) => htmlWithBasePath(html, "/terra-lenta/");

  test("rewrites the addresses after the handler, and none inside it", () => {
    for (const handler of HANDLERS)
      expect(page(`<form ${handler} hx-post="/_data/newsletter"><img src="/media/a.jpg"></form>`)).toBe(
        `<form ${handler} hx-post="/terra-lenta/_data/newsletter"><img src="/terra-lenta/media/a.jpg"></form>`,
      );
    expect(page(`<a x-on:click="go(' href=/b') > 0" href="/c">`)).toBe(
      `<a x-on:click="go(' href=/b') > 0" href="/terra-lenta/c">`,
    );
  });

  test("reads a script's text as code, whose quotes need not pair", () => {
    expect(
      page(
        `<script src="/a.js">if (a<b) s.split('="');</script><style>.x{background:url(/m.jpg)}</style><img alt="y">`,
      ),
    ).toBe(
      `<script src="/terra-lenta/a.js">if (a<b) s.split('="');</script><style>.x{background:url(/terra-lenta/m.jpg)}</style><img alt="y">`,
    );
    expect(page(`<script>el.innerHTML = '<img src="/media/a.jpg">';</script>`)).toBe(
      `<script>el.innerHTML = '<img src="/terra-lenta/media/a.jpg">';</script>`,
    );
  });

  test("ends a script at its own closing tag, never at one past a comment", () => {
    expect(page(`<!-- <script> --><style>.a{background:url(/x.jpg)}</style><script src="/b.js"></script>`)).toBe(
      `<!-- <script> --><style>.a{background:url(/terra-lenta/x.jpg)}</style><script src="/terra-lenta/b.js"></script>`,
    );
    expect(page(`<script>go()</script ><style>.a{background:url(/x.jpg)}</style><script></script>`)).toBe(
      `<script>go()</script ><style>.a{background:url(/terra-lenta/x.jpg)}</style><script></script>`,
    );
    expect(page(`<!-- <img src="/a.jpg"> -->`)).toBe(`<!-- <img src="/terra-lenta/a.jpg"> -->`);
    // <!--> and <!---> are whole comments for the browser, and --!> ends one.
    expect(page(`<!---><img alt="a>b" src="/a.jpg"><!-- x --!><img alt="a>b" src="/b.jpg"><!-- y -->`)).toBe(
      `<!---><img alt="a>b" src="/terra-lenta/a.jpg"><!-- x --!><img alt="a>b" src="/terra-lenta/b.jpg"><!-- y -->`,
    );
    expect(page(`<!--> <style>.a{background:url(/x.jpg)}</style><script type="importmap">{"a":"/a.js"}</script>`)).toBe(
      `<!--> <style>.a{background:url(/terra-lenta/x.jpg)}</style><script type="importmap">{"a":"/terra-lenta/a.js"}</script>`,
    );
    expect(page(`<script>s='<style>.a{background:url(/x.jpg)}</style>'</script>`)).toBe(
      `<script>s='<style>.a{background:url(/terra-lenta/x.jpg)}</style>'</script>`,
    );
  });

  test("reads attributes as the browser does", () => {
    expect(page(`<a b/c="href=/x" href="/y">`)).toBe(`<a b/c="href=/x" href="/terra-lenta/y">`);
  });

  test("reads attributes with no space between them", () => {
    expect(page(`<img alt="x"src="/media/a.jpg">`)).toBe(`<img alt="x"src="/terra-lenta/media/a.jpg">`);
  });

  test("reads a style block and the import map after a tag with > in it", () => {
    expect(
      page(
        `<style data-note="a > b">.x{background:url(/media/a.jpg)}</style><script type="importmap" data-note='a > b'>{"imports":{"x":"/assets/x.js"}}</script>`,
      ),
    ).toBe(
      `<style data-note="a > b">.x{background:url(/terra-lenta/media/a.jpg)}</style><script type="importmap" data-note='a > b'>{"imports":{"x":"/terra-lenta/assets/x.js"}}</script>`,
    );
  });
});
