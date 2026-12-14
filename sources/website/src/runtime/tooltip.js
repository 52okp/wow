import { renderItemIcons } from './item-icons.js';
import {sourceClient,canFallback} from './data-source.js';

const siteHost = 'wow.52okp.com';
const selector = '[data-tooltip^="item:"],[data-tooltip^="spell:"]';
const tooltipId = 'site-tooltip';
const hoverDelay = 80;
const leaveDelay = 140;
const cache = new Map();
const qualityMap = {
  '0': 'poor', poor: 'poor', 粗糙: 'poor', 劣质: 'poor',
  '1': 'common', common: 'common', 普通: 'common',
  '2': 'uncommon', uncommon: 'uncommon', 优秀: 'uncommon',
  '3': 'rare', rare: 'rare', 精良: 'rare',
  '4': 'epic', epic: 'epic', 史诗: 'epic',
  '5': 'legendary', legendary: 'legendary', 传说: 'legendary',
  '7': 'heirloom', heirloom: 'heirloom', 传家宝: 'heirloom',
};

let panel;
let active;
let hovered;
let focused;
let showTimer;
let closeTimer;
let stopPositioning;

function triggerFrom(target) {
  return target instanceof Element ? target.closest(selector) : null;
}

function setDescription(trigger, include) {
  const ids = (trigger.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
  const descriptions = new Set(ids);
  if (include) descriptions.add(tooltipId);
  else descriptions.delete(tooltipId);
  if (descriptions.size) trigger.setAttribute('aria-describedby', [...descriptions].join(' '));
  else trigger.removeAttribute('aria-describedby');
}

function hide() {
  clearTimeout(showTimer);
  clearTimeout(closeTimer);
  stopPositioning?.();
  stopPositioning = undefined;
  if (active) setDescription(active.trigger, false);
  active = undefined;
  if (panel) panel.hidden = true;
}

function dismiss() {
  hovered = null;
  focused = null;
  hide();
}

function scheduleClose() {
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => activate(hovered ?? focused), leaveDelay);
}

function getPanel() {
  if (panel) return panel;
  panel = document.createElement('div');
  panel.id = tooltipId;
  panel.className = 'site-tooltip';
  panel.setAttribute('role', 'tooltip');
  panel.hidden = true;
  panel.addEventListener('pointerenter', () => clearTimeout(closeTimer));
  panel.addEventListener('pointerleave', scheduleClose);
  document.body.append(panel);
  return panel;
}

function load({ key, kind, id }) {
  if (!cache.has(key)) {
    const request = (async()=>{
      const config=await sourceClient.config();
      if(config.mode==='backend'&&document.body.dataset.source!=='fallback'){
        try {const {data}=await sourceClient.request('records/'+kind+'/'+id);return {ok:true,json:async()=>({name:data.name,id,detail:data.summary,facts:data.facts?.map(f=>f.label+' '+f.value)??[]})};}
        catch(error){if(!canFallback(error,config))throw error;}
      }
      return fetch('/data/tooltip/' + kind + '/' + id + '.json');
    })()
      .then(async response => {
        if (!response.ok) throw new Error('Tooltip data unavailable');
        const data = await response.json();
        if (typeof data?.name !== 'string' || !data.name.trim()) throw new Error('Invalid tooltip data');
        return data;
      })
      .catch(error => {
        cache.delete(key);
        throw error;
      });
    cache.set(key, request);
  }
  return cache.get(key);
}

