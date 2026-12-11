// keep_image (Q798): an image Antigravity's own generate_image made, brought
// into the website's media/ as WebP with its alternative text and how it was
// made, as Spaka's generate_image does (Q423-Q429). The CLI saves its images
// in its own place (`.gemini/antigravity-cli/brain/<session>/`); only a file
// there is taken, never one of the maker's elsewhere.
import { readFileSync, statSync } from "node:fs";
import { join, sep } from "node:path";
import { z } from "zod";
import { addImage } from "../../media/library";
import type { SpakaToolDef } from "../spaka-tools";
import { real } from "./spawn";

/** The largest image taken: the CLI's are about 0.6 MB. */
const MAX_BYTES = 25 * 1024 * 1024;

/** How generated images are said to be made, in the media library and the credits. */
export const AGY_IMAGE_MODEL = "Antigravity";

const text = (t: string) => [{ type: "text" as const, text: t }];

export function keepImageTool(home: string, root: string, now = () => new Date()): SpakaToolDef {
  return {
    name: "keep_image",
    description:
      "Adds to the project's media/ an image your own generate_image saved, with its alternative text, and answers with its address. Give the path generate_image saved the file at.",
    shape: {
      path: z.string().describe("The full path of the file your generate_image saved"),
      prompt: z.string().describe("What you asked generate_image for, as you wrote it"),
      name: z.string().describe('A short file name for it, without extension, e.g. "linen-texture"'),
      alt: z
        .string()
        .describe(
          "What the image shows, for those who cannot see it, in the language of the maker's message (the site's)",
        ),
    },
    run: async (input: { path: string; prompt: string; name: string; alt: string }) => {
      const brain = real(join(home, ".gemini", "antigravity-cli", "brain"));
      const file = real(input.path.replace(/^file:\/\//, ""));
      if (!file.startsWith(brain + sep))
        return text("keep_image takes only an image your own generate_image saved: give the path it answered with.");
      let size: number;
      try {
        size = statSync(file).size;
      } catch {
        return text(`${input.path} does not exist.`);
      }
      if (size > MAX_BYTES) return text("This file is too large for an image.");
      try {
        const sharp = (await import("sharp")).default;
        const webp = await sharp(readFileSync(file), { failOn: "error" }).webp({ quality: 85 }).toBuffer();
        const added = await addImage(root, input.name || "generated", webp, {
          alt: input.alt ?? "",
          generated: { model: AGY_IMAGE_MODEL, prompt: input.prompt?.trim() ?? "", date: now().toISOString() },
        });
        return text(
          `Added as /${added.path}${added.width ? ` (${added.width}×${added.height})` : ""}. Write <img src="/${added.path}" …> in a page, part or record without an alt attribute: Spaka takes its alternative text from ${added.path.replace(/\.[^.]+$/, ".json")}, where the maker can change it. Look at the page to see it in place.`,
        );
      } catch (e) {
        return text(`This file is not an image Spaka can use: ${(e as Error).message}`);
      }
    },
  };
}
