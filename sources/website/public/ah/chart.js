import { formatPrice, time } from './market.js';
import { makeCandles, movingAverage, calculateMacd } from './terminal.js';
const day = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric' });
const hour = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit' });

export function createChart(canvas, tooltip, readout) {
  const context = canvas.getContext('2d');
  let bars = [], samples = [], options = {}, active = -1, count = Infinity, end = Infinity, bounds, drag;
  const fmt = value => formatPrice(value, true);
  function reset() { count = Infinity; end = Infinity; active = -1; tooltip.hidden = true; draw(); }
  function draw() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    bounds = undefined;
    if (!context || width < 100 || height < 100 || !bars.length) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale); context.scale(scale, scale);
    const style = getComputedStyle(canvas), color = key => style.getPropertyValue(key).trim();
    const last = Math.min(bars.length, end), size = Math.min(last, count), start = Math.max(0, last - size);
    const visible = bars.slice(start, last);
    if (!visible.length) return;
    const left = width < 430 ? 61 : 82, right = width - 15, top = 20, bottom = height - (options.macd ? 190 : 115), quantityTop = bottom + 30, quantityBottom = height - (options.macd ? 105 : 30);
    const values = visible.flatMap(bar => options.mode === 'line' ? [bar.close, bar.median] : [bar.low, bar.high]).filter(Number.isFinite);
    const averages = movingAverage(bars), indicators = options.macd ? calculateMacd(bars) : [];
    if (options.ma) values.push(...averages.slice(start, last).filter(Number.isFinite));
    const rawLow = Math.min(...values), rawHigh = Math.max(...values), padding = Math.max(2, (rawHigh - rawLow) * .08);
    const low = Math.max(0, rawLow - padding), high = rawHigh + padding;
    const interval = ({'1h':3600000,'4h':14400000,'1d':86400000})[options.period] || 3600000;
    const firstTime = visible[0].time - interval * .5, lastTime = visible[visible.length - 1].time + interval * .5;
    const x = stamp => left + (stamp - firstTime) / (lastTime - firstTime) * (right - left);
    const y = value => top + (high - value) / (high - low) * (bottom - top);
    bounds = { left, right, start, last, visible, x, y };
    context.font = '12px system-ui, sans-serif'; context.textBaseline = 'middle'; context.lineWidth = 1;
    context.strokeStyle = color('--line'); context.fillStyle = color('--muted'); context.textAlign = 'right';
    for (let step = 0; step <= 4; step++) {
      const value = high - (high - low) * step / 4, py = y(value);
      context.beginPath(); context.moveTo(left, py); context.lineTo(right, py); context.stroke(); context.fillText(fmt(Math.round(value)), left - 7, py, left - 10);
    }
    const ticks = width < 430 ? 3 : 5;
    const date = lastTime - firstTime <= 86400000 ? hour : day;
    for (let i = 0; i < ticks; i++) {
      const stamp = visible[0].time + (visible[visible.length - 1].time - visible[0].time) * i / (ticks - 1);
      context.setLineDash([2,4]); context.beginPath(); context.moveTo(x(stamp), top); context.lineTo(x(stamp), quantityBottom); context.stroke(); context.setLineDash([]);
      context.textAlign = i === 0 ? 'left' : i === ticks - 1 ? 'right' : 'center'; context.fillText(date.format(stamp), x(stamp), height - 13);
      if (visible.length === 1) break;
    }
    const candleWidth = Math.max(1, Math.min(14, (right - left) * interval / (lastTime - firstTime) * .65));
    const maxQuantity = Math.max(1, ...visible.map(bar => Number.isFinite(bar.quantity) ? bar.quantity : 0));
    for (const bar of visible) {
      const px = x(bar.time), up = bar.close >= bar.open;
      context.fillStyle = context.strokeStyle = color(up ? '--price-up' : '--price-down');
      if (options.mode === 'candles') {
        context.beginPath(); context.moveTo(px, y(bar.high)); context.lineTo(px, y(bar.low)); context.stroke();
        context.fillRect(px - candleWidth / 2, Math.min(y(bar.open), y(bar.close)), candleWidth, Math.max(1.5, Math.abs(y(bar.open) - y(bar.close))));
      }
      if (Number.isFinite(bar.quantity)) {
        context.globalAlpha = .38; const h = bar.quantity / maxQuantity * (quantityBottom - quantityTop);
        context.fillRect(px - candleWidth / 2, quantityBottom - h, candleWidth, h); context.globalAlpha = 1;
      }
    }
    function line(values, stroke, lineWidth = 1.5) {
      context.strokeStyle = stroke; context.lineWidth = lineWidth; context.beginPath(); let previous;
      for (let i = start; i < last; i++) {
        const value = values[i], bar = bars[i];
        if (!Number.isFinite(value)) { previous = undefined; continue; }
        if (previous && bar.time - previous.time <= interval * 1.5) context.lineTo(x(bar.time), y(value));
        else { context.moveTo(x(bar.time), y(value)); context.fillStyle = stroke; context.fillRect(x(bar.time)-1, y(value)-1, 2, 2); }
        previous = bar;
      }
      context.stroke(); context.lineWidth = 1;
    }
    if (options.mode === 'line') { line(bars.map(b=>b.close), color('--chart-min'), 2); line(bars.map(b=>b.median), color('--chart-median')); }
    if (options.ma) line(averages, '#b99bdd');
    context.fillStyle = color('--muted'); context.textAlign = 'left'; context.fillText('挂单快照数量', left, quantityTop - 13);
    if (options.macd) {
      const paneTop = quantityBottom + 27, paneBottom = height - 30, center = (paneTop + paneBottom) / 2;
      const points = indicators.slice(start, last).filter(Boolean);
      context.fillText(points.length ? 'MACD (12, 26, 9) · DIF / DEA' : 'MACD · 至少需要 26 个采样周期', left, paneTop - 12);
      const limit = Math.max(.001, ...points.flatMap(point => [Math.abs(point.dif), Math.abs(point.dea), Math.abs(point.histogram)]));
      const py = value => center - value / limit * (paneBottom - paneTop) / 2;
      context.strokeStyle = color('--line'); context.beginPath(); context.moveTo(left, center); context.lineTo(right, center); context.stroke();
      for (let i = start; i < last; i++) {
        const value = indicators[i]; if (!value) continue;
        context.fillStyle = value.histogram >= 0 ? '#dc9079' : '#a8c97b';
        context.fillRect(x(bars[i].time) - candleWidth / 2, Math.min(center, py(value.histogram)), candleWidth, Math.max(1, Math.abs(py(value.histogram) - center)));
      }
      for (const [field, stroke] of [['dif', '#e4be70'], ['dea', '#b99bdd']]) {
        context.strokeStyle = stroke; context.beginPath(); let connected = false;
        for (let i = start; i < last; i++) {
          if (!indicators[i]) { connected = false; continue; }
          if (connected && bars[i].time - bars[i - 1].time <= interval * 1.5) context.lineTo(x(bars[i].time), py(indicators[i][field]));
          else context.moveTo(x(bars[i].time), py(indicators[i][field]));
          connected = true;
        }
        context.stroke();
      }
    }
    const selected = active >= start && active < last ? bars[active] : bars[bars.length - 1];
    if (selected) {
      const description = [time.format(selected.time), '开 ' + fmt(selected.open), '高 ' + fmt(selected.high), '低 ' + fmt(selected.low), '收 ' + fmt(selected.close), '挂单 ' + (selected.quantity?.toLocaleString('zh-CN') ?? '—')].join(' · ');
      readout.textContent = description;
      if (active >= start && active < last) {
        context.strokeStyle = color('--muted'); context.setLineDash([3,3]); context.beginPath(); context.moveTo(x(selected.time), top); context.lineTo(x(selected.time), quantityBottom); context.stroke(); context.setLineDash([]);
        tooltip.textContent = description.replaceAll(' · ', '\n'); tooltip.hidden = false;
        tooltip.style.left = x(selected.time) > width * .55 ? '.45rem' : 'auto'; tooltip.style.right = x(selected.time) > width * .55 ? 'auto' : '.45rem';
      }
    }
  }
  new ResizeObserver(draw).observe(canvas);
  function move(event) {
    if (!bounds) return;
    const px = event.clientX - canvas.getBoundingClientRect().left;
    if (drag) {
      const size = Math.min(count, bars.length);
      const offset = Math.round((event.clientX - drag.x) / (bounds.right - bounds.left) * size);
      end = Math.max(size, Math.min(bars.length, drag.end - offset)); active = -1; tooltip.hidden = true; draw(); return;
    }
    if (px < bounds.left || px > bounds.right) { active = -1; tooltip.hidden = true; draw(); return; }
    active = bounds.visible.reduce((best, bar, index) => Math.abs(bounds.x(bar.time)-px) < Math.abs(bounds.x(bounds.visible[best].time)-px) ? index : best, 0) + bounds.start;
    draw();
  }
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerleave', () => { if (!drag) { active = -1; tooltip.hidden = true; draw(); } });
  canvas.addEventListener('pointerdown', event => { if (!bounds || event.button !== 0) return; drag = {x:event.clientX, end:Math.min(end,bars.length)}; canvas.setPointerCapture(event.pointerId); });
  const release = () => { drag = undefined; };
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', event => {
    if (!bounds || bars.length <= 1) return;
    event.preventDefault(); const visible = Math.min(count,bars.length);
    count = Math.max(Math.min(6,bars.length), Math.min(bars.length, Math.round(visible*(event.deltaY>0?1.25:.8))));
    end = Math.max(count,Math.min(end,bars.length)); active = -1; tooltip.hidden = true; draw();
  }, {passive:false});
  canvas.addEventListener('keydown', event => {
    if (!bars.length || !['ArrowLeft','ArrowRight','Home','End','Escape'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Escape') return reset();
    const previous = active < 0 ? bars.length-1 : active;
    active = event.key === 'Home' ? 0 : event.key === 'End' ? bars.length-1 : Math.max(0,Math.min(bars.length-1,previous+(event.key==='ArrowLeft'?-1:1)));
    const size = Math.min(count,bars.length), last = Math.min(end,bars.length);
    if (active >= last) end = active+1; else if (active < last-size) end = active+size;
    draw();
  });
  function plot(next, settings) {
    const resetView = settings.key !== options.key;
    samples = next; options = settings;
    bars = makeCandles(samples, options.period);
    tooltip.hidden = true; active = -1;
    if (resetView) reset(); else draw();
  }
  plot.reset = reset;
  return plot;
}
