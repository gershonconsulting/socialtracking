/**
 * Report calendar helpers (v0.13.0) — one line per network, Monday to Friday, named days.
 * Pure and browser-safe: used by the e-mail and PDF (onepage.ts) and the web one-pager.
 */
export interface CalendarOf { calendar: { year: number; month: number; dim: number } }
export interface CalendarRow { days: number[] }

const dow = (v: CalendarOf, day: number) => new Date(Date.UTC(v.calendar.year, v.calendar.month, day)).getUTCDay();
/** Days of the month shown in the calendar: Monday to Friday only. */
export const calendarDays = (v: CalendarOf): number[] =>
  Array.from({ length: v.calendar.dim }, (_, i) => i + 1).filter((d) => dow(v, d) !== 0 && dow(v, d) !== 6);
export const dayLetter = (v: CalendarOf, day: number) => "SMTWTFS"[dow(v, day)];
/** One line per network: LinkedIn always, X when it had a post that month. bit = flag in the row's days. */
export const calendarLines = (r: CalendarRow): Array<{ label: string; bit: number }> =>
  r.days.some((f) => (f & 2) !== 0) ? [{ label: "LinkedIn", bit: 1 }, { label: "X", bit: 2 }] : [{ label: "LinkedIn", bit: 1 }];
