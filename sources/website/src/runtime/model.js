import LZString from 'lz-string';

const supportedBuilds = ['1.60.1.70938'];
export const currentBuild = supportedBuilds[supportedBuilds.length - 1];
const snapshots = new Set(supportedBuilds);

export function prepareCharacter(character, rows) {
  const nodes = new Map(character.talents.map(talent => [talent.id, talent]));
  const requirements = new Map();
  for (const { from, to, required } of character.arrows) {
    if (!required) continue;
    if (!requirements.has(to)) requirements.set(to, []);
    requirements.get(to).push(nodes.get(from));
  }
  return { ...character, rows, nodes, requirements };
}

export function prepareSnapshot(data) {
  const maxLevel = Math.max(...data.pointsByLevel.map(({ level }) => level));
  const budgets = Array(maxLevel + 1).fill(0);
  for (const entry of data.pointsByLevel) budgets[entry.level] += entry.points;
  for (let level = 1; level <= maxLevel; level++) budgets[level] += budgets[level - 1];

  return {
    ...data,
    classByToken: new Map(data.classes.map(character => [character.token, character])),
    maxLevel,
    budgets,
  };
}

export async function loadSnapshot(build) {
  if (!snapshots.has(build)) throw new Error('未知的数据版本。');
  const response = await fetch('/data/' + build + '.json');
  if (!response.ok) throw new Error('天赋数据加载失败。');
  const data = await response.json();
  if (data.build !== build) throw new Error('天赋数据版本不匹配。');

  const classes = data.classes.map(character => prepareCharacter(character, data.grid.rows));
  return prepareSnapshot({ ...data, classes });
}

export function emptyPlan(snapshot) {
  return { level: snapshot.maxLevel, ranks: {} };
}

export function rankAt(plan, id) {
  return plan.ranks[id] ?? 0;
}

export function summarize(character, plan) {
  const rows = character.trees.map(() => Array(character.rows + 1).fill(0));
  for (const [id, rank] of Object.entries(plan.ranks)) {
    const talent = character.nodes.get(Number(id));
    rows[talent.tree][talent.row] += rank;
  }
  const rowTotals = rows.map(counts => counts.reduce((sum, count) => sum + count, 0));
  const beforeRow = rows.map(counts => {
    let sum = 0;
    return counts.map(count => {
      const previous = sum;
      sum += count;
      return previous;
    });
  });
  return {
    rowTotals,
    beforeRow,
    spent: rowTotals.reduce((sum, total) => sum + total, 0),
  };
}

export function unmetRequirements(character, plan, talent, totals) {
  const problems = [];
  const shortfall = talent.pointsInTreeRequired - totals.beforeRow[talent.tree][talent.row];
  if (shortfall > 0) {
    problems.push(character.trees[talent.tree].name + '系前几层还需投入 ' + shortfall + ' 点');
  }
  for (const prerequisite of character.requirements.get(talent.id) ?? []) {
    if (rankAt(plan, prerequisite.id) < prerequisite.maxRank) {
      problems.push('需要「' + prerequisite.name + '」达到 ' + prerequisite.maxRank + ' 级');
    }
  }
  return problems;
}

export function addProblems(snapshot, character, plan, talent, totals) {
  if (rankAt(plan, talent.id) >= talent.maxRank) return ['已点满'];
  const problems = unmetRequirements(character, plan, talent, totals);
  if (totals.spent >= snapshot.budgets[plan.level]) problems.push('没有剩余天赋点');
  return problems;
}

export function increaseRank(plan, talent) {
  return {
    ...plan,
    ranks: { ...plan.ranks, [talent.id]: rankAt(plan, talent.id) + 1 },
  };
}

function invalidTalents(character, plan) {
  const totals = summarize(character, plan);
  return Object.keys(plan.ranks)
    .map(id => character.nodes.get(Number(id)))
    .filter(talent => unmetRequirements(character, plan, talent, totals).length > 0);
}

export function decreaseRank(character, plan, talent) {
  const rank = rankAt(plan, talent.id);
  if (rank === 0) return { problem: '这个天赋还没有投入点数' };

  const ranks = { ...plan.ranks };
  if (rank === 1) delete ranks[talent.id];
  else ranks[talent.id] = rank - 1;

  const next = { ...plan, ranks };
  const affected = invalidTalents(character, next);
  if (affected.length > 0) {
    return { problem: '退点会使「' + affected.map(node => node.name).join('」「') + '」失去解锁条件' };
  }
  return { plan: next };
}

