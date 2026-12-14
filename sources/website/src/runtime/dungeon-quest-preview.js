import { setupQuestMaps } from './quest-map.js';

const dialog = document.querySelector('[data-dungeon-quest-preview]');
const list = document.querySelector('#quests');
if (typeof dialog?.showModal === 'function' && list) {
  const title = dialog.querySelector('#dungeon-quest-preview-title');
  const linkToGuide = dialog.querySelector('[data-quest-full-link]');
  const body = dialog.querySelector('[data-quest-preview-content]');
  const cache = new Map();
  let pending;

  function status(text, role) {
    const message = document.createElement('p');
    message.className = 'quest-guide-note';
    message.textContent = text;
    message.setAttribute('role', role);
    body.replaceChildren(message);
  }

  async function open(link) {
    pending?.abort();
    const request = new AbortController();
    pending = request;
    title.textContent = link.textContent.trim() + '任务详情';
    linkToGuide.href = link.href;
    body.scrollTop = 0;
    body.setAttribute('aria-busy', 'true');
    status('正在加载任务攻略…', 'status');
    if (!dialog.open) dialog.showModal();

    try {
      let article = cache.get(link.pathname);
      if (!article) {
        const response = await fetch(link.pathname, { signal: request.signal });
        if (!response.ok) throw new Error('Quest unavailable');
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        article = page.querySelector('[data-quest-guide]');
        if (!article) throw new Error('Quest guide missing');
        cache.set(link.pathname, article);
      }
      if (pending !== request || request.signal.aborted) return;
      const content = article.cloneNode(true);
      body.replaceChildren(content);
      setupQuestMaps(content);
      if (link.hash === '#quest-rewards') {
        const rewards = content.querySelector('#quest-rewards');
        if (rewards) body.scrollTop = rewards.getBoundingClientRect().top - body.getBoundingClientRect().top;
      }
    } catch (error) {
      if (pending === request && error.name !== 'AbortError') status('攻略暂时无法加载，请重试或打开完整攻略。', 'alert');
    } finally {
      if (pending === request) body.removeAttribute('aria-busy');
    }
  }

  list.addEventListener('click', event => {
    const link = event.target.closest('[data-dungeon-quest-link]');
    if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (link.origin !== location.origin || !/^\/quest\/\d+\/$/.test(link.pathname)) return;
    event.preventDefault();
    void open(link);
  });

  dialog.addEventListener('close', () => {
    pending?.abort();
    pending = undefined;
  });
}
