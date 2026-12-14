export const normalize = value => String(value ?? '').normalize('NFKC').trim().toLocaleLowerCase('zh-CN');

export function parseSearch(input) {
  const tokens = String(input).replace(/\|c[0-9a-f]{8}/gi, '').replace(/\|r/g, '')
    .replace(/\|Hitem:(\d+)[^|]*\|h\[[^\]]*\]\|h/g, '$1')
    .split(/[;；\r\n\t]+/).map(normalize).filter(Boolean);
  if (tokens.length > 20 || tokens.some(term => term.length > 200)) return { terms: [], error: '最多搜索 20 个物品，每项最多 200 字。' };
  if (tokens.some(term => /^\d+:/.test(term))) return { terms: [], error: '当前数据源按基础物品 ID 报价，暂不支持随机属性变体。请使用基础 ID。' };
  const terms = [...new Set(tokens.map(term => {
    const link = term.match(/(?:\/items?\/|[?&]item=|\bitem:)(\d+)/);
    return link ? link[1] : term.replace(/^\[|\]$/g, '');
  }))];
  return { terms, error: '' };
}

export function matchesSearch(id, name, terms) {
  return !terms.length || terms.some(term => /^\d+$/.test(term) ? Number(term) === id : normalize(name).includes(term));
}

// Compare at the latest quote's observation time, not the visitor's clock.
export function change24h(points, latest) {
  if (!(latest?.minimum >= 0) || !Number.isFinite(latest.time)) return null;
  const valid = points.filter(p => p.min > 0 && p.time <= latest.time).sort((a, b) => a.time - b.time);
  const target = latest.time - 86400000;
  const reference = valid.filter(p => p.time <= target).slice(-1)[0] ?? valid[0];
  if (!reference || reference.time >= latest.time) return null;
  return { value: (latest.minimum - reference.min) / reference.min, reference: reference.min,
    time: reference.time, fallback: reference.time > target };
}

// Quote candles, never executed trades. Missing buckets remain missing.
export function makeCandles(points, period = '1h') {
  const size = ({ '1h': 3600000, '4h': 14400000, '1d': 86400000 })[period] ?? 3600000;
  const buckets = new Map();
  for (const point of [...points].sort((a, b) => a.time - b.time)) {
    if (!Number.isFinite(point.time) || !Number.isFinite(point.min) || point.min < 0) continue;
    const stamp = Math.floor(point.time / size) * size;
    let bar = buckets.get(stamp);
    if (!bar) { bar = { time: stamp, open: point.min, high: point.min, low: point.min, close: point.min, count: 0 }; buckets.set(stamp, bar); }
    bar.high = Math.max(bar.high, point.min); bar.low = Math.min(bar.low, point.min); bar.close = point.min;
    bar.quantity = Number.isFinite(point.quantity) ? point.quantity : null;
    bar.median = Number.isFinite(point.median) ? point.median : null;
    bar.count++;
  }
  const bars = [...buckets.values()];
  for (let i = 1; i < bars.length; i++) {
    bars[i].open = bars[i - 1].close;
    bars[i].high = Math.max(bars[i].high, bars[i].open);
    bars[i].low = Math.min(bars[i].low, bars[i].open);
  }
  return bars;
}

export function movingAverage(bars, length = 5) {
  return bars.map((bar, index) => index + 1 < length ? null : bars.slice(index + 1 - length, index + 1).reduce((sum, item) => sum + item.close, 0) / length);
}

export function calculateMacd(bars) {
  let fast, slow, signal = 0;
  return bars.map((bar, index) => {
    fast = fast === undefined ? bar.close : fast + 2 / 13 * (bar.close - fast);
    slow = slow === undefined ? bar.close : slow + 2 / 27 * (bar.close - slow);
    const dif = fast - slow;
    signal += 2 / 10 * (dif - signal);
    return index < 25 ? null : { dif, dea: signal, histogram: 2 * (dif - signal) };
  });
}

export function filterQuotes(quotes, catalog, filters, favorites = new Set()) {
  const query = parseSearch(filters.q);
  if (query.error) return [];
  const qualities = (filters.qualities || '').split(',').filter(Boolean);
  const numeric = key => filters[key] === '' || filters[key] == null ? null : Number(filters[key]);
  const min = numeric('min'), max = numeric('max'), price = numeric('maxPrice');
  const result = quotes.filter(quote => {
    const meta = catalog.get(quote.id);
    return (!filters.watch || favorites.has(quote.id))
      && (!filters.category || meta?.category === filters.category)
      && (!filters.subclass || meta?.subclass === filters.subclass)
      && (!filters.slot || meta?.slot === filters.slot)
      && (!qualities.length || qualities.includes(meta?.quality))
      && (min === null || Number.isFinite(meta?.level) && meta.level >= min)
      && (max === null || Number.isFinite(meta?.level) && meta.level <= max)
      && (price === null || Number.isFinite(quote.minimum) && quote.minimum <= Math.round(price * 10000))
      && matchesSearch(quote.id, meta?.name || '物品 ' + quote.id, query.terms);
  });
  const quantity = (a, b) => (b.quantity ?? -1) - (a.quantity ?? -1) || a.id - b.id;
  const compare = filters.sort === 'price-asc' ? (a, b) => (a.minimum ?? Infinity) - (b.minimum ?? Infinity)
    : filters.sort === 'price-desc' ? (a, b) => (b.minimum ?? -Infinity) - (a.minimum ?? -Infinity) : quantity;
  return result.sort((a, b) => compare(a, b) || quantity(a, b));
}
