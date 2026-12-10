// A website's icon (Q746): its own favicon.ico or favicon.svg at its root, or
// else Spaka's, which the export writes as favicon.svg. Without one, every
// browser asks for /favicon.ico and gets a 404, an error in its console.
// Letting the maker give their own icon comes later.

import { attributeOf, openingTags } from "./tags.ts";

/** Spaka's icon, the app's (apps/desktop/build/icon.svg). */
export const SPAKA_ICON = `<svg width="512" height="512" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
<title>Spaka</title>
<path d="M452 0H60C26.8629 0 0 26.8629 0 60V452C0 485.137 26.8629 512 60 512H452C485.137 512 512 485.137 512 452V60C512 26.8629 485.137 0 452 0Z" fill="#817FCC"/>
<path d="M258.22 410.62Q222.09 410.62 195.24 399.42Q168.4 388.21 153.36 366.41Q138.32 344.61 137.31 312.32L198.27 312.32Q199.28 327.46 207.15 337.55Q215.02 347.64 228.04 352.69Q241.06 357.73 257.61 357.73Q273.96 357.73 286.08 353.09Q298.19 348.45 304.85 339.87Q311.51 331.29 311.51 320.19Q311.51 309.89 305.45 303.03Q299.4 296.17 287.99 291.22Q276.59 286.28 260.04 282.44L227.14 274.17Q188.78 264.88 167.08 245Q145.38 225.12 145.38 192.21Q145.38 164.96 160.12 144.48Q174.86 123.99 200.49 112.68Q226.13 101.38 259.03 101.38Q292.54 101.38 317.46 112.89Q342.39 124.39 356.22 144.68Q370.05 164.96 370.65 191.61L310.1 191.61Q308.48 173.64 294.86 163.75Q281.23 153.86 258.42 153.86Q242.88 153.86 231.98 158.3Q221.08 162.74 215.33 170.52Q209.57 178.29 209.57 188.18Q209.57 199.08 216.23 206.24Q222.9 213.41 233.8 218.05Q244.7 222.69 257.41 225.72L284.46 232.18Q303.64 236.62 320.09 243.99Q336.54 251.36 348.85 261.95Q361.17 272.55 367.93 287.09Q374.69 301.62 374.69 320.39Q374.69 347.84 360.86 368.13Q347.04 388.42 321 399.52Q294.96 410.62 258.22 410.62Z" fill="white"/>
</svg>
`;

/** The address of a website's icon, given which of its root's icons it has. */
export function iconAddress(has: (path: string) => boolean): { href: string; spaka: boolean } {
  if (has("favicon.ico")) return { href: "/favicon.ico", spaka: false };
  if (has("favicon.svg")) return { href: "/favicon.svg", spaka: false };
  return { href: "/favicon.svg", spaka: true };
}

/** Whether a page links an icon of its own. */
export const linksIcon = (html: string) =>
  (html.match(openingTags("link")) ?? []).some((tag) =>
    /^\s*(?:shortcut\s+)?icon\b/i.test(attributeOf(tag, "rel") ?? ""),
  );
