import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { itemIconDataPath, itemIconUrl } from '../../data/item-icon-url.mjs';
import { recordsFor } from '../../data/records.mjs';

export function GET() {
  const { rows } = recordsFor('item');
  const iconIds = JSON.parse(readFileSync(resolve('public', '.' + itemIconDataPath), 'utf8'));
  const localIcons = new Set(readdirSync(resolve('public/icons')));
  const icons = {};
  const items = rows.map(({ id, name, category, quality, level, required, slot, detail }) => {
    const iconId = iconIds[id] ?? 0;
    const iconFile = iconId + '.webp';
    if (iconId && !icons[iconId]) {
      icons[iconId] = localIcons.has(iconFile) ? '/icons/' + iconFile : itemIconUrl(iconId);
    }
    const subclass = detail?.match(/子分类\s+([^·|；;]+)/)?.[1]?.trim() ?? '';
    return [id, name, category || '其它', quality || '', level ?? null, required ?? null, slot ?? '', iconId, subclass];
  });

  return new Response(JSON.stringify({ items, icons }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
