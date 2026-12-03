import { type CollectionEntry, getCollection } from "astro:content";
import type { Lang } from "../i18n";

// The blog's posts (the plan's slice 7, Q602): each in its language's folder,
// newest first. A post not yet translated shows in the other language with a
// note saying so.

export type Post = CollectionEntry<"blog"> & { slug: string; lang: Lang };

function read(entry: CollectionEntry<"blog">): Post {
  const [lang, slug] = entry.id.split("/") as [Lang, string];
  return Object.assign(entry, { lang, slug });
}

/** The posts to list in `lang`: its own, and the other language's not yet translated, newest first. */
export async function posts(lang: Lang): Promise<Post[]> {
  const all = (await getCollection("blog")).map(read);
  const own = all.filter((p) => p.lang === lang);
  const missing = all.filter((p) => p.lang !== lang && !own.some((o) => o.slug === p.slug));
  return [...own, ...missing].sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}
