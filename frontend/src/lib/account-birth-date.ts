import { isoToJalaliInput, jalaliInputToIso } from "./persian-date";

export type BirthDateParts = { day: string; month: string; year: string };

export function birthDateParts(value: string | null, gregorian = false): BirthDateParts {
  if (!value) return { day: "", month: "", year: "" };
  const [year, month, day] = (gregorian ? value : isoToJalaliInput(value)).split(gregorian ? "-" : "/");
  return { year, month: String(Number(month)), day: String(Number(day)) };
}

export function birthDateIso(parts: BirthDateParts, maximum: string, minimum?: string, gregorian = false): string | null {
  if (!parts.year || !parts.month || !parts.day) return null;
  const candidate = `${parts.year}-${parts.month.padStart(2, "0")}-${parts.day.padStart(2, "0")}`;
  const parsed = gregorian ? new Date(`${candidate}T12:00:00Z`) : null;
  const value = gregorian
    ? parsed && !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === candidate ? candidate : null
    : jalaliInputToIso(`${parts.year}/${parts.month}/${parts.day}`);
  return value && value <= maximum && (!minimum || value >= minimum) ? value : null;
}

export function birthDateDays(parts: BirthDateParts, maximum: string, minimum?: string, gregorian = false): number[] {
  return Array.from({ length: 31 }, (_, index) => index + 1).filter((day) => {
    if (!parts.month) return true;
    if (!parts.year) return gregorian
      ? day <= new Date(Date.UTC(2000, Number(parts.month), 0)).getUTCDate()
      : day <= (Number(parts.month) <= 6 ? 31 : 30);
    return Boolean(birthDateIso({ ...parts, day: String(day) }, maximum, minimum, gregorian));
  });
}

export function changeBirthDatePart(parts: BirthDateParts, key: keyof BirthDateParts, value: string, maximum: string, minimum?: string, gregorian = false): BirthDateParts {
  const next = { ...parts, [key]: value };
  const today = birthDateParts(maximum, gregorian);
  if (next.year === today.year && Number(next.month) > Number(today.month)) next.month = "";
  if (minimum) {
    const first = birthDateParts(minimum, gregorian);
    if (next.year === first.year && next.month && Number(next.month) < Number(first.month)) next.month = "";
  }
  if (next.day && !birthDateDays(next, maximum, minimum, gregorian).includes(Number(next.day))) next.day = "";
  return next;
}
