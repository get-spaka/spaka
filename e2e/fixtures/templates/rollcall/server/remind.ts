// The day before, each one on the sheet is reminded, once.
import { send } from "@get-spaka/email";

export const schedule = "0 9 * * fri";

export async function task({ sql, env }) {
  const rows = await sql.all("SELECT id, name, email FROM signups WHERE reminded = 0 ORDER BY id");
  for (const row of rows) {
    await send({ to: String(row.email), subject: "Tomorrow", text: `See you tomorrow, ${row.name}.` }, env);
    await sql.run("UPDATE signups SET reminded = 1 WHERE id = ?", row.id);
  }
}
