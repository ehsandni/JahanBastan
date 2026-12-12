import { isoToJalaliInput, jalaliInputToIso } from "./persian-date";

/** Preserve the selected Persian day, clamping only at a shorter month's end. */
export function installmentPaymentDate(firstDate: string, offset: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstDate) || !Number.isInteger(offset) || offset < 0) return "";
  if (!Number.isFinite(new Date(`${firstDate}T12:00:00Z`).getTime())) return "";
  const [year, month, day] = isoToJalaliInput(firstDate).split("/").map(Number);
  const monthIndex = month - 1 + offset;
  const targetYear = year + Math.floor(monthIndex / 12);
  const targetMonth = monthIndex % 12 + 1;
  for (let targetDay = day; targetDay >= 1; targetDay -= 1) {
    const iso = jalaliInputToIso(`${targetYear}/${targetMonth}/${targetDay}`);
    if (iso) return iso;
  }
  return "";
}
