/** Format a Date as local YYYY-MM-DD */
export function toDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parse local YYYY-MM-DD safely without UTC shift */
export function fromDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
}

/** Shift a YYYY-MM-DD date key by N days */
export function addDays(dateKey: string, delta: number): string {
  const d = fromDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

/** Days since 1970. A local `Date` costs far more, and the food ranking asks for every logged food. */
function dayNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1) / 86_400_000;
}

/** Number of calendar days between two YYYY-MM-DD keys (b - a) */
export const diffDays = (a: string, b: string): number => dayNumber(b) - dayNumber(a);

/** The year of a date, only when its label needs one: "2025" in 2026, but not for "Yesterday" on New Year */
export function otherYear(dateKey: string, todayKey: string = toDateKey()): string {
  const year = dateKey.slice(0, 4);
  return year === todayKey.slice(0, 4) || Math.abs(diffDays(dateKey, todayKey)) <= 1 ? '' : year;
}

/** "Today", "Yesterday", "Dec 30", with the weekday "Tue, Dec 30". Show `otherYear` beside it. */
export function formatDay(dateKey: string, todayKey: string = toDateKey(), weekday?: 'short'): string {
  if (dateKey === todayKey) return 'Today';
  if (dateKey === addDays(todayKey, -1)) return 'Yesterday';
  if (dateKey === addDays(todayKey, 1)) return 'Tomorrow';
  return fromDateKey(dateKey).toLocaleDateString('en-US', { weekday, month: 'short', day: 'numeric' });
}

/** "Today", "Dec 30", or "Dec 30, 2025" in another year */
export const formatCompactDateLabel = (dateKey: string, todayKey: string = toDateKey()): string =>
  [formatDay(dateKey, todayKey), otherYear(dateKey, todayKey)].filter(Boolean).join(', ');

/** Format hour 0..23 as "08:00" */
export function formatHour(hour: number): string {
  return `${String(Math.max(0, Math.min(23, Math.floor(hour)))).padStart(2, '0')}:00`;
}

/** Format exact hour & minute as "08:42" */
export function formatTime(hour: number, minute: number = 0): string {
  const h = String(Math.max(0, Math.min(23, Math.floor(hour)))).padStart(2, '0');
  const m = String(Math.max(0, Math.min(59, Math.floor(minute)))).padStart(2, '0');
  return `${h}:${m}`;
}

/** Current local hour & minute */
export function currentTimeSlot(): { hour: number; minute: number } {
  const now = new Date();
  return { hour: now.getHours(), minute: now.getMinutes() };
}

/** Compute whole years of age from a YYYY-MM-DD birth date */
export function computeAgeFromBirthDate(
  birthDate?: string,
  ref: Date = new Date()
): number | undefined {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return undefined;
  const [y, m, d] = birthDate.split('-').map(Number);
  if (!y || !m || !d) return undefined;
  let age = ref.getFullYear() - y;
  const monthDiff = ref.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && ref.getDate() < d)) {
    age -= 1;
  }
  if (age < 5 || age > 120) return undefined;
  return age;
}
