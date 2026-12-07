# Spaka v2: heroes as varied as the businesses

## Status (2026-11-23): the five suggestions applied and measured, then the move by character (Q444) and the surface by direction (Q445)

| Suggestion | Done | Commits |
|---|---|---|
| 1. The wider bench: six opposite businesses, Claude and Gemini, the variety counted (Q439) | ✅ | bc726bc, 417c69b |
| 2. Seven heroes with new compositions, sixteen in all (Q440) | ✅ | 68e5206 |
| 3. The skill and the gallery speak of the same moves (Q441) | ✅ | 4a9897e |
| 4. The skills' examples no longer push toward a single look (Q442) | ✅ | a1a21dd |
| 5. The agent can rewrite the hero's structure (Q443) | ✅ | a56bafd |
| Measurement and record | ✅ | a0061a2 |
| 6. The move follows the business's character, no longer its trade (Q444) | ✅ | 46bbbd3, bd837cd |
| 7. The light surface follows the direction (Q445) | ✅ | cb4235d |

Measured on 2026-11-23 with the bench, six businesses per agent:

| | Claude before | Claude after | Gemini before | Gemini after |
|---|---|---|---|---|
| Different heroes out of 6 | 4 (editorial ×3) | 6 | 3 (editorial ×4) | 6 |
| Different heading fonts | 6 | 6 | 3 (Cormorant ×4) | 4 |
| Serif headings | 4 | 1 | 5 | 3 |
| Dark sites | 2 | 2 | 1 | 1 |
| Time for the six | 2 316 s | 2 479 s | 1 388 s | 1 250 s |

After, each site opens on the move the skill gives its character, with both agents: mosaic for the pastry shop, giant type for the tattoo artist, dark statement for the bar, index for the notary, split screen for the climbing gym, full-bleed photo for the wedding. The giant type in a wide font overflowed its rule by a few pixels on a computer: its heading is a little smaller (`12vw`, `11rem` at most).

Still open after this measurement:
- both agents chose the same move for the same trade, since the skill's table gave one move per trade: two tattoo artists would open the same way. You chose to make the move follow the business's character (Q444, below);
- Gemini keeps a cream surface on five sites out of six: settled by Q445, further down.

## The move by character (Q444)

The web-design skill's table describes each move by the character it serves (loud and graphic, sensory, precise and sober…), and its examples put the same trade under several moves. The agent reads the character in the maker's words. The skill's examples do not name the bench's businesses, so that the bench measures the rule and not an example.

The bench gains two businesses of a trade already present: Trait Fin, a calm, by-appointment fine line tattoo artist, and Chou Bidou, a colorful pastry shop that families love. Its table says whether each pair opens on different heroes.

Measured on 2026-11-23: Gemini on the eight businesses, Claude on the two pairs.

| Pair | Claude | Gemini |
|---|---|---|
| Encre Sauvage / Trait Fin | giant type / overlap (rewritten as a light panel beside botanical plates) | dark statement / serif magazine |
| Maison Odile / Chou Bidou | mosaic / split screen | mosaic / split screen |

Both pairs open differently with both agents. With Gemini, the eight sites open on seven different heroes, the tattoo artist and the bar both on the dark statement. The two agents no longer always agree on the same business: Encre Sauvage opens on giant type with Claude, on the dark statement with Gemini. Time: Claude 1 631 s for four, Gemini 1 915 s for eight.

## The light surface follows the direction (Q445)

Gemini's cream came from its own taste: no text of Spaka's suggested it, and the skill only said "light or dark by character". The skill's Color section now gives the light surface a family chosen with the direction: pure white or cool gray for the precise and the graphic, a pale tint of the primary color for the bright and the playful, a warm paper only for the warm or the literary. "The warm off-white of every site" joins what looks generic. The bench's table counts the sites on a warm off-white.

| Light sites on a warm off-white | Before Q445 | After Q445 |
|---|---|---|
| Gemini (eight businesses) | 5 out of 6 | 2 out of 6 (the wedding on warm paper, Chou Bidou on a pale pink drawn from its color) |
| Claude (the two pairs) | 2 out of 4 | 0 out of 4 |

Gemini's pastry shop and notary are now on white. Pairs of the same trade still open differently with both agents.

## Context

After the web-design bench with Gemini (Q438), the pastry shop and the architecture studio opened the same way, with Claude as with Gemini. You asked for an analysis, then to apply its five suggestions in order, on a branch.

The causes found:
- the gallery had nine heroes, all a heading beside or above an image, and forbade text over an image;
- the web-design skill named moves that no hero had (the image that overlaps its text): the agent fell back on the editorial hero;
- its examples primed a literary look: a serif at the top of the fonts, a "quiet and literary" direction, the editorial hero in the gallery skill's example;
- a placed block kept its structure, the hero included.

## The bench

`e2e/agent-design.e2e.ts` (opt-in, `SPAKA_REAL_AGENT=1`, the agent chosen by `SPAKA_DESIGN_AGENT`, some of the businesses by `SPAKA_DESIGN_BRIEFS`, the label by `SPAKA_DESIGN_LABEL`). For each site: the block that opens the home page, what the agent asked the gallery for its hero, the fonts, the theme's surface and primary color. One table per run in `e2e/.runs/agent-design/<label>-<agent>.md`, and `node e2e/agent-design-sheet.ts [desktop-1|phone-1]` puts the first screens side by side.

The "before" ran on a copy of `main` (0dd9669) with the bench (bc726bc) and the fix to Claude's connection from a worktree (417c69b), without suggestions 2 to 5; the "after" on this branch.
