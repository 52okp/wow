import { element } from './tree-view.js';

const gold = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 4 });
const number = new Intl.NumberFormat('zh-CN');
const observedTime = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short',
});
const chartDate = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric',
});
const price = copper => Number.isFinite(copper) ? gold.format(copper / 10000) : '—';

function drawHistory(canvas, points) {
  const width = canvas.clientWidth;
  if (!width || !points.length) return;
  const height = 204;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d');
  if (!context) return;
  context.scale(scale, scale);

  const style = getComputedStyle(canvas);
  const prices = points.flatMap(({ min, median }) => [min, median]).filter(Number.isFinite);
  const low = Math.min(...prices);
  const high = Math.max(low + 2, ...prices);
  const start = points[0].time;
  const end = points[points.length - 1].time;
  const left = 68;
  const right = width - 10;
  const top = 12;
  const bottom = height - 26;
  const x = time => end === start ? (left + right) / 2 : left + (time - start) / (end - start) * (right - left);
  const y = copper => top + (high - copper) / (high - low) * (bottom - top);

  context.font = '12px system-ui';
  context.textBaseline = 'middle';
  context.fillStyle = style.getPropertyValue('--muted');
  context.strokeStyle = style.getPropertyValue('--line');
  context.textAlign = 'right';
  for (const tick of [high, Math.round((high + low) / 2), low]) {
    context.beginPath();
    context.moveTo(left, y(tick));
    context.lineTo(right, y(tick));
    context.stroke();
    context.fillText(price(tick), left - 6, y(tick), left - 8);
  }
  context.textAlign = 'left';
  context.fillText(chartDate.format(start), left, bottom + 14);
  if (chartDate.format(end) !== chartDate.format(start)) {
    context.textAlign = 'right';
    context.fillText(chartDate.format(end), right, bottom + 14);
  }

  for (const field of ['min', 'median']) {
    const color = style.getPropertyValue('--market-' + field);
    context.strokeStyle = color;
    context.fillStyle = color;
    context.lineWidth = 1.5;
    context.beginPath();
    let connected = false;
    for (const point of points) {
      if (!Number.isFinite(point[field])) {
        connected = false;
        continue;
      }
      const px = x(point.time);
      const py = y(point[field]);
      if (connected) context.lineTo(px, py);
      else context.moveTo(px, py);
      context.fillRect(px - 1.5, py - 1.5, 3, 3);
      connected = true;
    }
    context.stroke();
  }
}

function attributionUrl(value) {
  try {
    const url = new URL(value);
    if (url.origin === 'https://ahledger.com') return url.href;
  } catch {
    // Use the provider home page when the API omits the item link.
  }
  return 'https://ahledger.com/';
}

export function setupMarket(form, result) {
  const history = form.parentElement.querySelector('[data-market-history]');
  const empty = history.querySelector('[data-market-empty]');
  const series = history.querySelector('[data-market-series]');
  const chart = history.querySelector('[data-market-chart]');
  const rows = history.querySelector('[data-market-rows]');
  const credit = history.querySelector('[data-market-credit]');
  const market = form.elements.namedItem('market');
  const item = form.elements.namedItem('item');
  let points = [];
  let pending;

  new ResizeObserver(() => drawHistory(chart, points)).observe(chart);

  form.addEventListener('submit', async event => {
    event.preventDefault();
    pending?.abort();
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), 12000);
    pending = request;
    const itemId = item.valueAsNumber;
    const marketLabel = market.selectedOptions[0].textContent;
    const endpoint = 'https://api.ahledger.com/v1/prices/' + encodeURIComponent(market.value) + '/' + itemId + '?range=7d';
    points = [];
    history.hidden = true;
    series.hidden = true;
    rows.replaceChildren();
    result.textContent = '正在查询拍卖报价和历史行情…';

    try {
      const response = await fetch(endpoint, {
        signal: request.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      if (response.status === 404) {
        if (pending === request) result.textContent = '该市场暂无此物品的上报报价。';
        return;
      }
      if (!response.ok) throw new Error('Market request failed');
      const data = await response.json();
      if (pending !== request) return;

      const latest = data.latest;
      points = (Array.isArray(data.series) ? data.series : [])
        .map(point => ({ time: Date.parse(point.t), min: point.min, median: point.median }))
        .filter(point => Number.isFinite(point.time) && [point.min, point.median].some(Number.isFinite))
        .sort((a, b) => a.time - b.time);
      const name = data.item?.name || '物品 ' + itemId;
      const observed = Date.parse(latest?.observedAt);
      result.textContent = [
        name,
        marketLabel,
        Number.isFinite(latest?.minBuyout) ? '最低 ' + price(latest.minBuyout) + ' 金' : '',
        Number.isFinite(latest?.median) ? '中位 ' + price(latest.median) + ' 金' : '',
        Number.isFinite(latest?.quantity) ? '在售 ' + number.format(latest.quantity) : '',
        Number.isFinite(observed) ? '观测 ' + observedTime.format(observed) + '（北京）' : '暂无最新上报报价',
      ].filter(Boolean).join(' · ');
      if (!latest && !points.length) return;

      rows.replaceChildren(...points.slice().reverse().map(point => {
        const row = element('tr');
        row.append(
          element('td', '', observedTime.format(point.time)),
          element('td', '', price(point.min)),
          element('td', '', price(point.median)),
        );
        return row;
      }));
      credit.href = attributionUrl(data.attribution?.url);
      empty.hidden = points.length > 0;
      series.hidden = !points.length;
      history.hidden = false;
      drawHistory(chart, points);
    } catch {
      if (pending === request) {
        result.textContent = '行情暂时无法读取，可以稍后重试。';
      }
    } finally { clearTimeout(timer); }
  });
}
