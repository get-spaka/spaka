import { getImage } from "astro:assets";

// The templates' covers and hover pictures, from templates.spaka.app, made
// WebPs of the widths they are shown at when the site is built (Astro's image
// service, its remote domain allowed in astro.config.ts): the catalogue's own
// are full size, ten times the weight of a card's.

export type Sized = { src: string; srcset: string };

/** A 16:10 picture at each of `widths`, cropped from its top. */
export async function sized(url: string, widths: number[]): Promise<Sized> {
  const image = await getImage({
    src: url,
    width: widths[0]!,
    height: Math.round((widths[0]! * 10) / 16),
    widths,
    format: "webp",
    quality: 78,
    fit: "cover",
    position: "top",
  });
  return { src: image.src, srcset: image.srcSet.attribute };
}
