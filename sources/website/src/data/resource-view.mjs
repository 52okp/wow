import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { nativeGuides, nativeWidgets, nativeWidgetCredits } from '../../site/native-content.mjs';
import { escapeHtml, kindForSection, pages, pageHref, pageName, pageUrl } from './routes.mjs';
import { recordsFor } from './records.mjs';
import { itemIconLibraryIds, itemIconUrl } from './item-icon-url.mjs';
import { sectionIconFile } from './directory-icons.mjs';
import { professionLevelingGuide } from './profession-leveling.mjs';

function relatedLinks(items, heading, { gridClass = 'resource-cards', linkFor = pageHref, openInNewTab = false } = {}) {
  if (!items?.length) return '';
  const linkAttributes = openInNewTab ? ' target="_blank" rel="noopener"' : '';
  return `<section class="resource-section">
    <h2>${heading}</h2>
    <ul class="${gridClass}">${items.map(id => {
      const description = pages[id]?.externalUrl ? pages[id].description : pageDescription(id);
      const icon = itemIconUrl(sectionIconFile(id, pages[id]));
      const title = escapeHtml(pageName(id));
      const name = icon
        ? '<strong class="item-icon-label"><img class="item-icon" src="' + icon + '" alt="" width="28" height="28" loading="lazy" decoding="async" referrerpolicy="no-referrer">' + title + '</strong>'
        : '<strong>' + title + '</strong>';
      return '<li><a href="' + linkFor(id) + '"' + linkAttributes + '>' + name +
        (description ? '<span>' + escapeHtml(description) + '</span>' : '') + '</a></li>';
    }).join('')}</ul>
  </section>`;
}

function libraryBody(id, guideHref) {
  const recipeRows = id.startsWith('profession-') || id.startsWith('upgrade-');
  return `<section class="resource-section" data-library="/data/library/${id}.json" data-directory-section="${id}" data-record-kind="${kindForSection[id] ?? ''}"${itemIconLibraryIds.has(id) ? ' data-item-rows' : ''}${recipeRows ? ' data-recipe-rows' : ''}>
    ${guideHref ? '<div class="library-heading" id="recipe-library"><h2>资料查询</h2>' +
      '<a class="button profession-guide-jump" href="' + guideHref + '">升级指南</a></div>' : '<h2>资料查询</h2>'}
    <div class="library-controls" data-library-controls hidden>
      <label class="library-query">搜索 <input class="resource-input" type="search" data-library-search placeholder="名称、编号或关键词" autocomplete="off"></label>
      <div class="library-filters" data-library-filters></div>
    </div>
    <p class="resource-status" data-library-status role="status">正在读取本站资料…</p>
    <div class="library-scroll" data-library-viewport role="region" aria-label="资料表" tabindex="0" hidden>
      <table class="library-table">
        <thead><tr data-library-head></tr></thead>
        <tbody data-library-body></tbody>
      </table>
    </div>
    <div class="library-pager" data-library-pager hidden>
      <button class="button" type="button" data-library-prev>上一页</button>
      <span data-library-page></span>
      <button class="button" type="button" data-library-next>下一页</button>
    </div>
  </section>`;
}

function guideBody(guide, sectionId) {
  if (!guide) return '';
  const facts = guide.facts.map(([title, label]) =>
    '<li><h3>' + escapeHtml(title) + '</h3><p>' + escapeHtml(label) + '</p></li>',
  ).join('');
  return `<section class="resource-section"${sectionId ? ' id="' + sectionId + '"' : ''}>
    <h2>${escapeHtml(guide.title)}</h2>
    <ul class="native-notes">${facts}</ul>
  </section>`;
}

const interactive = {
  classes: `<section class="resource-section" data-class-list>
    <h2>按职业查看</h2>
    <p class="resource-status" role="status">正在读取职业天赋…</p>
    <ul class="resource-cards" data-class-results></ul>
  </section>`,
  spells: `<section class="resource-section" data-spell-directory>
    <h2>天赋关联法术</h2>
    <div class="resource-filters">
      <label>名称或法术 ID <input type="search" data-spell-search autocomplete="off"></label>
      <label>职业 <select class="select" data-spell-class><option value="">全部职业</option></select></label>
    </div>
    <p class="resource-status" role="status">正在读取法术…</p>
    <ul class="spell-results" data-spell-results></ul>
    <button type="button" class="button" data-spell-more hidden>显示更多</button>
  </section>`,
  auction: `<section class="resource-section cost-calculator" data-auction-cost>
    <h2>材料成本计算</h2>
    <p class="resource-description">输入所需数量和本服的拍卖行单价，合计按金币显示。</p>
    <div class="cost-rows" data-cost-rows></div>
    <div class="cost-actions">
      <button type="button" class="button" data-cost-add>添加材料</button>
      <output data-cost-total aria-live="polite">合计 0 金</output>
    </div>
  </section>`,
};

