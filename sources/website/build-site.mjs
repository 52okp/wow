import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { currentBuild } from './src/runtime/model.js';
import { recommendationBuild, recommendations } from './public/data/recommendations-1.60.1.70938.js';
import { pages, recordKinds, escapeHtml, pageUrl, recordUrl } from './src/data/routes.mjs';
import { sleepingBagGuideUrl } from './src/data/sleeping-bag.mjs';
import { firstMountGuideUrl } from './src/data/first-mount.mjs';
import { paladinWarhorseGuideUrl } from './src/data/paladin-warhorse.mjs';
import { directoryIconFile } from './src/data/directory-icons.mjs';
import { dungeonRows, dungeonUrl } from './src/data/dungeons.mjs';
import { recordFacts, recordsFor } from './src/data/records.mjs';
import { foodClasses } from './src/data/class-food.mjs';

const workspace = fileURLToPath(new URL('.', import.meta.url));
const output = resolve(workspace, process.env.WOW_PORTAL_BUILD_DIR ?? 'dist');
const inside = relative(workspace, output);
if (!['dist', '.portal-build'].includes(inside) || isAbsolute(inside)) {
  throw new Error('请将静态产物目录设为项目内的 dist 或 .portal-build。');
}
const site = new URL(process.env.SITE_URL ?? 'https://wow.52okp.com');
const environment = {
  ...process.env,
  ASTRO_TELEMETRY_DISABLED: '1',
  WOW_PORTAL_BUILD_DIR: output,
};

function runNode(args) {
  return new Promise((done, failed) => {
    const command = spawn(process.execPath, args, { cwd: workspace, env: environment, stdio: 'inherit', windowsHide: true });
    command.once('error', failed);
    command.once('exit', code => code === 0 ? done() : failed(new Error('构建工具退出，代码 ' + code)));
  });
}

async function buildTalentData() {
  const data = JSON.parse(await readFile(resolve(workspace, 'public/data', currentBuild + '.json'), 'utf8'));
  if (data.build !== currentBuild) throw new Error('天赋数据构建号不匹配。');
  const directory = resolve(workspace, 'public/data/talents', data.build);
  await mkdir(directory, { recursive: true });

  const translated = new Set(data.localization?.manuallyTranslatedSpellIds);
  const translatedTalentNames = data.classes.flatMap(entry => entry.talents)
    .filter(talent => translated.has(talent.spellId)).map(talent => talent.name);

  const classes = await Promise.all(data.classes.map(async entry => {
    const payload = JSON.stringify({
      build: data.build,
      token: entry.token,
      talents: entry.talents,
      arrows: entry.arrows,
      recommendations: data.build === recommendationBuild ? recommendations[entry.token] ?? [] : [],
    });
    const hash = createHash('sha256').update(payload).digest('hex').slice(0, 16);
    const filename = entry.token + '.' + hash + '.json';
    await writeFile(resolve(directory, filename), payload);
    const { id, token, name, color, icon, trees } = entry;
    return { id, token, name, color, icon, trees, path: '/data/talents/' + data.build + '/' + filename };
  }));

  await writeFile(resolve(workspace, 'public/data/talent-catalog.json'), JSON.stringify({
    build: data.build,
    grid: data.grid,
    pointsByLevel: data.pointsByLevel,
    translatedTalentNames,
    classes,
  }));
}

function tooltipPayload(collection, row, kind) {
  const result = {
    name: row.name,
    id: row.id,
    quality: row.quality,
    iconFile: kind === 'spell' ? directoryIconFile('spells', row) : undefined,
    facts: recordFacts(collection, row).filter(({ label }) => !label.includes('ID'))
      .map(({ label, value }) => label + ' ' + value).slice(0, 7),
    detail: row.detail ? Array.from(String(row.detail)).slice(0, 440).join('') : undefined,
  };

  let payload = JSON.stringify(result);
  while (result.detail && Buffer.byteLength(payload) >= 1950) {
    result.detail = Array.from(result.detail).slice(0, -24).join('');
    payload = JSON.stringify(result);
  }
  while (result.facts.length && Buffer.byteLength(payload) >= 1950) {
    result.facts.pop();
    payload = JSON.stringify(result);
  }
  if (Buffer.byteLength(payload) >= 2048) throw new Error('提示框资料过长 ' + row.id);
  return payload;
}

