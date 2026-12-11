/**
 * When a Google AI plan's quota comes back (Q807), in the maker's time: its hour
 * on the same day ("4:46 PM"), its day and hour within a week ("Friday 4:46 PM"),
 * its date past that ("Dec 18, 4:46 PM"). None when Google did not say, or the
 * time is past.
 */
export function quotaTime(until: number | undefined, now = Date.now()): string | undefined {
  if (!until || until <= now) return undefined;
  const at = new Date(until);
  const hour = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  const today = new Date(now);
  if (at.toDateString() === today.toDateString()) return hour;
  if (until - now < 6 * 24 * 3600_000) return `${at.toLocaleDateString("en-US", { weekday: "long" })} ${hour}`;
  return `${at.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${hour}`;
}