const libraries = new Set(readdirSync(resolve('public','data','library')).filter(file => file.endsWith('.json')).map(file => file.slice(0, -5)));

const nativeDescriptions = {
  items: '按物品名称、部位、品质和物品等级检索客户端装备与材料。',
  quests: '按标题、任务编号、区域或阵营查询任务记录与已收录的奖励。',
  npcs: '搜索 NPC 名称或编号，查看已收录的区域、等级和种类。',
  dungeons: '按入口区域和类型筛选五人地下城，展开查看等级与已收录首领。',
  raids: '查看团队副本的入口区域、规模和已收录首领。',
  pets: '查阅 19 种猎人宠物家族的食性、可驯服示例及所在区域。',
  reputation: '查找声望阵营，并核对对应的阵营层级与关联物品。',
  'reputation-rewards': '按阵营与最低声望要求筛选物品。',
  professions: '按专业查看升级阶段、配方技能阈值和每次制作所需材料。',
  auction: '在本站查找专业材料、查询国服拍卖报价并计算材料成本。',
  bis: '按职业、模拟专精和部位查看公开基准使用的装备配置。',
  'dps-rankings': '在本站查看公开模拟方案的输出排名、种族、职业和迭代次数。',
  'dps-sim': '填写攻击与技能参数，对比固定循环在给定时长内的输出。',
  'stat-caps': '输入当前值和目标值，在本站计算命中、精准或其他属性的差额。',
  'raid-planner': '填写角色、职业和职责，在本站安排小队与团队人数。',
  'rage-calculator': '用攻击间隔和单次怒气获取量，计算达到目标怒气所需的时间。',
  'name-generator': '在本站生成角色的双名候选。',
  legacy: '在本站分配三系传承特长，查看季节预算和节点前置。',
  map: '查看客户端飞行点及直达连接，并用坐标网格定位。',
  spells: '按法术名称或编号查询本地客户端资料。',
};

function pageDescription(id) {
  return nativeGuides[id]?.description ?? nativeDescriptions[id] ?? pages[id]?.description;
}

export function resourceCredit(id) {
  const widget = nativeWidgetCredits[id];
  if (!libraries.has(id)) return widget;

  const kind = kindForSection[id];
  const { build, note, sources } = kind ? recordsFor(kind) : JSON.parse(
    readFileSync(resolve('public', 'data', 'library', id + '.json'), 'utf8'),
  );
  return { build, note, sources: [...(sources ?? []), ...(widget?.sources ?? [])] };
}

export function resourceView(id, page) {
  const guide = nativeGuides[id];
  const widget = nativeWidgets[id];
  const library = libraries.has(id);
  const component = page.component && !(id === 'spells' && library) ? interactive[page.component] : '';
  if (!guide && !widget && !library && !component && !page.directory?.length && !page.levelingProfession) {
    throw new Error('栏目没有本地内容 ' + id);
  }
  const description = pageDescription(id);
  const levelingGuide = page.levelingProfession ? professionLevelingGuide(page.levelingProfession) : '';
  const guideHref = page.levelingGuide ? pageUrl(page.levelingGuide) : '';
  const titleIcon = itemIconUrl(sectionIconFile(id, page));
  const headerIcon = titleIcon ? '<img class="item-icon" src="' + titleIcon + '" alt="" width="42" height="42" decoding="async" referrerpolicy="no-referrer">' : '';
  const atlasLink = id === 'travel' ? '<p class="resource-section"><a class="button button-primary" href="/map/">打开地图，查看飞行点</a></p>' : '';
  const foodGuideLink = ['profession-cooking', 'guide-cooking', 'raid-consumables'].includes(id)
    ? '<p><a class="button" href="' + pageUrl('class-food') + '">查看职业食物推荐</a></p>' : '';
  const markup = `<main id="main-content" class="content-width resource-page" data-pagefind-body>
    <header class="resource-heading">
      <h1 class="${headerIcon ? 'item-record-title' : ''}">${headerIcon}${escapeHtml(page.title)}</h1>
      <p class="resource-description">${escapeHtml(description)}</p>
      ${foodGuideLink}
    </header>
    ${atlasLink}
    ${component ?? ''}
    ${widget ?? ''}
    ${guideBody(guide, id.startsWith('profession-') ? 'leveling-guide' : undefined)}
    ${page.directory ? relatedLinks(page.directory, page.directoryTitle ?? '查阅栏目',
      id === 'professions' ? {
        gridClass: 'resource-cards profession-route-grid',
        linkFor: section => pageHref(pages[section]?.levelingGuide ?? section),
      } : undefined) : ''}
    ${library ? libraryBody(id, guideHref) : ''}
    ${levelingGuide}
    ${relatedLinks(page.related, '相关栏目', { openInNewTab: true })}
  </main>`;
  return { description, markup, library, widget: Boolean(widget), component: Boolean(component) };
}