export function validatePlan(snapshot, character, plan) {
  if (!plan || !Number.isInteger(plan.level) || plan.level < 1 || plan.level > snapshot.maxLevel) {
    return '角色等级无效';
  }
  if (!plan.ranks || typeof plan.ranks !== 'object' || Array.isArray(plan.ranks)) {
    return '天赋点数无效';
  }
  for (const [id, rank] of Object.entries(plan.ranks)) {
    const talent = character.nodes.get(Number(id));
    if (!talent || String(talent.id) !== id || !Number.isInteger(rank) || rank < 1 || rank > talent.maxRank) {
      return '存在未知天赋或无效的天赋等级';
    }
  }
  const [invalid] = invalidTalents(character, plan);
  return invalid ? '「' + invalid.name + '」未满足解锁条件' : '';
}

export function recommendedPlan(snapshot, character, recommendation, level) {
  let remaining = snapshot.budgets[level];
  const ranks = {};
  for (const [id, points] of recommendation.steps) {
    if (remaining <= 0) break;
    const count = Math.min(points, remaining);
    ranks[id] = (ranks[id] ?? 0) + count;
    remaining -= count;
  }

  const plan = { level, ranks };
  return validatePlan(snapshot, character, plan) ? null : plan;
}

export function levelingGuideSteps(snapshot, character, recommendation) {
  const levelByPoint = [];
  for (let level = 1; level <= snapshot.maxLevel; level++) {
    const gained = snapshot.budgets[level] - snapshot.budgets[level - 1];
    levelByPoint.push(...Array(gained).fill(level));
  }

  const ranks = new Map();
  let spent = 0;
  return recommendation.steps.map(([id, points]) => {
    const fromLevel = levelByPoint[spent];
    spent += points;
    const rank = (ranks.get(id) ?? 0) + points;
    ranks.set(id, rank);
    return {
      talent: character.nodes.get(id),
      fromLevel,
      throughLevel: levelByPoint[spent - 1],
      rank,
      points,
    };
  });
}

export function parseShare(hash) {
  let params = new URLSearchParams(hash.slice(1));
  if (params.has('b')) {
    if (hash.length > 5000 || params.size !== 1) return { error: '分享链接的配点参数不完整或重复' };
    const expanded = LZString.decompressFromEncodedURIComponent(params.get('b'));
    if (!expanded || expanded.length > 4999) return { error: '分享链接的配点参数无效' };
    params = new URLSearchParams(expanded);
    if (!['v', 'c', 'l', 't'].every(key => params.has(key))) return { error: '分享链接的配点参数无效' };
  }
  const keys = ['v', 'c', 'l', 't'];
  if (!keys.some(key => params.has(key))) return null;
  if (hash.length > 5000 || keys.some(key => params.getAll(key).length !== 1)) {
    return { error: '分享链接的配点参数不完整或重复' };
  }
  const build = params.get('v');
  const token = params.get('c');
  const level = params.get('l');
  if (!snapshots.has(build)) return { error: '未知的数据版本 ' + build };
  if (!/^\d{1,2}$/.test(level)) return { error: '角色等级无效' };

  const ranks = {};
  const encodedTalents = params.get('t');
  if (encodedTalents) {
    for (const talent of encodedTalents.split(',')) {
      const match = /^(\d{1,10})\.(\d{1,2})$/.exec(talent);
      if (!match || Object.prototype.hasOwnProperty.call(ranks, match[1])) return { error: '天赋点数无效或重复' };
      ranks[match[1]] = Number(match[2]);
    }
  }
  return { build, token, plan: { level: Number(level), ranks } };
}

export function shareUrl(href, build, token, plan) {
  const url = new URL(href);
  const ranks = Object.entries(plan.ranks).map(([id, rank]) => id + '.' + rank).join(',');
  const payload = new URLSearchParams({ v: build, c: token, l: plan.level, t: ranks }).toString();
  url.hash = new URLSearchParams({ b: LZString.compressToEncodedURIComponent(payload) }).toString();
  return url.href;
}