import { sectionIconFile } from '../data/directory-icons.mjs';
import { renderItemIcons } from './item-icons.js';
import { activateRemotePage } from './backend-view.js';

const pageSize = 10;

function localResultUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;

  try {
    const url = new URL(value, location.origin);
    return url.protocol === location.protocol && url.origin === location.origin ? url : null;
  } catch {
    return null;
  }
}

function resultRow(result) {
  const url = localResultUrl(result.url);
  if (!url) return null;

  const row = document.createElement('li');
  row.className = 'search-result';

  const heading = document.createElement('h2');
  const link = document.createElement('a');
  link.href = url.href;
  link.textContent = result.meta?.title || url.pathname;
  const item = /^\/item\/([1-9]\d*)\/$/.exec(url.pathname);
  if (item) {
    link.classList.add('item-icon-label');
    link.dataset.itemIcon = item[1];
    link.dataset.tooltip = 'item:' + item[1];
  } else {
    const recordSections = { quest: 'quests', npc: 'npcs', spell: 'spells', sets: 'sets' };
    const segment = url.pathname.split('/')[1];
    const iconFile = sectionIconFile(recordSections[segment] ?? segment);
    if (iconFile) {
      link.classList.add('item-icon-label');
      link.dataset.itemIconFile = iconFile;
    }
  }
  heading.append(link);
  row.append(heading);

  if (result.excerpt) {
    const excerpt = document.createElement('p');
    const parsed = document.createElement('template');
    parsed.innerHTML = result.excerpt;

    // Keep text and highlights while rebuilding the excerpt in the live DOM.
    for (const part of parsed.content.childNodes) {
      const text = part.textContent ?? '';
      if (part.nodeName === 'MARK') {
        const mark = document.createElement('mark');
        mark.textContent = text;
        excerpt.append(mark);
      } else {
        excerpt.append(text);
      }
    }

    row.append(excerpt);
  }

  return row;
}

async function startSearch(view) {
  const input = view.querySelector('#search-query');
  const status = view.querySelector('[data-search-status]');
  const list = view.querySelector('[data-search-results]');
  const pagination = view.querySelector('[data-search-pagination]');
  const previous = view.querySelector('[data-search-previous]');
  const next = view.querySelector('[data-search-next]');
  const pageLabel = view.querySelector('[data-search-page]');
  const query = new URLSearchParams(location.search).get('q')?.trim() ?? '';

  input.value = query;
  if (!query) return;

  list.setAttribute('aria-busy', 'true');
  status.textContent = '正在搜索…';

  let hits;
  try {
    const modulePath = '/pagefind/pagefind.js';
    const pagefind = await import(/* @vite-ignore */ modulePath);
    const search = await pagefind.search(query);
    hits = search?.results ?? [];
  } catch {
    list.setAttribute('aria-busy', 'false');
    status.textContent = '搜索暂时不可用，请刷新后重试。';
    return;
  }

  if (!hits.length) {
    list.setAttribute('aria-busy', 'false');
    status.textContent = '没有找到匹配的资料。';
    return;
  }

  const pageCount = Math.ceil(hits.length / pageSize);
  const formatCount = new Intl.NumberFormat('zh-CN');
  let currentPage = 0;

  async function showPage(targetPage, focusResults = false) {
    previous.disabled = true;
    next.disabled = true;
    list.setAttribute('aria-busy', 'true');

    try {
      const offset = targetPage * pageSize;
      const data = await Promise.all(hits.slice(offset, offset + pageSize).map(hit => hit.data()));
      const rows = data.map(resultRow).filter(Boolean);
      list.replaceChildren(...rows);
      renderItemIcons(list);
      currentPage = targetPage;

      const start = formatCount.format(offset + 1);
      const end = formatCount.format(offset + data.length);
      const total = formatCount.format(hits.length);
      status.textContent = rows.length ? `共 ${total} 条结果，显示第 ${start}–${end} 条。` : '当前页暂无可打开的结果。';
      pageLabel.textContent = `第 ${currentPage + 1} / ${pageCount} 页`;
      pagination.hidden = pageCount <= 1;
    } catch {
      status.textContent = '这一页的搜索结果加载失败，请重试。';
    } finally {
      list.setAttribute('aria-busy', 'false');
      previous.disabled = currentPage === 0;
      next.disabled = currentPage >= pageCount - 1;
      if (focusResults) status.focus();
    }
  }

  previous.addEventListener('click', () => showPage(currentPage - 1, true));
  next.addEventListener('click', () => showPage(currentPage + 1, true));
  await showPage(0);
}

const view = document.querySelector('[data-search-view]');
if (view) activateRemotePage().then(handled=>{if(!handled)startSearch(view);});
