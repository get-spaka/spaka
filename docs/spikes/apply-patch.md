# Spike: apply_patch for GPT in Spaka's own harness

Ran on 2026-12-07, with GPT-6.2 Sol on an OpenAI key. The trial's code is kept on the branch `spike/apply-patch`.

## What we learned

- The installed pi-ai (1.6.0) sends a tool with a Lark grammar to OpenAI as a custom tool, and streams its input with `response.custom_tool_call_input.delta`. GPT-6.2 Sol has `supportsOpenAIGrammarTools` in pi-ai's catalog, and OpenAI accepted the grammar on every call.
- **The preview may follow a new file a little better with a patch; the bench cannot say how much.** By the bench's measure, the preview showed the file for 88–91 % of a first build's writing calls' streaming time with apply_patch, against 65–87 % with Write and Edit. But the measure counts from the first rendering of the file, not from the first change on screen. A changed file is rendered as soon as the patch names it, before any of its lines arrive, and a patch that is refused is rendered unchanged until its end. So the measure favors apply_patch, and the change turns' 82–99 % mean little.
- **GPT misses about one patch in ten.** 5 of the 55 patches of the three first builds were refused because the lines they kept or removed were not in the file. Each one cost a read and a new try. None of the 84 Write and Edit calls of the first builds were refused, nor any of the 113 calls of the Write/Edit arm.
- **The first builds were as fast or slower with apply_patch**: 434 s and 504 s for the pâtisserie, against 311 s; 161 s for the notary, against 147 s.
- **GPT writes more with apply_patch.** A build streamed 26–44 thousand characters into patches, against 19–21 thousand into Write and Edit. Part of it is the `+` before each line and the patches redone after a refusal. The rest is in the websites themselves, 4–47 % bigger (25.3 against 23.1 kB for the pâtisserie, 28.5 against 19.4 kB for the notary). No file grew abnormally in either arm: the largest growth in a change turn was a footer or a list of questions gaining its new lines.
- **The cost is close**: $0.37–0.49 for a build with apply_patch, $0.38–0.42 with Write and Edit.
- **The websites are of the same quality.** Side by side, the first screens and the sections further down are as finished in both arms (see The pictures). The apply_patch websites have a few more sections filled in, such as the pâtisserie's opening hours.

**Recommendation: keep Write and Edit for GPT.** apply_patch's possible gain is the preview following the writing more closely, and the bench overstates it. It costs a refused patch in ten, with a matching that is already lenient, and turns that are no faster. Spaka chose its tools for the preview (ADR 0009), but a gain this uncertain is not worth slower turns to the maker, who waits for them. The trial does not need a decision number. It may be run again if a later model misses fewer patches: the bench is `e2e/agent-patch.e2e.ts`, on the branch, and its preview measure should then count from the first change on screen.

The trial was cut short. The OpenAI account's credit ran out at about 15:57 (UTC): every turn from then on stopped at once, and a call to the API made after the run was answered `billing_not_active` (the app's logs keep only "The agent stopped before finishing"). Matt had already chosen to stop at two websites per arm. The comparable runs are: two first builds in each arm (pâtisserie and notary), one more first build with apply_patch (the pâtisserie, in a first short run), one more first build with Write and Edit (the climbing gym), and the change turns of the Write/Edit arm. Each arm had one turn that stopped before finishing for no reason the bench kept: the pâtisserie's first change with apply_patch at 15:52 (48 s, its request failing half a second after eight reads), and the climbing gym's first change with Write and Edit at 15:56 (58 s). Both times the next turn, on the same history, went through: possibly a rate limit, since both arms ran at once on the same key. The notary's first change with apply_patch stopped at 15:57:49, after the credit ran out. So the change turns cannot be compared between the arms. The numbers are a first measure, not a verdict on many runs.

## The question

OpenAI says its GPT models are trained on `apply_patch`, a tool that adds, changes and deletes files with a patch, while Spaka gives GPT the file tools it has from Claude: Write and Edit (ADR 0012, Q417-Q436). Does apply_patch do better for GPT? The trial compares, on the same requests:

- the time of each turn;
- the writing calls that failed or were refused;
- the files that grow;
- how closely the preview follows the writing;
- the quality of the website, in pictures side by side.

## What was built for the trial

