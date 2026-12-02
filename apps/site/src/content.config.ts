import { defineCollection } from "astro:content";
import { docsLoader, i18nLoader } from "@astrojs/starlight/loaders";
import { docsSchema, i18nSchema } from "@astrojs/starlight/schema";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

// The site's content: the help's guides (Starlight, the plan's slice 6), the
// blog's posts and the versions' notes (slice 7), the privacy and legal pages
// (slice 9).
export const collections = {
  docs: defineCollection({ loader: docsLoader(), schema: docsSchema() }),
  // Starlight's own words, translated where its defaults don't fit (none yet).
  i18n: defineCollection({ loader: i18nLoader(), schema: i18nSchema() }),
  // A post per language folder: en/<slug>.md, fr/<slug>.md.
  blog: defineCollection({
    loader: glob({ pattern: "*/*.md", base: "./src/content/blog" }),
    schema: z.object({
      title: z.string(),
      description: z.string(),
      date: z.coerce.date(),
      author: z.string(),
    }),
  }),
  // The privacy page and the legal notice, per language folder: en/privacy.md,
  // fr/legal.md. `pending` says what is still to be completed, shown at the top.
  legal: defineCollection({
    loader: glob({ pattern: "*/*.md", base: "./src/content/legal" }),
    schema: z.object({
      title: z.string(),
      description: z.string(),
      updated: z.coerce.date(),
      pending: z.string().optional(),
    }),
  }),
  // The notes of each version, kept with the code (docs/releases/<version>.md).
  // Each named by its version, dots kept ("0.2.0", where the loader would make "020").
  releases: defineCollection({
    loader: glob({
      pattern: "*.md",
      base: "../../docs/releases",
      generateId: ({ entry }) => entry.replace(/\.md$/, ""),
    }),
  }),
};
