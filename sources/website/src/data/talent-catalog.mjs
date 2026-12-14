import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Read from the same build output as the lazy-loading class catalog.
export function completeCatalog() {
  const read = path => JSON.parse(readFileSync(resolve('public', path), 'utf8'));
  const catalog = read('data/talent-catalog.json');
  catalog.classes = catalog.classes.map(entry => {
    if (!/^\/data\/talents\/[0-9.]+\/[a-z]+\.[a-f0-9]+\.json$/.test(entry.path)) {
      throw new Error('天赋文件路径无效 ' + entry.token);
    }
    const data = read(entry.path.slice(1));
    if (data.token !== entry.token || data.build !== catalog.build ||
        !Array.isArray(data.talents) || !data.talents.length ||
        !Array.isArray(data.arrows) || !Array.isArray(data.recommendations)) {
      throw new Error('天赋数据不完整或版本不符 ' + entry.token);
    }
    return { ...entry, talents: data.talents, arrows: data.arrows, recommendations: data.recommendations };
  });
  return catalog;
}
