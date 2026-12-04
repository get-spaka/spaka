// security.txt (RFC 9116, Q734): where to report a security issue, for
// spaka.app and for the websites of Spaka's hosting. Built with the site, which
// is built each day: its Expires date stays a year ahead.
import type { APIRoute } from "astro";

const YEAR = 365 * 24 * 3600 * 1000;

export const GET: APIRoute = () =>
  new Response(
    [
      "Contact: mailto:security@spaka.app",
      "Contact: https://spaka.app/abuse/",
      `Expires: ${new Date(Date.now() + YEAR).toISOString().slice(0, 10)}T00:00:00.000Z`,
      "Preferred-Languages: en, fr",
      "Canonical: https://spaka.app/.well-known/security.txt",
      "Policy: https://spaka.app/abuse/",
      "",
    ].join("\n"),
    { headers: { "content-type": "text/plain; charset=utf-8" } },
  );
