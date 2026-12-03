// The places left on the sheet, for its page.
export async function load(_args: Record<string, never>, { sql }) {
  const row = await sql.get("SELECT places - taken AS left FROM sheet WHERE id = 1");
  return { left: Number(row?.left ?? 0) };
}
