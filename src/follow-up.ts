export function nextMidnight(now: Date) {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
}
// Compare calendar days without converting a user's local date to UTC.
export function localDay(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
}
export function validDate(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day.startsWith("0000")) return false;
  const date = new Date(day + "T00:00:00Z");
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day
  );
}
export function followUpState(day: string | undefined, today: string) {
  if (!day) return "none";
  if (day === today) return "today";
  return day < today ? "overdue" : "upcoming";
}
