// keep_image (Q798): an image Antigravity's own generate_image made, brought
// into the website's media/ as WebP with its alternative text and how it was
// made, as Spaka's generate_image does (Q423-Q429). The CLI saves its images
// in its own place (`.gemini/antigravity-cli/brain/<session>/`); only a file
// there is taken, never one of the maker's elsewhere.
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { addImage, MAX_WIDTH } from "../../media/library";
import type { SpakaToolDef } from "../spaka-tools";
import { readBrainFile } from "./brain-file";
import type { AgyWindows } from "./spawn";

/** The largest image taken: the CLI's are about 0.6 MB. */
const MAX_BYTES = 25 * 1024 * 1024;
/** The most pixels decoded: a file small on disk may unfold into gigabytes. */
const MAX_PIXELS = 50_000_000;

/** How generated images are said to be made, in the media library and the credits. */
export const AGY_IMAGE_MODEL = "Antigravity";

const text = (t: string) => [{ type: "text" as const, text: t }];

export function keepImageTool(home: string, root: string, now = () => new Date(), windows?: AgyWindows): SpakaToolDef {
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
      let path: string;
      try {
        path = input.path.startsWith("file:") ? fileURLToPath(input.path) : input.path;
      } catch {
        return text(`${input.path} is not a file address Spaka can read.`);
      }
      const read = await readBrainFile(home, path, MAX_BYTES, windows);
      if ("problem" in read)
        return text(
          read.problem === "outside"
            ? "keep_image takes only an image your own generate_image saved: give the path it answered with."
            : read.problem === "missing"
              ? `${input.path} does not exist.`
              : read.problem === "not-a-file"
                ? "This is not an image file: give the path generate_image saved."
                : "This file is too large for an image.",
        );
      const bytes = read.bytes;
      try {
        const sharp = (await import("sharp")).default;
        const webp = await sharp(bytes, { failOn: "error", limitInputPixels: MAX_PIXELS })
          .rotate()
          .resize({ width: MAX_WIDTH, withoutEnlargement: true })
          .webp({ quality: 85 })
          .toBuffer();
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
