// A stand-in for @get-spaka/email's setup in the checks: the domain of
// EMAIL_FROM "set up" once its action runs, its records set by Spaka on its
// own hosting, shown to copy elsewhere.
const records = (domain) => [
  { type: "TXT", name: `resend._domainkey.${domain}`, content: "p=MIGfMA0" },
  { type: "MX", name: `send.${domain}`, content: "feedback-smtp.us-east-1.amazonses.com", priority: 10 },
  { type: "TXT", name: `_dmarc.${domain}`, content: "v=DMARC1; p=none;" },
];

export async function state(ctx) {
  const from = ctx.settings.EMAIL_FROM;
  const domain = from?.split("@")[1];
  if (!domain)
    return { rows: [{ label: "Sent from", detail: "Set the address, or publish the website", state: "missing" }] };
  if (!ctx.secrets.RESEND_API_KEY)
    return {
      rows: [{ label: `Sent from ${from}`, detail: "Give a Resend API key in Secrets above", state: "missing" }],
    };
  if (ctx.store.get("domain") !== domain)
    return {
      rows: [
        {
          label: `The domain ${domain} in Resend`,
          detail: ctx.dns ? `Spaka sets its records under ${domain}` : "Spaka shows the records to add",
          state: "missing",
          action: { id: "create", label: "Set it up" },
        },
      ],
      records: records(domain),
      recordsToCopy: !ctx.dns,
    };
  const set = ctx.dns ? await ctx.dns.get() : [];
  return {
    rows: [
      { label: `Sent from ${from}`, detail: "Through Resend", state: "ready" },
      {
        label: `The domain ${domain} in Resend`,
        detail: ctx.dns ? `${set.length} records set by Spaka under ${domain}` : "Verified",
        state: "ready",
      },
    ],
    records: records(domain),
  };
}

export async function act(action, ctx) {
  const domain = ctx.settings.EMAIL_FROM?.split("@")[1];
  if (action !== "create" || !domain) return;
  if (ctx.dns) await ctx.dns.set(records(domain));
  await ctx.store.set("domain", domain);
}
