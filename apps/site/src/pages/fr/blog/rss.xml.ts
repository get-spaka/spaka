import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { pathIn, words } from "../../../i18n";
import { posts } from "../../../lib/blog";

// The blog's feed in this language (the plan's slice 7).
export async function GET(context: APIContext) {
  const w = words("fr");
  return rss({
    title: `Spaka · ${w["blog.title"]}`,
    description: w["blog.lead"],
    site: context.site!,
    items: (await posts("fr")).map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.date,
      author: post.data.author,
      link: pathIn("fr", `/blog/${post.slug}/`),
    })),
  });
}
