export function formatHkd(amount: number, showDecimals = true): string {
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-HK', {
    minimumFractionDigits: showDecimals ? (Number.isInteger(abs) ? 0 : 2) : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  });
  return amount < 0 ? `-HK$${formatted}` : `HK$${formatted}`;
}

export function formatTimeAgoOrDate(isoString: string): string {
  const d = new Date(isoString);
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const yestStr = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
  const targetStr = d.toISOString().slice(0, 10);
  const timeStr = d.toLocaleTimeString('zh-HK', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  if (targetStr === todayStr) return `今天 ${timeStr}`;
  if (targetStr === yestStr) return `昨天 ${timeStr}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${timeStr}`;
}

export function isSameLocalDay(isoString: string, refDate = new Date()): boolean {
  const d = new Date(isoString);
  return (
    d.getFullYear() === refDate.getFullYear() &&
    d.getMonth() === refDate.getMonth() &&
    d.getDate() === refDate.getDate()
  );
}

export function isSameLocalMonth(isoString: string, refDate = new Date()): boolean {
  const d = new Date(isoString);
  return (
    d.getFullYear() === refDate.getFullYear() &&
    d.getMonth() === refDate.getMonth()
  );
}
