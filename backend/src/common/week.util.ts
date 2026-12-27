// Weekly reset helper pinned to Asia/Dhaka (UTC+6), Monday 00:00 -> next Monday 00:00.
// Zero external deps, zero cron jobs, zero destructive deletes — old weeks stay archived!

export const BD_OFFSET_MS = 6 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEK_MS = 7 * DAY_MS;

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export interface WeekWindow {
  key: string;       // ISO Monday date in Asia/Dhaka, e.g. "2026-12-21"
  label: string;     // Human label, e.g. "Dec 21 – Dec 27, 2026"
  start: Date;       // Inclusive UTC start
  end: Date;         // Exclusive UTC end
  isCurrent: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatWeekLabel(startShiftedMs: number, endInclusiveShiftedMs: number): string {
  const s = new Date(startShiftedMs);
  const e = new Date(endInclusiveShiftedMs);
  const sm = SHORT_MONTHS[s.getUTCMonth()];
  const sd = s.getUTCDate();
  const sy = s.getUTCFullYear();
  const em = SHORT_MONTHS[e.getUTCMonth()];
  const ed = e.getUTCDate();
  const ey = e.getUTCFullYear();

  if (sy === ey) {
    return `${sm} ${sd} – ${em} ${ed}, ${ey}`;
  }
  return `${sm} ${sd}, ${sy} – ${em} ${ed}, ${ey}`;
}

export function getWeekWindow(inputDate: Date = new Date(), now: Date = new Date()): WeekWindow {
  const shiftedMs = inputDate.getTime() + BD_OFFSET_MS;
  const shifted = new Date(shiftedMs);
  const daysSinceMonday = (shifted.getUTCDay() + 6) % 7;

  const mondayShiftedMs = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() - daysSinceMonday,
  );
  const mondayDate = new Date(mondayShiftedMs);
  const key = `${mondayDate.getUTCFullYear()}-${pad2(mondayDate.getUTCMonth() + 1)}-${pad2(mondayDate.getUTCDate())}`;

  const start = new Date(mondayShiftedMs - BD_OFFSET_MS);
  const end = new Date(start.getTime() + WEEK_MS);
  const label = formatWeekLabel(mondayShiftedMs, mondayShiftedMs + 6 * DAY_MS);

  const nowMs = now.getTime();
  const isCurrent = nowMs >= start.getTime() && nowMs < end.getTime();

  return { key, label, start, end, isCurrent };
}

export function getCurrentWeekWindow(): WeekWindow {
  const now = new Date();
  return getWeekWindow(now, now);
}

/**
 * Resolve optional admin `?week=` query param:
 * - undefined / "" / "all" -> null (no date filter, all time)
 * - "current" -> current Asia/Dhaka week window
 * - "YYYY-MM-DD" -> week window containing that date
 */
export function resolveWeekParam(raw?: string): WeekWindow | null {
  const val = raw?.trim().toLowerCase();
  if (!val || val === 'all') {
    return null;
  }
  if (val === 'current') {
    return getCurrentWeekWindow();
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    const [y, m, d] = val.split('-').map((n) => Number.parseInt(n, 10));
    const parsedUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0) - BD_OFFSET_MS);
    if (!Number.isNaN(parsedUtc.getTime())) {
      return getWeekWindow(parsedUtc, new Date());
    }
  }
  return null;
}

export function buildWeekDateWhere(week: WeekWindow | null) {
  if (!week) return {};
  return {
    createdAt: {
      gte: week.start,
      lt: week.end,
    },
  };
}
