// The apply_patch trial's pictures side by side (docs/spikes/apply-patch.md):
// one row a brief, one column an arm after a turn (Write and Edit, then
// apply_patch, after the first build and after the last change), from what
// agent-patch.e2e.ts left in e2e/.runs/agent-patch/. Run after the trial:
//
//   node e2e/agent-patch-sheet.ts [desktop-1|desktop-3|phone-1]
//
// Writes e2e/.runs/agent-patch/sheet-<picture>.png.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const dir = join(import.meta.dirname, ".runs/agent-patch");
const picture = process.argv[2] ?? "desktop-1";
const sharp = createRequire(join(import.meta.dirname, "../apps/desktop/package.json"))("sharp");

const BRIEFS = ["patisserie", "notary", "climbing", "bar"];
const COLUMNS = [
  { id: "write-0", title: "Write/Edit, built" },
  { id: "patch-0", title: "apply_patch, built" },
  { id: "write-2", title: "Write/Edit, changed twice" },
  { id: "patch-2", title: "apply_patch, changed twice" },
];
const shot = (column: string, brief: string) => {
  const [arm, turn] = column.split("-");
  return join(dir, `${arm}-${brief}-${turn}-${picture}.png`);
};
const columns = COLUMNS.filter((c) => BRIEFS.some((b) => existsSync(shot(c.id, b))));
const briefs = BRIEFS.filter((b) => columns.some((c) => existsSync(shot(c.id, b))));
if (!columns.length) throw new Error(`no ${picture} pictures in ${dir}: run the trial first`);

const phone = picture.startsWith("phone");
const width = phone ? 240 : 480;
const height = phone ? 520 : 300;
const gap = 16;
const label = 28;
const left = 110;
const text = (s: string, w: number, size = 16) =>
  Buffer.from(
    `<svg width="${w}" height="${label}"><text x="0" y="${label - 8}" font-family="Helvetica" font-size="${size}" fill="#222">${s}</text></svg>`,
  );

const composites: { input: Buffer; left: number; top: number }[] = [];
columns.forEach((c, i) => {
  composites.push({ input: text(c.title, width), left: left + i * (width + gap), top: 0 });
});
for (const [row, brief] of briefs.entries()) {
  const top = label + row * (height + gap);
  composites.push({ input: text(brief, left - 8, 15), left: 0, top: top + height / 2 - label });
  for (const [i, column] of columns.entries()) {
    const file = shot(column.id, brief);
    if (!existsSync(file)) continue;
    const input = await sharp(file).resize(width, height, { fit: "cover", position: "top" }).png().toBuffer();
    composites.push({ input, left: left + i * (width + gap), top });
  }
}
const out = join(dir, `sheet-${picture}.png`);
await sharp({
  create: {
    width: left + columns.length * (width + gap),
    height: label + briefs.length * (height + gap),
    channels: 3,
    background: "#ffffff",
  },
})
  .composite(composites)
  .png()
  .toFile(out);
process.stdout.write(`${out}\n`);
