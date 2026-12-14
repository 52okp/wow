import { currentBuild, prepareCharacter } from './model.js';

const classLoads = new Map();

export async function classFor(source, token) {
  const entry = source.classByToken.get(token);
  if (!entry) return undefined;
  // The calculator ships a complete snapshot, but only prepare the selected tree.
  if (!entry.nodes && entry.talents) {
    const ready = prepareCharacter(entry, source.grid.rows);
    source.classByToken.set(token, ready);
    return ready;
  }
  if (entry.nodes) {
    if (entry.recommendations === undefined && source.build === currentBuild) {
      const fallback = '/data/recommendations-1.60.1.70938.js';
      const { recommendationBuild, recommendations } = await import(/* @vite-ignore */ fallback);
      entry.recommendations = source.build === recommendationBuild ? recommendations[token] ?? [] : [];
    }
    return entry;
  }

  let pending = classLoads.get(entry.path);
  if (!pending) {
    pending = loadClassFile(entry.path)
      .then(data => {
        if (data.build !== source.build || data.token !== token) throw new Error('职业天赋数据版本不匹配。');
        return prepareCharacter({
          ...entry,
          talents: data.talents,
          arrows: data.arrows,
          recommendations: data.recommendations,
        }, source.grid.rows);
      })
      .catch(error => {
        classLoads.delete(entry.path);
        throw error;
      });
    classLoads.set(entry.path, pending);
  }
  return pending;
}

// Older cached pages may still provide just the catalog and separate class files.
async function loadClassFile(path) {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(path, {
        signal: controller.signal,
        cache: attempt ? 'reload' : 'default',
      });
      if (!response.ok) throw new Error('职业天赋数据加载失败。');
      return await response.json();
    } catch (error) {
      if (attempt) throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}
