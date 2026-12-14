const api = 'https://api.ahledger.com/v1/';
export const markets = {
  'pvp-horde': { id: 'forever.pvp.horde.cn', label: 'PvP · 部落' },
  'pvp-alliance': { id: 'forever.pvp.alliance.cn', label: 'PvP · 联盟' },
  'normal-horde': { id: 'forever.normal.horde.cn', label: '普通 · 部落' },
  'normal-alliance': { id: 'forever.normal.alliance.cn', label: '普通 · 联盟' },
};

export const number = new Intl.NumberFormat('zh-CN');
const gold = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('zh-CN', { signDisplay: 'exceptZero', maximumFractionDigits: 1, style: 'percent' });
export const time = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
});

export function formatPrice(copper, compact = false) {
  if (!Number.isFinite(copper) || copper < 0) return '—';
  if (compact && copper >= 1_000_000) return gold.format(copper / 10_000) + ' 金';
  const parts = [
    [Math.floor(copper / 10_000), '金'],
    [Math.floor(copper % 10_000 / 100), '银'],
    [Math.round(copper % 100), '铜'],
  ].filter(([value]) => value > 0);
  return parts.map(([value, unit]) => number.format(value) + unit).join(' ') || '0铜';
}

export const formatChange = value => Number.isFinite(value) ? percent.format(value) : '—';
export const changeFromMedian = (minimum, reference) =>
  Number.isFinite(minimum) && reference > 0 ? (minimum - reference) / reference : null;

function unsignedInteger(field) {
  if (!/^\d+$/.test(field ?? '')) return null;
  const value = Number(field);
  return Number.isSafeInteger(value) ? value : null;
}

export function parsePriceTable(text, marketId) {
  const [header, ...lines] = text.trimEnd().split(/\r?\n/);
  const [version, market, stamp, count] = header.split('|');
  const seconds = unsignedInteger(stamp);
  if (version !== 'AHL1' || market?.replaceAll('/', '.') !== marketId ||
      seconds === null || unsignedInteger(count) !== lines.length) {
    throw new Error('Invalid market table');
  }

  const quotes = new Map();
  for (const line of lines) {
    const [id, median, minimum, quantity, median7d, median30d, low30d, high30d] = line.split(':').map(unsignedInteger);
    if (!(id > 0) || quotes.has(id)) throw new Error('Invalid item in market table');
    quotes.set(id, {
      id, median, minimum, quantity, median7d, median30d, low30d, high30d,
      change: changeFromMedian(minimum, median7d),
    });
  }
  const observedAt = seconds * 1000;
  if (!Number.isFinite(new Date(observedAt).valueOf())) throw new Error('Invalid market timestamp');
  return { observedAt, quotes, text };
}

async function request(path, signal) {
  const timeout = new AbortController();
  const cancel = () => timeout.abort();
  if (signal?.aborted) cancel();
  else signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => {
    signal?.removeEventListener('abort', cancel);
    cancel();
  }, 12000);
  timeout.signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  const response = await fetch(api + path, {
    signal: timeout.signal,
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) {
    const error = new Error('AHledger request failed');
    error.status = response.status;
    throw error;
  }
  return response;
}

export async function fetchMarket(marketId, signal) {
  const response = await request('pricetable/' + marketId, signal);
  return parsePriceTable(await response.text(), marketId);
}

export async function fetchHistory(marketId, itemId, range, signal) {
  const response = await request('prices/' + marketId + '/' + itemId + '?range=' + range, signal);
  const data = await response.json();
  const points = (Array.isArray(data.series) ? data.series : [])
    .filter(point => point && (Number.isFinite(point.min) || Number.isFinite(point.median)))
    .map(point => ({ time: Date.parse(point.t), min: point.min, median: point.median, quantity: point.quantity }))
    .filter(point => Number.isFinite(point.time))
    .sort((a, b) => a.time - b.time);
  return { points, observedAt: Date.parse(data.latest?.observedAt), attribution: data.attribution?.url, name: data.item?.name,
    latest: data.latest ? { minimum: data.latest.minBuyout, median: data.latest.median, quantity: data.latest.quantity,
      time: Date.parse(data.latest.observedAt) } : null };
}

export function creditUrl(value) {
  try {
    const url = new URL(value);
    if (url.origin === 'https://ahledger.com') return url.href;
  } catch {
    // Some market data does not include an item-specific attribution link.
  }
  return 'https://ahledger.com/';
}
