import type { DigestItem } from '../types';

const APP_PATTERNS: { name: string; regex: RegExp; defaultPriority: DigestItem['priority'] }[] = [
  { name: 'WhatsApp', regex: /\b(whatsapp|wa)\b/i, defaultPriority: 'dm' },
  { name: 'Messages', regex: /\b(imessage|messages|sms)\b/i, defaultPriority: 'dm' },
  { name: 'Instagram', regex: /\b(instagram|insta|ig)\b/i, defaultPriority: 'social' },
  { name: 'X', regex: /\b(twitter|x\.com|\bx\b)\b/i, defaultPriority: 'social' },
  { name: 'LinkedIn', regex: /\b(linkedin)\b/i, defaultPriority: 'social' },
  { name: 'TikTok', regex: /\b(tiktok)\b/i, defaultPriority: 'social' },
  { name: 'Slack', regex: /\b(slack)\b/i, defaultPriority: 'dm' },
  { name: 'Teams', regex: /\b(teams)\b/i, defaultPriority: 'dm' },
  { name: 'Mail', regex: /\b(gmail|mail|outlook|email)\b/i, defaultPriority: 'info' },
  { name: 'Calendar', regex: /\b(calendar|meeting|event)\b/i, defaultPriority: 'urgent' },
];

const URGENT_RE =
  /\b(urgent|asap|call me|missed call|deadline|invoice|payment|otp|verify|meeting in|starts in|today|now)\b|\?/i;

function detectApp(line: string, fallbackApp?: string): { app: string; cleaned: string; basePriority: DigestItem['priority'] } {
  for (const entry of APP_PATTERNS) {
    if (entry.regex.test(line)) {
      const cleaned = line
        .replace(new RegExp(`^\\[?${entry.regex.source}\\]?\\s*[:\\-|•·]?\\s*`, 'i'), '')
        .trim();
      return {
        app: entry.name,
        cleaned: cleaned || line.trim(),
        basePriority: entry.defaultPriority,
      };
    }
  }
  return {
    app: fallbackApp || 'iPhone',
    cleaned: line.trim(),
    basePriority: 'info',
  };
}

/**
 * Parses pasted iPhone Lock Screen OCR text or Apple Shortcut dumps into structured,
 * app-grouped notification digest entries.
 */
export function parseNotificationDump(rawText: string, defaultApp?: string): DigestItem[] {
  const lines = rawText
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2)
    // Ignore common iOS lock screen clock / status noise lines
    .filter((l) => !/^(now|\d{1,2}m ago|\d{1,2}h ago|notification center|earlier today|\d{1,2}:\d{2})$/i.test(l));

  const now = new Date().toISOString();
  const results: DigestItem[] = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const { app, cleaned, basePriority } = detectApp(raw, defaultApp);

    // Split "Sender: message" if present
    let sender = app;
    let text = cleaned;
    const colonIdx = cleaned.indexOf(':');
    if (colonIdx > 1 && colonIdx < 32) {
      sender = cleaned.slice(0, colonIdx).trim();
      text = cleaned.slice(colonIdx + 1).trim() || cleaned;
    }

    const priority: DigestItem['priority'] = URGENT_RE.test(text) ? 'urgent' : basePriority;

    results.push({
      id: `dig-${Date.now()}-${i}`,
      app,
      sender,
      text,
      priority,
      receivedAt: now,
      done: false,
    });
  }

  return results;
}

export interface DigestSummary {
  totalActive: number;
  urgentCount: number;
  byApp: { app: string; count: number }[];
  headline: string;
}

export function summarizeDigest(items: DigestItem[]): DigestSummary {
  const active = items.filter((i) => !i.done);
  const urgentCount = active.filter((i) => i.priority === 'urgent').length;
  const counts = new Map<string, number>();

  for (const item of active) {
    counts.set(item.app, (counts.get(item.app) ?? 0) + 1);
  }

  const byApp = Array.from(counts.entries())
    .map(([app, count]) => ({ app, count }))
    .sort((a, b) => b.count - a.count);

  if (active.length === 0) {
    return {
      totalActive: 0,
      urgentCount: 0,
      byApp: [],
      headline: 'All caught up — zero unread notification pings.',
    };
  }

  const topApps = byApp
    .slice(0, 3)
    .map((a) => `${a.app} (${a.count})`)
    .join(', ');
  const urgentSuffix =
    urgentCount > 0 ? ` · ${urgentCount} ${urgentCount === 1 ? 'needs reply' : 'need reply'}` : '';

  return {
    totalActive: active.length,
    urgentCount,
    byApp,
    headline: `${active.length} ${active.length === 1 ? 'ping' : 'pings'} across ${topApps}${urgentSuffix}`,
  };
}
