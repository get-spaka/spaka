// A stand-in for @get-spaka/email in the checks (get-spaka/plugins has the
// real one): send() gives the e-mail to Spaka's preview as the real one does,
// and sends nothing anywhere else.
// Spaka's env throws on a name with no value: an unset address reads as none.
const read = (env, name) => {
  try {
    return env[name] || undefined;
  } catch {
    return undefined;
  }
};

export async function send(mail, env = {}) {
  const outbox = globalThis[Symbol.for("spaka.outbox")];
  if (typeof outbox !== "function") return { sent: false, reason: "the stand-in sends nothing" };
  outbox({ from: read(env, "EMAIL_FROM"), to: mail.to, subject: mail.subject, text: mail.text, html: mail.html });
  console.log(`E-mail kept by Spaka's preview, not sent: "${mail.subject}".`);
  return { sent: false, kept: true };
}
