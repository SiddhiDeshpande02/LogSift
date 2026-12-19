const numberFormat = new Intl.NumberFormat('en-US');
const compactFormat = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

/** 12345 → "12,345" */
export const formatNumber = (n) => numberFormat.format(n ?? 0);

/** 1234567 → "1.2M" */
export const formatCompact = (n) => compactFormat.format(n ?? 0);

/** 0.0123 → "1.2%" */
export const formatPercent = (ratio) => `${((ratio ?? 0) * 100).toFixed(1)}%`;

/** Local date and time, e.g. "19 Dec, 14:05:09". */
export function formatDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** Chart axis label, e.g. "14:05". */
export const formatTime = (value) =>
  new Date(value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/** "3 min ago", "2 h ago", "4 d ago". */
export function timeAgo(value, now = Date.now()) {
  if (!value) return 'never';
  const seconds = Math.max(0, Math.round((now - new Date(value).getTime()) / 1000));
  if (seconds < 60) return `${seconds} s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ago`;
  return `${Math.floor(seconds / 86_400)} d ago`;
}