On `spike/apply-patch`, behind `SPAKA_PI_APPLY_PATCH=1`, for GPT on a ChatGPT plan or an OpenAI key alone. Claude, Gemini and Gemini on Vertex are untouched.

- `agent/pi/patch.ts`: the patch's Lark grammar, and the code that reads a patch, applies it and shows a patch still being written. A change is placed even if the spaces at the start or end of its lines differ: lenient, so a stricter matching would refuse more patches.
- `apply_patch` in place of Write and Edit, with the grammar for the provider's constrained sampling. Every change is worked out before any file is written: a patch that does not apply writes nothing. It needs no Read first, since the lines it changes must be in the file as it is.
- GPT's instructions say apply_patch where they say Write and Edit.
- The checks after a write (datasources, packages, imports) run for each file a patch names. Plan mode refuses apply_patch.
- The conversation's lines name the file a patch adds or changes.
- The live preview shows each file of a patch as it arrives. A new file grows line by line, its last line character by character. A change appears in place line by line, a page's unfinished piece closed as an Edit's is, and a stylesheet's change once it is whole.

## The bench

`e2e/agent-patch.e2e.ts` on the branch, one process per arm, both at once. The app runs in background mode, on GPT-6.2 Sol (OpenAI key) at its default effort. Each brief starts a new website from one message, then asks two changes:

1. "Add a section of five frequently asked questions just before the footer, and make the hero's title shorter."
2. "Make the main color a little darker everywhere, and add the phone number 05 56 00 00 00 and the address to the footer."

The briefs are those of the design bench: Maison Odile, a pâtisserie in Bordeaux; Claire Duval's notary office in Rennes; Grimpette, a climbing gym for children in Lyon. The bar's first build, with Write and Edit, stopped when the credit ran out; it was not reached with apply_patch.

## The numbers

First builds:

| Brief | Arm | Time | Cost | Writing calls | Refused | Characters streamed | Preview followed | Website |
|---|---|---|---|---|---|---|---|---|
| Pâtisserie | Write/Edit | 311 s | $0.42 | 16 Write, 14 Edit | 0 | 20.7 k | 65 % | 23.1 kB |
| Pâtisserie | apply_patch (short run) | 434 s | $0.40 | 20 | 2 | 30.4 k | 91 % | 24.1 kB |
| Pâtisserie | apply_patch | 504 s | $0.49 | 19 | 3 | 44.5 k | 89 % | 25.3 kB |
| Notary | Write/Edit | 147 s | $0.39 | 21 Write, 4 Edit | 0 | 19.2 k | 87 % | 19.4 kB |
| Notary | apply_patch | 161 s | $0.37 | 16 | 0 | 25.9 k | 88 % | 28.5 kB |
| Climbing | Write/Edit | 185 s | $0.38 | 20 Write, 9 Edit | 0 | 19.3 k | 70 % | 21.4 kB |

"Preview followed" is the share of a writing call's streaming time from the first rendering of its file to its end, averaged over the calls that streamed for more than half a second. It favors apply_patch (see What we learned).

Changes, Write/Edit arm (those of the apply_patch arm stopped, see above):

| Brief | Change | Time | Cost | Writing calls | Refused |
|---|---|---|---|---|---|
| Pâtisserie | 1 | 33 s | $0.11 | 6 Write, 2 Edit | 0 |
| Pâtisserie | 2 | 16 s | $0.05 | 1 Edit | 0 |
| Notary | 1 | 53 s | $0.14 | 7 Write, 2 Edit | 0 |
| Notary | 2 | 18 s | $0.05 | 1 Edit | 0 |
| Climbing | 1 | 58 s, stopped | $0.08 | 6 Write, 2 Edit | 0 |
| Climbing | 2 | 26 s | $0.04 | 1 Edit | 0 |

With apply_patch, the pâtisserie's second change also finished the first one: in 79 s and 2 patches, without a refusal.

## The pictures

The bench photographed each home page after the first build and after the two changes: its first screen and two screens further down on a computer, and its first screen on a phone. Set side by side, the websites of the two arms are as finished as each other: the same kind of hero, the same care in the sections further down, nothing broken on a phone. The pictures are not kept; `e2e/agent-patch-sheet.ts`, on the branch, sets them side by side again after a run.
