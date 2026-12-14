import { readFileSync } from 'node:fs';
import { itemIconDataPath, itemIconUrl } from './item-icon-url.mjs';

const icons = JSON.parse(readFileSync(new URL('../../public' + itemIconDataPath, import.meta.url), 'utf8'));

export function recordIconUrl(id) {
  return itemIconUrl(icons[id]);
}
