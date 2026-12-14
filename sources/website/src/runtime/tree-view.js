import { addProblems, rankAt } from './model.js';

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

function setAttributeIfChanged(element, name, value) {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value);
}

const svgNamespace = 'http://www.w3.org/2000/svg';

export function element(tag, className, label) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (label !== undefined) node.textContent = label;
  return node;
}

export function icon(id, loading = 'eager') {
  const image = element('img', 'game-icon');
  image.alt = '';
  image.decoding = 'async';
  image.loading = loading;
  image.draggable = false;
  image.src = '/icons/' + id + '.webp';
  image.addEventListener('error', () => {
    image.src = 'https://zephras.com/talents/icons/' + id + '.jpg?v=3';
  }, { once: true });
  return image;
}

function svgElement(tag, attributes) {
  const node = document.createElementNS(svgNamespace, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

function makeMarker(id, color) {
  const marker = svgElement('marker', {
    id,
    viewBox: '0 0 7 7',
    refX: 6.5,
    refY: 3.5,
    markerWidth: 7,
    markerHeight: 7,
    markerUnits: 'userSpaceOnUse',
    orient: 'auto',
  });
  marker.append(svgElement('path', { d: 'M0 0 L7 3.5 L0 7 Z', fill: color }));
  return marker;
}

function connectionPath(from, to, cellWidth, cellHeight, radius) {
  const fromX = (from.column - 0.5) * cellWidth;
  const toX = (to.column - 0.5) * cellWidth;
  const fromY = (from.row - 0.5) * cellHeight;
  const toY = (to.row - 0.5) * cellHeight;

  if (fromY === toY) {
    const direction = Math.sign(toX - fromX);
    return 'M' + (fromX + direction * radius) + ' ' + fromY + ' H' + (toX - direction * (radius + 4));
  }

  const direction = Math.sign(toY - fromY);
  const start = fromY + direction * radius;
  const end = toY - direction * (radius + 4);
  if (fromX === toX) return 'M' + fromX + ' ' + start + ' V' + end;

  const bend = fromY + direction * cellHeight / 2;
  return 'M' + fromX + ' ' + start + ' V' + bend + ' H' + toX + ' V' + end;
}

export function createTrees(deck, character, dimensions) {
  const panels = [];
  const talents = new Map();
  const connections = [];
  const frame = document.createDocumentFragment();
  const grids = new Map();
  const observer = new ResizeObserver(entries => {
    for (const { target } of entries) {
      const { svg, paths } = grids.get(target);
      const width = target.clientWidth;
      const height = target.clientHeight;
      if (!width || !height) continue;
      const tile = target.querySelector('.talent');
      const radius = (tile?.offsetWidth ?? 44) / 2 + 1;
      svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      for (const { path, from, to } of paths) {
        path.setAttribute('d', connectionPath(from, to, width / dimensions.cols, height / dimensions.rows, radius));
      }
    }
  });

  for (const tree of character.trees) {
    const panel = element('section', 'tree-panel');
    panel.id = 'tree-panel-' + tree.index;
    panel.setAttribute('aria-labelledby', 'tree-title-' + tree.index);
    panels.push(panel);

    const heading = element('header', 'tree-header');
    const emblem = element('span', 'tree-icon');
    emblem.append(icon(tree.icon));
    const title = element('h2', '', tree.name);
    title.id = 'tree-title-' + tree.index;
    heading.append(emblem, title);

    const board = element('div', 'tree-board');
    board.style.setProperty('--rows', dimensions.rows);
    board.style.setProperty('--cols', dimensions.cols);
    const tiers = element('div', 'tier-labels');
    tiers.setAttribute('aria-hidden', 'true');
    for (let row = 1; row <= dimensions.rows; row++) {
      const match = character.talents.find(talent => talent.tree === tree.index && talent.row === row);
      tiers.append(element('span', '', match?.pointsInTreeRequired ?? ''));
    }

    const grid = element('div', 'tree-grid');
    const svg = svgElement('svg', { class: 'tree-paths', 'aria-hidden': 'true', preserveAspectRatio: 'none' });
    const inactiveMarker = 'arrow-muted-' + tree.index;
    const activeMarker = 'arrow-active-' + tree.index;
    const defs = svgElement('defs', {});
    defs.append(makeMarker(inactiveMarker, '#bfb092'), makeMarker(activeMarker, '#19729b'));
    svg.append(defs);
    const paths = [];
    for (const arrow of character.arrows) {
      const from = character.nodes.get(arrow.from);
      const to = character.nodes.get(arrow.to);
      if (from.tree !== tree.index) continue;
      const path = svgElement('path', {
        class: arrow.required ? 'connection' : 'connection is-visual',
        'marker-end': 'url(#' + inactiveMarker + ')',
      });
      const connection = { path, from, to, required: arrow.required, inactiveMarker, activeMarker };
      paths.push(connection);
      connections.push(connection);
      svg.append(path);
    }

    grid.append(svg);
    const treeTalents = character.talents
      .filter(talent => talent.tree === tree.index)
      .sort((a, b) => a.row - b.row || a.column - b.column);
    for (const talent of treeTalents) {
      const button = element('button', 'talent');
      button.type = 'button';
      button.dataset.id = talent.id;
      button.style.gridColumn = talent.column;
      button.style.gridRow = talent.row;
      button.setAttribute('aria-haspopup', 'dialog');

      const badge = element('span', 'talent-badge');
      badge.setAttribute('aria-hidden', 'true');
      button.append(icon(talent.icon), badge);
      talents.set(talent.id, { button, badge });
      grid.append(button);
    }

    grids.set(grid, { svg, paths });
    observer.observe(grid);
    board.append(tiers, grid);
    panel.append(heading, board);
    frame.append(panel);
  }

  deck.replaceChildren(frame);
  return { panels, talents, connections, disconnect: () => observer.disconnect() };
}

export function updateTrees(view, snapshot, character, plan, totals) {
  for (const [id, { button, badge }] of view.talents) {
    const talent = character.nodes.get(id);
    const rank = rankAt(plan, id);
    const problems = addProblems(snapshot, character, plan, talent, totals);
    let state = 'available';
    if (rank === talent.maxRank) state = 'maxed';
    else if (rank > 0) state = 'invested';
    else if (problems.length > 0) state = 'locked';

    if (button.dataset.state !== state) button.dataset.state = state;
    const count = rank + '/' + talent.maxRank;
    if (badge.textContent !== count) {
      if (badge.textContent && !reducedMotion.matches && badge.animate) {
        badge.animate([{ transform: 'scale(1.23)' }, { transform: 'scale(1)' }], { duration: 135 });
      }
      badge.textContent = count;
    }
    const stateLabel = problems.length ? '，' + problems.join('，') : '，可加点';
    setAttributeIfChanged(button, 'aria-label', talent.name + '，' + rank + '/' + talent.maxRank + ' 级' + stateLabel);
  }

  for (const { path, from, to, required, inactiveMarker, activeMarker } of view.connections) {
    const sourceRank = rankAt(plan, from.id);
    const ready = sourceRank >= (required ? from.maxRank : 1);
    path.classList.toggle('is-ready', ready);
    path.classList.toggle('is-used', ready && rankAt(plan, to.id) > 0);
    setAttributeIfChanged(path, 'marker-end', 'url(#' + (ready ? activeMarker : inactiveMarker) + ')');
  }
}