function render(tooltip, data, request) {
  const title = document.createElement('p');
  title.className = 'site-tooltip__name';
  title.textContent = data.name;
  const quality = String(data.quality ?? '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(qualityMap, quality)) title.dataset.quality = qualityMap[quality];
  const isItem = request.kind === 'item';
  const spellIcon = data.iconFile ?? Number(request.trigger.dataset.spellIcon);
  if (isItem || spellIcon > 0) {
    const header = document.createElement('div');
    header.className = 'site-tooltip__header';
    if (isItem) header.dataset.itemIcon = request.id;
    else header.dataset.itemIconFile = spellIcon;
    const identity = document.createElement('div');
    const host = document.createElement('p');
    host.className = 'site-tooltip__host';
    host.textContent = siteHost;
    identity.append(title, host);
    header.append(identity);
    tooltip.replaceChildren(header);
    renderItemIcons(tooltip);
  } else {
    tooltip.replaceChildren(title);
  }

  const facts = Array.isArray(data.facts) ? data.facts.filter(fact => typeof fact === 'string' && fact.trim()) : [];
  if (facts.length) {
    const list = document.createElement('ul');
    list.className = 'site-tooltip__facts';
    for (const fact of facts) {
      const line = document.createElement('li');
      line.textContent = fact;
      list.append(line);
    }
    tooltip.append(list);
  }

  if (typeof data.detail === 'string' && data.detail.trim()) {
    const detail = document.createElement('p');
    detail.className = 'site-tooltip__detail';
    detail.textContent = data.detail;
    tooltip.append(detail);
  }

  if (isItem) {
    const footer = document.createElement('div');
    footer.className = 'site-tooltip__footer';
    const item = document.createElement('span');
    item.textContent = '物品 ' + request.id;
    const host = document.createElement('span');
    host.className = 'site-tooltip__host';
    host.textContent = siteHost;
    footer.append(item, host);
    tooltip.append(footer);
  }
}

async function show(request) {
  try {
    const [data, { autoUpdate, computePosition, flip, offset, shift }] = await Promise.all([
      load(request),
      import('@floating-ui/dom'),
    ]);
    if (active !== request) return;
    if (!request.trigger.isConnected) {
      hide();
      return;
    }

    const tooltip = getPanel();
    render(tooltip, data, request);
    tooltip.style.visibility = 'hidden';
    tooltip.hidden = false;
    let positionVersion = 0;
    const position = async () => {
      if (active !== request) return;
      if (!request.trigger.isConnected) {
        hide();
        return;
      }

      const version = ++positionVersion;
      try {
        const { x, y } = await computePosition(request.trigger, tooltip, {
          placement: 'right-start',
          strategy: 'fixed',
          middleware: [
            offset(8),
            flip({ padding: 8, fallbackPlacements: ['left-start', 'top-start', 'bottom-start'] }),
            shift({ padding: 8, crossAxis: true }),
          ],
        });
        if (active !== request || version !== positionVersion || !request.trigger.isConnected) return;
        tooltip.style.left = x + 'px';
        tooltip.style.top = y + 'px';
        tooltip.style.visibility = '';
        setDescription(request.trigger, true);
      } catch {
        if (active === request && version === positionVersion) hide();
      }
    };
    stopPositioning = autoUpdate(request.trigger, tooltip, position);
  } catch {
    if (active === request) hide();
  }
}

function activate(trigger) {
  clearTimeout(closeTimer);
  if (trigger && active?.trigger === trigger) return;
  hide();
  const match = /^(item|spell):([1-9]\d*)$/.exec(trigger?.dataset.tooltip ?? '');
  if (!match) return;
  const [key, kind, id] = match;
  const request = { trigger, key, kind, id };
  active = request;
  showTimer = setTimeout(() => void show(request), hoverDelay);
}

document.addEventListener('pointerover', event => {
  if (event.pointerType !== 'mouse') return;
  const trigger = triggerFrom(event.target);
  if (!trigger || trigger === triggerFrom(event.relatedTarget)) return;
  hovered = trigger;
  activate(trigger);
});

document.addEventListener('pointerout', event => {
  if (event.pointerType !== 'mouse') return;
  const trigger = triggerFrom(event.target);
  if (!trigger || hovered !== trigger || trigger === triggerFrom(event.relatedTarget)) return;
  hovered = null;
  if (!panel || panel.hidden || panel.style.visibility === 'hidden') activate(focused);
  else scheduleClose();
});

document.addEventListener('focusin', event => {
  const trigger = triggerFrom(event.target);
  if (!trigger || !(event.target instanceof Element) || !event.target.matches(CSS.supports('selector(:focus-visible)') ? ':focus-visible' : ':focus')) return;
  focused = trigger;
  activate(trigger);
});

document.addEventListener('focusout', event => {
  const trigger = triggerFrom(event.target);
  if (!trigger || focused !== trigger || trigger === triggerFrom(event.relatedTarget)) return;
  focused = null;
  activate(hovered);
});

document.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch') dismiss();
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && active) dismiss();
});

window.addEventListener('blur', dismiss);
