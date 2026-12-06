# Spaka's voice

How Spaka writes every text the public reads: the public site's pages, the blog, the help, the release notes, the app's own words. The things themselves are named in `GLOSSARY.md`, and the public reads them as the app writes them: a project is *your website or app* (Q622), the maker is *you*. This is how the words are put together (Q619).

The voice is **direct and warm**: someone who built the thing, explaining it across a desk to one person who wants to use it. The register is the one of Linear's or Raycast's changelogs and blogs: plain, concrete, a little dry, never selling.

## Writing it

- **Start with the point.** The news, the answer or the task comes in the first sentence of the page and of each section. The reader learns why it matters from the facts that follow.
- **The reader's side of things.** Write about what the reader sees, does, chooses and gets. How Spaka is built inside (its libraries, protocols, file formats, processes and tokens) and how the work was organized (decision numbers, records, trials, branches, CI, reviews) stay out, unless one sentence of it changes what the reader does or trusts. The records are where the facts come from, not what the text is about.
- **Concrete first.** The label on the button, the number and what it was measured on, the model, the template's name. A sentence that would still be true of any other product once its name is swapped gets rewritten around a fact only Spaka has.
- **Plain verbs.** Spaka *is*, *has*, *does*, *writes*, *keeps*. People do things: name who acts ("the agent rewrites the texts", "you click **Publish**", "we measured").
- **Spoken English.** Contractions as people say them (don't, it's, you'll), present tense, American spelling, sentence case for titles and headings.
- **Measured confidence.** Say what Spaka does and what it doesn't do yet, as plainly. "Yet" means it's coming: what isn't planned, and limits most software shares (an interface in one language), aren't listed as missing. A number carries its conditions (which model, which machine, the median of how many runs). When something is a guess or still open, say so in those words, once, where it applies.
- **Warmth is attention.** It comes from answering the question the reader is about to ask, warning about the step that trips people up, and the occasional dry aside, in place of exclamation marks and enthusiasm.
- **Rhythm follows meaning.** A short sentence for a point that stands alone, a longer one to hold a cause and its effect together. One idea per paragraph, rarely more than four sentences.
- **Lists for parallel things**: steps, options, limits. Prose for reasons, causes and trade-offs, where the *because* matters.
- **Join clauses** with a comma, a colon, a semicolon, parentheses or a period. Dashes (— and –) are not part of the voice; hyphens in words are.
- **Bold** marks the app's labels, tooltips and states (**New website or app**, **Publish**), exactly as the app writes them; a message the app shows, a sentence or more, goes in quotes. Nothing else is bold in running text.

## Who speaks

- On the blog and in the release notes, **we**: the Spaka team (Q620). The byline names the person who signs the post. A choice or an opinion that was one person's is theirs by name: "Matt wanted the first screen to say it in three lines".
- In the help, the reader is **you**, and the app is **Spaka** (or "the agent" for what the agent does).
- On the site's pages, the reader is **you** and the product speaks of itself as **Spaka**.

## The revision pass

Every draft gets a pass, sentence by sentence, for the habits that make generated text read as generated. Each tell below comes with what replaces it; the pass is done when none is left. (Drawn from [humanizer](https://github.com/blader/humanizer) and [stop-slop](https://github.com/hardikpandya/stop-slop), MIT, which carry many more examples.)

| Tell | What replaces it |
| --- | --- |
| A contrast with a claim nobody made: "it's not X, it's Y", "not just X but Y", "X rather than Y" | Y, stated. Keep a contrast only when the reader really holds X. |
| A run-up before the point: "Here's the thing", "Let's dive in", "In this post, we'll…", "It's worth noting that" | The point. |
| A closing line that repeats the paragraph: "That's the real win.", "And that changes everything." | Nothing: the paragraph ends on its last fact. |
| A saying that sounds deep: "at its core", "the real question is", "X is the Y of Z" | The specific claim underneath. |
| Things in threes because three sounds complete, or one triplet after another | As many items as there are; two often say it better. |
| Inflated words: seamless, powerful, robust, effortless, game-changing, pivotal, crucial, unlock, elevate, leverage, empower, delve, landscape, journey | What the thing does, with a number when there is one. |
| Sales words: stunning, beautiful, magic, breathtaking, best-in-class | What the reader sees or gets. |
| Long verbs for short ones: serves as, stands as, boasts, features, offers | is, has. |
| Something acting with no one behind it: "a decision emerged", "the data tells us" | The person or the part of Spaka that acts. |
| Unnamed authority: "experts say", "many users find" | The named source, or the claim cut. |
| Stacked hedges: "could potentially", "might arguably" | One qualifier, where it is true. |
| Arguing with no one: "To be clear", "This isn't about X", "Don't get me wrong" | Cut; state the claim if one is hiding there. |
| Rhetorical questions answered at once: "The result? Faster pages." | The statement. |
| Bold labels on every list item, emoji, arrows as decoration | A plain list, or a sentence. |
| A wrap-up: "In conclusion", "The future is bright", "We can't wait to see what you build" | The last useful fact, the next step, or an open question. |
| Chat leftovers: "I hope this helps", "Let me know", "Great question" | Nothing. |

Then read it aloud once, as Matt would say it to a maker at a meetup. A sentence that wouldn't come out of a person's mouth is rewritten, not patched.

## In French

The French text says the same things in the same order, written as a French writer would write it: sentence by sentence translation leaves English shapes behind.

- The reader is « vous »; « we » is « nous ». The words are those of `GLOSSARY.md`, "In French": « template », « créateur, créatrice », « IA ».
- The app's labels stay in English and in bold, as the app shows them (**New website or app**), and its messages in English between « », until the app is translated. A part the maker wrote stays in their words (**Continue: Carte**).
- « … » for quotes, with a space inside, and a space before « ? ! ». No space before « : » and « ; », as in English (Matt, 2026-12-06).
- The revision pass holds in French too, with its own tells: « En effet », « Il est important de noter que », « N'hésitez pas à », « Que vous soyez… ou… », « véritable », « incontournable », « révolutionnaire », « Plongeons dans… », « Et ce n'est pas tout ».
