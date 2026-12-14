import { itemIconUrl } from '../data/item-icon-url.mjs';
import { setDropdownValue } from './dropdowns.js';
import { element } from './tree-view.js';

const atlas = document.querySelector('[data-atlas]');
if (atlas) setupAtlas(atlas);

function setupAtlas(root) {
  const $ = name => root.querySelector('[data-atlas-' + name + ']');
  const { maps, points, factionIcons } = JSON.parse($('data').textContent);
  const byMap = new Map(maps.map(map => [map.id, map]));
  const byPoint = new Map(points.map(point => [point.id, point]));
  const mapSelect = $('map');
  const faction = $('faction');
  const input = $('query');
  const title = $('title');
  const image = $('image');
  const canvas = $('canvas');
  const pins = $('pins');
  const lines = $('lines');
  const list = $('list');
  const detail = $('detail');
  const count = $('count');
  const coordinate = $('coordinate');
  const coordinateLabel = $('coordinate-label');
  const sort = new Intl.Collator('zh-CN');
  points.sort((left, right) => sort.compare(left.name, right.name) || sort.compare(left.faction, right.faction));

  let selected;
  let map = byMap.get(Number(mapSelect.value));
  let visible = [];

  function createIcon(point) {
    const icon = element('img', 'atlas-flight-icon');
    icon.alt = '';
    icon.width = icon.height = 20;
    icon.src = itemIconUrl(factionIcons[point.faction] ?? factionIcons['共用或未标注']);
    icon.referrerPolicy = 'no-referrer';
    icon.addEventListener('error', () => { icon.hidden = true; }, { once: true });
    return icon;
  }

  function choose(point, focusDetail = false) {
    if (!point.maps[map.id]) {
      const target = maps.find(entry => entry.name === point.continent && point.maps[entry.id])
        ?? maps.find(entry => point.maps[entry.id]);
      if (!target) return;
      map = target;
      setDropdownValue(mapSelect, String(map.id));
    }
    if (faction.value && point.faction !== faction.value) setDropdownValue(faction, '');
    if (input.value && !matchesQuery(point)) input.value = '';
    selected = point;
    renderMap();
    updateUrl();
    if (focusDetail) detail.querySelector('h2')?.focus({ preventScroll: true });
  }

  function matchesQuery(point) {
    return (point.name + ' ' + point.continent).includes(input.value.trim());
  }

  function pointButton(point, className) {
    const button = element('button', className);
    button.type = 'button';
    button.dataset.faction = point.faction;
    button.setAttribute('aria-pressed', String(point === selected));
    button.addEventListener('click', () => choose(point, true));
    button.append(createIcon(point));
    return button;
  }

  function renderDetail() {
    const heading = element('h2', '', selected?.name ?? '飞行点');
    heading.tabIndex = -1;
    if (!selected) {
      detail.replaceChildren(heading, element('p', '', '点击地图标记或列表中的飞行点，查看坐标和直达地点。'));
      return;
    }

    const coords = selected.maps[map.id];
    const meta = element('p', '', selected.faction + ' · 地图坐标 ' + coords.map(n => n.toFixed(1)).join(', '));
    const routeList = element('ul', 'atlas-destinations');
    for (const id of selected.routes) {
      const destination = byPoint.get(id);
      if (!destination) continue;
      const link = element('button', 'atlas-destination', destination.name);
      link.type = 'button';
      link.addEventListener('click', () => choose(destination, true));
      const entry = element('li');
      entry.append(link);
      routeList.append(entry);
    }
    detail.replaceChildren(heading, meta);
    if (routeList.children.length) detail.append(element('h3', '', '可直达'), routeList);
    else detail.append(element('p', '', '本站暂未收录从这里出发的直达航线。'));
  }

  function renderLines() {
    lines.replaceChildren();
    if (!selected) return;
    const [x, y] = selected.maps[map.id];
    const scale = map.width / map.height;
    const visibleSet = new Set(visible.map(point => point.id));
    for (const id of selected.routes) {
      if (!visibleSet.has(id)) continue;
      const [endX, endY] = byPoint.get(id).maps[map.id];
      const dy = (endY - y) / scale;
      const line = element('span', 'atlas-route-line');
      line.style.left = x + '%';
      line.style.top = y + '%';
      line.style.width = Math.hypot(endX - x, dy) + '%';
      line.style.rotate = Math.atan2(dy, endX - x) + 'rad';
      lines.append(line);
    }
  }

  function renderMap() {
    const path = '/images/atlas/' + map.id + '.webp';
    if (image.getAttribute('src') !== path) {
      coordinate.hidden = true;
      coordinateLabel.textContent = '';
      image.src = path;
      image.alt = map.name + '地图';
      image.width = map.width;
      image.height = map.height;
    }
    title.textContent = map.name;
    canvas.style.aspectRatio = map.width + ' / ' + map.height;

    visible = points.filter(point => point.maps[map.id] && (!faction.value || point.faction === faction.value) && matchesQuery(point));
    if (!visible.includes(selected)) selected = undefined;
    const listItems = [];
    const markers = [];
    for (const point of visible) {
      const row = element('li');
      const button = pointButton(point, 'atlas-row');
      button.append(element('span', '', point.name), element('small', '', point.faction));
      row.append(button);
      listItems.push(row);

      const pin = pointButton(point, 'atlas-pin');
      pin.title = point.name + ' · ' + point.faction;
      pin.setAttribute('aria-label', pin.title);
      pin.tabIndex = -1;
      const [x, y] = point.maps[map.id];
      pin.style.left = x + '%';
      pin.style.top = y + '%';
      markers.push(pin);
    }
    count.textContent = visible.length ? '本图 ' + visible.length + ' 个飞行点' : '本图没有符合条件的飞行点。';
    pins.replaceChildren(...markers);
    list.replaceChildren(...listItems);
    renderLines();
    renderDetail();
  }

  function updateUrl() {
    const url = new URL(location.href);
    url.searchParams.delete('q');
    url.searchParams.set('map', map.id);
    if (selected) url.searchParams.set('point', selected.id);
    else url.searchParams.delete('point');
    if (faction.value) url.searchParams.set('faction', faction.value);
    else url.searchParams.delete('faction');
    history.replaceState(null, '', url);
  }

  const params = new URLSearchParams(location.search);
  map = byMap.get(Number(params.get('map'))) ?? map;
  setDropdownValue(mapSelect, String(map.id));
  if (factionIcons[params.get('faction')]) setDropdownValue(faction, params.get('faction'));
  input.value = params.get('q') ?? '';
  const start = byPoint.get(Number(params.get('point')));
  if (start) choose(start);
  else renderMap();

  mapSelect.addEventListener('change', () => {
    map = byMap.get(Number(mapSelect.value));
    input.value = '';
    renderMap();
    updateUrl();
  });
  faction.addEventListener('change', () => { renderMap(); updateUrl(); });
  input.addEventListener('input', renderMap);
  $('coordinates').addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const x = Number(data.get('x'));
    const y = Number(data.get('y'));
    coordinate.style.left = x + '%';
    coordinate.style.top = y + '%';
    coordinate.hidden = false;
    coordinateLabel.textContent = '已标记 ' + x + ', ' + y;
  });
}
