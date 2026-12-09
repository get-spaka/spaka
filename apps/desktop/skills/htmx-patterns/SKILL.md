---
name: htmx-patterns
description: htmx 4's syntax, which is not htmx 2's, and worked patterns for Spaka projects — content loaded on demand from fragments, tabs, "show more", a filtered list, a section refreshed on its own. Use before writing any hx- attribute, and when a page needs something to change without loading a new page.
---

# htmx 4 in a Spaka project

## The syntax: htmx 4, not htmx 2

The page already loads htmx 4. Never add a script tag for it and never write hx-ext.

Requests: hx-get, hx-post, hx-put, hx-patch, hx-delete. Default trigger: "change" on input, select and textarea, "submit" on form, "click" on anything else. The server always answers with HTML.

hx-target: a CSS selector, or: this, closest <sel>, find <sel>, next <sel>, previous <sel>.
hx-swap: innerHTML (default), outerHTML, innerMorph, outerMorph, textContent, beforebegin, afterbegin, beforeend, afterend, delete, none. Modifiers after the style: swap:100ms settle:100ms scroll:top show:top transition:true.
hx-trigger: an event name, with modifiers once, changed, delay:500ms, throttle:1s, from:<sel>, target:<sel>; a filter such as click[ctrlKey]; the special events load, revealed, intersect; polling with "every 2s". Several triggers are separated by commas.
Also valid: hx-select, hx-include, hx-vals='{"key":"value"}', hx-headers, hx-indicator, hx-confirm, hx-sync, hx-boost, hx-push-url, hx-replace-url, hx-encoding, hx-validate, hx-preserve, hx-swap-oob, hx-config, hx-status:422="target:#errors".

What changed since htmx 2. Do not write the htmx 2 form:
- hx-disabled-elt is now hx-disable: hx-disable="find button" disables those elements during the request.
- The old hx-disable (stop htmx processing) is now hx-ignore.
- These attributes no longer exist: hx-ext, hx-vars, hx-params, hx-prompt, hx-request, hx-disinherit, hx-inherit, hx-history. Use hx-vals with a js: prefix instead of hx-vars, and hx-config instead of hx-request.
- Inheritance is explicit. An attribute on a parent reaches its children only with the :inherited modifier: hx-target:inherited="#list", hx-swap:inherited, hx-include:inherited, hx-boost:inherited, hx-indicator:inherited, hx-confirm:inherited. Without it the attribute applies to that element alone. Prefer putting each attribute on the element that makes the request.
- Event names use colons, never camelCase or dashes: htmx:before:request, htmx:after:request, htmx:before:swap, htmx:after:swap, htmx:after:settle, htmx:config:request, htmx:response:error, htmx:error. Inline handlers: hx-on:htmx:after:request="..." or the shorthand hx-on::after:request="...". Never htmx:afterRequest, never hx-on::after-request.
- Inside an inline handler the request context is "ctx": ctx.response.status, ctx.sourceElement, ctx.target. There is no event.detail.successful and no event.detail.xhr.
- Every response is swapped, 4xx and 5xx included (only 204 and 304 are not).
- hx-get and hx-delete do not send the fields of the enclosing form: add hx-include="closest form" when they are needed.
- To update several regions from one response, put <hx-partial hx-target="#a" hx-swap="beforeend">...</hx-partial> elements in it.

## Where htmx asks

In a Spaka project htmx asks for a fragment, `fragments/<name>.liquid`, served at `/fragments/<name>` with its query parameters in `params`, or posts a form to a collected datasource at `/_data/<name>` (the datasources skill shows the form, its answer and its errors), or to a server module's action at `/_server/<name>` when it must do more (the server-modules skill). Prefer plain links and plain HTML; reach for htmx when something must change in place.

Put each hx- attribute on the element that makes the request: inheritance needs the `:inherited` modifier in htmx 4.

## Load a section after the page

```html
<section id="reviews" hx-get="/fragments/reviews" hx-trigger="load" hx-swap="innerHTML">
  <p class="text-base-content/60">Loading reviews…</p>
</section>
```

`hx-trigger="revealed"` waits until the section scrolls into view.

## Tabs

```html
<div role="tablist" class="tabs tabs-border">
  <button role="tab" class="tab tab-active" hx-get="/fragments/menu-tab?tab=bread" hx-target="#tab-panel">Bread</button>
  <button role="tab" class="tab" hx-get="/fragments/menu-tab?tab=pastry" hx-target="#tab-panel">Pastries</button>
</div>
<div id="tab-panel" hx-get="/fragments/menu-tab?tab=bread" hx-trigger="load"></div>
```

In `fragments/menu-tab.liquid`, branch on `params.tab`:

```liquid
{% if params.tab == "pastry" %}<ul>…</ul>{% else %}<ul>…</ul>{% endif %}
```

Moving the active class between tabs: `hx-on::after:request="this.parentElement.querySelectorAll('.tab').forEach(t => t.classList.toggle('tab-active', t === this))"`.

## Show more

```html
<ul id="items">…the first items…</ul>
<button class="btn" hx-get="/fragments/more-items?page=2" hx-target="#items" hx-swap="beforeend" hx-on::after:request="this.remove()">
  Show more
</button>
```

The fragment returns the next `<li>` elements and, when there are more, a new button pointing at the next page, placed with `<hx-partial hx-target="#more" hx-swap="innerHTML">`.

## A filtered list

```html
<input type="search" name="q" class="input" placeholder="Search the menu"
  hx-get="/fragments/menu-search" hx-trigger="input changed delay:300ms" hx-target="#results">
<div id="results" hx-get="/fragments/menu-search" hx-trigger="load"></div>
```

The fragment reads `params.q`. A static export serves each fragment once, without parameters: a filtered list or tabs driven by parameters work in the preview and with server exports, not on a static host. When the maker plans to publish statically, prefer plain HTML (all tabs in the page, shown and hidden with daisyUI's radio tabs or a details element).

## A form

What a visitor sends goes to a collected datasource: the form posts to `/_data/<name>` and is replaced by the definition's answer fragment; a mistake comes back with status 422, which `hx-status:422="target:#… swap:innerHTML"` puts inside the form. The datasources skill has the whole pattern.

## Refresh a section on its own

```html
<div hx-get="/fragments/opening-status" hx-trigger="load, every 60s"></div>
```

## Avoid

- Writing a fragment for what plain HTML does: a link, an anchor, a details element, daisyUI's collapse or modal.
- hx-boost on a whole page: navigation between pages is plain links.
- JavaScript files: inline handlers with hx-on are enough here.
