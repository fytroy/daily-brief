export function getDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLastNDays(count: number, anchor = new Date()): { key: string; shortLabel: string; isToday: boolean }[] {
  const days: { key: string; shortLabel: string; isToday: boolean }[] = [];
  const todayKey = getDateKey(anchor);
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(anchor);
    d.setDate(anchor.getDate() - i);
    const key = getDateKey(d);
    const shortLabel = d.toLocaleDateString(undefined, { weekday: 'narrow' });
    days.push({ key, shortLabel, isToday: key === todayKey });
  }
  return days;
}

export function computeStreak(completedDates: string[], today = new Date()): number {
  const set = new Set(completedDates);
  const cursor = new Date(today);
  const todayKey = getDateKey(cursor);

  // If not checked in yet today, allow active streak up to yesterday
  if (!set.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
  }

  let streak = 0;
  while (set.has(getDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function getGreeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function formatHeaderDate(date = new Date()): string {
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function formatUtcClock(date = new Date()): string {
  const h = String(date.getUTCHours()).padStart(2, '0');
  const m = String(date.getUTCMinutes()).padStart(2, '0');
  return `${h}:${m} UTC`;
}

export function formatUpdatedTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}
