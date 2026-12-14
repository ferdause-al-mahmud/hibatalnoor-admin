// Date ranges in Dhaka time (UTC+6, no daylight saving) for the finance pages.

const OFFSET = "+06:00";

/** "2026-12-04" for the given moment in Dhaka. */
export function dhakaDate(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** "2026-12" for the given moment in Dhaka. */
export function dhakaMonth(date = new Date()) {
  return dhakaDate(date).slice(0, 7);
}

/** Start and end (exclusive) of a "yyyy-mm" month in Dhaka; the current month when invalid. */
export function monthRange(month: string | undefined) {
  const value = month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : dhakaMonth();
  const [year, monthNumber] = value.split("-").map(Number);
  const next = monthNumber === 12 ? `${year + 1}-01` : `${year}-${String(monthNumber + 1).padStart(2, "0")}`;
  return {
    month: value,
    from: new Date(`${value}-01T00:00:00${OFFSET}`),
    to: new Date(`${next}-01T00:00:00${OFFSET}`),
    label: new Date(`${value}-15T00:00:00${OFFSET}`).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "Asia/Dhaka" }),
  };
}

/** The month before/after a "yyyy-mm" month. */
export function shiftMonth(month: string, by: number) {
  const [year, monthNumber] = month.split("-").map(Number);
  const index = year * 12 + (monthNumber - 1) + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Start and end (exclusive) of a custom "yyyy-mm-dd" range in Dhaka; defaults to this month. */
export function dateRange(
  fromParam: string | undefined,
  toParam: string | undefined,
): { from: Date; to: Date; fromValue: string; toValue: string } {
  const valid = (value: string | undefined) => value && /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (!valid(fromParam) || !valid(toParam)) {
    const { from, to } = monthRange(undefined);
    return { from, to, fromValue: dhakaDate(from), toValue: dhakaDate(new Date(to.getTime() - 1)) };
  }
  const from = new Date(`${fromParam}T00:00:00${OFFSET}`);
  const to = new Date(new Date(`${toParam}T00:00:00${OFFSET}`).getTime() + 24 * 60 * 60 * 1000);
  return to > from ? { from, to, fromValue: fromParam!, toValue: toParam! } : dateRange(undefined, undefined);
}
