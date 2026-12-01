// The base path (Q586): a static site's addresses from the root, written again under it.
import { describe, expect, test } from "vitest";
import { cssWithBasePath, htmlWithBasePath, normalBasePath } from "./base-path.ts";

describe("a base path as the maker writes it (Q586)", () => {
  test("becomes / or /a/b/", () => {
    expect(normalBasePath("")).toBe("/");
    expect(normalBasePath(" / ")).toBe("/");
    expect(normalBasePath("terra-lenta")).toBe("/terra-lenta/");
    expect(normalBasePath("/terra-lenta")).toBe("/terra-lenta/");
    expect(normalBasePath("//shop//winter/")).toBe("/shop/winter/");
  });
  test("is not a full address, nor has spaces, a query, a dot part", () => {
    for (const bad of ["https://example.com/x", "a b", "/x?y=1", "/x#y", "/../x", "/./x"])
      expect(normalBasePath(bad)).toBeUndefined();
  });
});

describe("a page under a base path (Q586)", () => {
  const page = (html: string) => htmlWithBasePath(html, "/terra-lenta/");

  test("its links, pictures, scripts and forms from the root get it in front", () => {
    expect(
      page(
        `<a href="/">Home</a><a href='/about'>About</a><img src=/media/a.jpg alt="x"><link rel="stylesheet" href="/assets/site.css"><script src="/assets/htmx.js" defer></script><form action="/x" method="post"><button formaction="/y">Go</button></form><video poster="/media/p.jpg"></video>`,
      ),
    ).toBe(
      `<a href="/terra-lenta/">Home</a><a href='/terra-lenta/about'>About</a><img src=/terra-lenta/media/a.jpg alt="x"><link rel="stylesheet" href="/terra-lenta/assets/site.css"><script src="/terra-lenta/assets/htmx.js" defer></script><form action="/terra-lenta/x" method="post"><button formaction="/terra-lenta/y">Go</button></form><video poster="/terra-lenta/media/p.jpg"></video>`,
    );
  });

  test("what is not from the root stays: other sites, //hosts, anchors, relative paths, mail", () => {
    const html = `<a href="https://example.com/">x</a><img src="//cdn.example.com/a.png"><a href="#top">t</a><a href="about">a</a><a href="mailto:a@b.c">m</a>`;
    expect(page(html)).toBe(html);
  });

  test("htmx's requests, the srcset's pictures and the start script's modules", () => {
    expect(
      page(
        `<div hx-get="/fragments/slots" hx-push-url="true"></div><form hx-post="/_data/book"></form><img srcset="/media/a-480.webp 480w, /media/a-960.webp 960w" src="/media/a.jpg"><script src="/assets/spaka-start.js" data-modules="/scripts/a.js /scripts/b.js" defer></script>`,
      ),
    ).toBe(
      `<div hx-get="/terra-lenta/fragments/slots" hx-push-url="true"></div><form hx-post="/terra-lenta/_data/book"></form><img srcset="/terra-lenta/media/a-480.webp 480w, /terra-lenta/media/a-960.webp 960w" src="/terra-lenta/media/a.jpg"><script src="/terra-lenta/assets/spaka-start.js" data-modules="/terra-lenta/scripts/a.js /terra-lenta/scripts/b.js" defer></script>`,
    );
  });

  test("its styles' url(), its import map, a meta's picture; never a sentence, nor a script's code", () => {
    expect(
      page(
        `<section style="background-image: url('/media/bg.jpg')"></section><style>.a{background:url(/media/b.png)}</style><script type="importmap">{"imports":{"three":"/assets/packages/three@0.187.0.js"}}</script><meta property="og:image" content="/media/og.jpg"><meta name="description" content="Rooms / views"><script>fetch("/x")</script>`,
      ),
    ).toBe(
      `<section style="background-image: url('/terra-lenta/media/bg.jpg')"></section><style>.a{background:url(/terra-lenta/media/b.png)}</style><script type="importmap">{"imports":{"three":"/terra-lenta/assets/packages/three@0.187.0.js"}}</script><meta property="og:image" content="/terra-lenta/media/og.jpg"><meta name="description" content="Rooms / views"><script>fetch("/x")</script>`,
    );
  });

  test("at the root, nothing changes", () => {
    const html = `<a href="/about">x</a>`;
    expect(htmlWithBasePath(html, "/")).toBe(html);
    expect(htmlWithBasePath(html, undefined)).toBe(html);
  });
});

test("a stylesheet's url() and @import from the root get the base path (Q586)", () => {
  expect(
    cssWithBasePath(
      `@import "/assets/fonts.css";.a{background:url(/media/a.png)}.b{background:url("/media/b.png")}.c{background:url(data:image/png;base64,AA)}.d{src:url(//fonts.example.com/f.woff2)}`,
      "/terra-lenta",
    ),
  ).toBe(
    `@import "/terra-lenta/assets/fonts.css";.a{background:url(/terra-lenta/media/a.png)}.b{background:url("/terra-lenta/media/b.png")}.c{background:url(data:image/png;base64,AA)}.d{src:url(//fonts.example.com/f.woff2)}`,
  );
});
