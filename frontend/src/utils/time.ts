import type { ParsedHour } from '../types';

const ISO_LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/;

function getTorontoTzAbbr(year: number, month: number, day: number, hour: number, minute: number): string {
  // Approximate UTC moment for America/Toronto local time (UTC-5 standard / UTC-4 DST)
  const approxUtc = new Date(Date.UTC(year, month - 1, day, hour + 5, minute));
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Toronto',
      timeZoneName: 'short',
    }).formatToParts(approxUtc);
    const tzName = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'EST';
    if (tzName === 'GMT-4') return 'EDT';
    if (tzName === 'GMT-5') return 'EST';
    return tzName;
  } catch {
    return 'EST';
  }
}

export function parseTorontoHour(isoLocal: string): ParsedHour {
  const match = ISO_LOCAL_RE.exec(isoLocal.trim());
  if (!match) {
    return {
      raw: isoLocal,
      tick24h: isoLocal,
      tick12h: isoLocal,
      time12h: isoLocal,
      period: 'PM',
      label12h: isoLocal,
      tzAbbr: 'EST',
    };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour24 = Number(match[4]);
  const minute = Number(match[5]);

  const hh = String(hour24).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const tick24h = `${hh}:${mm}`;

  const period: 'AM' | 'PM' = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  const time12h = `${hour12}:${mm}`;
  const tick12h = `${hour12}${period}`;
  const label12h = `${time12h} ${period}`;

  const tzAbbr = getTorontoTzAbbr(year, month, day, hour24, minute);

  return { raw: isoLocal, tick24h, tick12h, time12h, period, label12h, tzAbbr };
}
