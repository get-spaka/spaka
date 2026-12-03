// A sign-up: a place taken in one statement that never goes past the sheet's
// places, so that two people sending at once never take the same last place;
// then the e-mail that says so, through @get-spaka/email.
import { send } from "@get-spaka/email";

export const answer = "joined";
// Twice in ten minutes per visitor (Q633).
export const limit = "2/10m";

const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

export async function action(fields: Record<string, string | string[]>, { sql, env }) {
  const name = one(fields.name);
  const email = one(fields.email);
  if (!name || !email.includes("@")) return { problems: ["Write your name and your e-mail address."] };
  const { changes } = await sql.run("UPDATE sheet SET taken = taken + 1 WHERE id = 1 AND taken < places");
  if (!changes) return { problems: ["The sheet is full."] };
  await sql.run("INSERT INTO signups (name, email) VALUES (?, ?)", name, email);
  await send({ to: email, subject: "You are on the list", text: `See you on Saturday, ${name}.` }, env);
  return { name };
}