async function buildTooltips() {
  let count = 0;
  for (const kind of ['item', 'spell']) {
    const directory = resolve(output, 'data/tooltip', kind);
    await mkdir(directory, { recursive: true });
    const collection = recordsFor(kind);
    for (let offset = 0; offset < collection.rows.length; offset += 160) {
      await Promise.all(collection.rows.slice(offset, offset + 160).map(row =>
        writeFile(resolve(directory, row.id + '.json'), tooltipPayload(collection, row, kind)),
      ));
    }
    count += collection.rows.length;
  }
  console.log('生成 ' + count + ' 份提示框资料。');
}

function xml(value) {
  return escapeHtml(value);
}

async function buildSitemap() {
  const files = [];
  const writeSitemaps = async (name, urls) => {
    for (let start = 0; start < urls.length; start += 30000) {
      const filename = 'sitemap-' + name + '-' + (start / 30000 + 1) + '.xml';
      const nodes = urls.slice(start, start + 30000).map(path =>
        '<url><loc>' + xml(new URL(path, site).href) + '</loc></url>',
      ).join('\n');
      await writeFile(resolve(output, filename),
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + nodes + '\n</urlset>\n');
      files.push(filename);
    }
  };
  await writeSitemaps('sections', [pageUrl('home'), pageUrl('talents'), paladinWarhorseGuideUrl, firstMountGuideUrl, sleepingBagGuideUrl,
    ...Object.keys(pages).filter(id => id !== 'class-food').map(pageUrl), ...foodClasses.map(character => character.href)]);
  await writeSitemaps('dungeons', dungeonRows.map(row => dungeonUrl(row.id)));
  for (const [kind, { section }] of Object.entries(recordKinds)) {
    await writeSitemaps(section, recordsFor(kind).rows.map(row => recordUrl(kind, row.id)));
  }

  const index = '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    files.map(file => '<sitemap><loc>' + xml(new URL('/' + file, site).href) + '</loc></sitemap>').join('\n') + '\n</sitemapindex>\n';
  await writeFile(resolve(output, 'sitemap-index.xml'), index);
  await writeFile(resolve(output, 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: ' + new URL('/sitemap-index.xml', site).href + '\n');
  console.log('生成 ' + files.length + ' 份子站点地图。');
}

async function buildAliases() {
  await Promise.all(['talents', ...Object.keys(pages)].map(id => {
    const target = pageUrl(id);
    const url = escapeHtml(new URL(target, site).href);
    return writeFile(resolve(output, id + '.html'), `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<meta name="robots" content="noindex,follow"><link rel="canonical" href="${url}"><title>魔兽世界无限</title>
<script>location.replace(${JSON.stringify(target)} + location.search + location.hash);</script>
</head><body><a href="${target}">打开新版页面</a></body></html>
`);
  }));
}

import { standalonePages, addGuideNavigation } from './scripts/standalone-guides.mjs';
console.log('生成职业分包并构建静态页面。');
await buildTalentData();
await runNode(['--max-old-space-size=8192', resolve(workspace, 'node_modules/astro/astro.js'), 'build', '--silent']);
for (const name of standalonePages) {
  const file = resolve(output, name);
  await writeFile(file, addGuideNavigation(name, await readFile(file, 'utf8')));
}
// PHP-rendered content uses an independent asset directory; protected tools keep /assets/.
await cp(resolve(output,'assets'),resolve(output,'native-assets'),{recursive:true});
console.log('静态页面已生成，整理提示框、旧链接与搜索索引。');
await Promise.all([buildAliases(), buildTooltips(), buildSitemap()]);
const pagefind = JSON.parse(await readFile(resolve(workspace, 'node_modules/pagefind/package.json'), 'utf8'));
const binary = typeof pagefind.bin === 'string' ? pagefind.bin : pagefind.bin.pagefind;
await runNode([resolve(workspace, 'node_modules/pagefind', binary), '--site', output, '--glob', '**/index.html']);
console.log('静态产物已写入 ' + inside);
