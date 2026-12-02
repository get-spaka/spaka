// The site's English words. fr.ts has the same keys, in French (Q596); the
// glossary's words for both (GLOSSARY.md, "In French").
export const en = {
  "meta.title": "Spaka · Your computer. Your favorite model. Free and open source.",
  "meta.description":
    "Spaka builds your website with an AI agent, right on your desktop. Describe it, watch it take shape, change anything by hand, publish in one click.",
  "lang.name": "English",
  skip: "Skip to content",
  "nav.label": "Main",
  "nav.menu": "Menu",
  "nav.home": "Spaka, home page",
  "nav.templates": "Templates",
  "nav.help": "Help",
  "nav.blog": "Blog",
  "nav.changelog": "Changelog",
  "nav.github": "GitHub",
  "nav.download": "Download",
  "hero.title1": "Your computer.",
  "hero.title2": "Your favorite model.",
  "hero.title3": "Free and open source.",
  "hero.lead":
    "Spaka builds your website with an AI agent, right on your desktop. Describe it, watch it take shape, change anything by hand, publish in one click.",
  "hero.download": "Download Spaka",
  "hero.code": "View the code",
  "footer.label": "Site",
  "footer.tagline": "Build websites by talking to an agent, on your own machine.",
  "footer.license": "Free and open source, under the MIT license.",
  "footer.product": "Product",
  "footer.resources": "Resources",
  "footer.legal": "Legal",
  "footer.privacy": "Privacy",
  "footer.notice": "Legal notice",
  "footer.language": "Language",
  "banner.text": "This page is also in English.",
  "banner.link": "See it in English",
  "banner.close": "Close",
  "notFound.meta": "Page not found · Spaka",
  "notFound.title": "This page doesn't exist.",
  "notFound.lead": "It may have moved, or its address has a typo.",
  "notFound.home": "Back to the home page",
} as const;

/** Every key of the site's words, each language giving its own. */
export type Words = { readonly [K in keyof typeof en]: string };
