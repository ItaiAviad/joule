import { expect, it } from 'vitest';
import { formatCompactDateLabel, formatDay, otherYear } from '@/core/dates';

it.each([
  ['2027-01-02', 'Today', ''],
  ['2027-01-01', 'Yesterday', ''],
  ['2027-01-03', 'Tomorrow', ''],
  ['2027-03-09', 'Mar 9', ''],
  ['2026-12-28', 'Dec 28', '2026'],
  ['2025-01-02', 'Jan 2', '2025'],
])('%s is "%s" with the year "%s"', (date, day, year) => {
  expect(formatDay(date, '2027-01-02')).toBe(day);
  expect(otherYear(date, '2027-01-02')).toBe(year);
  expect(formatCompactDateLabel(date, '2027-01-02')).toBe(year ? `${day}, ${year}` : day);
});

it('yesterday needs no year on New Year', () => {
  expect(formatCompactDateLabel('2026-12-31', '2027-01-01')).toBe('Yesterday');
});

it('can name the weekday', () => {
  expect(formatDay('2026-12-29', '2027-01-02', 'short')).toBe('Tue, Dec 29');
});
