import { itemIconDataPath, itemIconUrl } from '../data/item-icon-url.mjs';

let catalogRequest;
let catalog;

function loadCatalog() {
  catalogRequest ??= fetch(itemIconDataPath)
    .then(response => response.ok ? response.json() : null)
    .then(data => catalog = data)
    .catch(() => catalog = null);
  return catalogRequest;
}

function insertIcons(targets, icons) {
  for (const target of targets) {
    if (!target.isConnected || target.querySelector(':scope > .item-icon')) continue;
    const iconFile = target.hasAttribute('data-item-icon-file') ? Number(target.dataset.itemIconFile) : icons?.[target.dataset.itemIcon];
    const src = itemIconUrl(iconFile);
    if (!src) continue;
    const image = document.createElement('img');
    image.className = 'item-icon';
    image.alt = '';
    image.width = 28;
    image.height = 28;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.src = src;
    target.prepend(image);
  }
}

export function renderItemIcons(root) {
  insertIcons(root.querySelectorAll('[data-item-icon-file]'));
  const targets = root.querySelectorAll('[data-item-icon]');
  if (!targets.length) return;
  if (catalog !== undefined) insertIcons(targets, catalog);
  else void loadCatalog().then(icons => insertIcons(targets, icons));
}

document.addEventListener('error', event => {
  if (event.target instanceof HTMLImageElement && event.target.classList.contains('item-icon')) {
    event.target.hidden = true;
  }
}, true);

for (const image of document.querySelectorAll('img.item-icon')) {
  if (image.complete && !image.naturalWidth) image.hidden = true;
}
