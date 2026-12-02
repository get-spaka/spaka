// The help's pages (Starlight) get what the site's layout gives the others:
// their sharing picture (src/lib/share.ts) and the visits' counter (Q604).
import { defineRouteMiddleware } from "@astrojs/starlight/route-data";
import { SHARE_HEIGHT, SHARE_WIDTH, shareImage } from "./lib/share";
import { WEB_ANALYTICS_TOKEN } from "./site";

export const onRequest = defineRouteMiddleware((context) => {
  const { head } = context.locals.starlightRoute;
  const image = new URL(shareImage(context.url.pathname), context.site).href;
  head.push(
    { tag: "meta", attrs: { property: "og:image", content: image } },
    { tag: "meta", attrs: { property: "og:image:width", content: String(SHARE_WIDTH) } },
    { tag: "meta", attrs: { property: "og:image:height", content: String(SHARE_HEIGHT) } },
  );
  if (WEB_ANALYTICS_TOKEN) {
    head.push({
      tag: "script",
      attrs: {
        defer: true,
        src: "https://static.cloudflareinsights.com/beacon.min.js",
        "data-cf-beacon": JSON.stringify({ token: WEB_ANALYTICS_TOKEN }),
      },
    });
  }
});
