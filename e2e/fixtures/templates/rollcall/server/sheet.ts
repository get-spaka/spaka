// The places left on the sheet, and the day as the site's clock says it (Q690), for its page.
export async function load(_args: Record<string, never>, { sql }) {
  const row = await sql.get("SELECT places - taken AS left FROM sheet WHERE id = 1");
  return { left: Number(row?.left ?? 0), day: new Date().toISOString().slice(0, 10) };
}
