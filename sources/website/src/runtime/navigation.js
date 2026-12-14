const navigation = document.querySelector('.site-navigation');
const menu = document.getElementById('site-menu');
const toggle = navigation.querySelector('.site-menu-toggle');
const groups = [...navigation.querySelectorAll('.navigation-group')];
const compact = matchMedia('(max-width: 780px)');
const hoverPointer = matchMedia('(hover: hover) and (pointer: fine)');

function closeGroups(except) {
  for (const group of groups) {
    if (group !== except) group.open = false;
  }
}

function setMenu(open) {
  menu.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
  if (!open) closeGroups();
}

function applyLayout() {
  toggle.hidden = !compact.matches;
  setMenu(!compact.matches);
  closeGroups();
}

for (const group of groups) {
  const summary = group.querySelector('summary');
  let closeTimer;

  group.addEventListener('pointerenter', event => {
    if (compact.matches || !hoverPointer.matches || event.pointerType !== 'mouse') return;
    clearTimeout(closeTimer);
    closeGroups(group);
    group.open = true;
  });

  group.addEventListener('pointerleave', event => {
    if (compact.matches || !hoverPointer.matches || event.pointerType !== 'mouse') return;
    closeTimer = setTimeout(() => {
      if (!group.matches(':hover') && !group.querySelector(CSS.supports('selector(:focus-visible)') ? ':focus-visible' : ':focus')) group.open = false;
    }, 180);
  });

  summary.addEventListener('click', event => {
    if (!compact.matches && hoverPointer.matches && event.detail > 0 && group.open) event.preventDefault();
  });

  group.addEventListener('toggle', () => {
    if (group.open) closeGroups(group);
  });
}

toggle.addEventListener('click', () => setMenu(menu.hidden));
if (compact.addEventListener) compact.addEventListener('change', applyLayout);
else compact.addListener(applyLayout);
document.addEventListener('pointerdown', event => {
  if (!navigation.contains(event.target)) closeGroups();
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;

  const openGroup = groups.find(group => group.open);
  if (openGroup) {
    if (openGroup.contains(document.activeElement)) openGroup.querySelector('summary').focus();
    closeGroups();
  } else if (compact.matches && !menu.hidden && navigation.contains(document.activeElement)) {
    setMenu(false);
    toggle.focus();
  }
});

applyLayout();

const menuLinks = [...navigation.querySelectorAll('[data-nav-page]')];

function entrySource(link) {
  return link.closest('[data-nav-group]')?.dataset.navGroup ?? 'shortcut';
}

function showCurrent(source) {
  const candidates = menuLinks.filter(link => link.dataset.navPage === menu.dataset.activePage);
  const active = candidates.find(link => entrySource(link) === source)
    ?? candidates.find(link => entrySource(link) === 'shortcut')
    ?? candidates[0];
  const activeGroup = active?.closest('[data-nav-group]');

  for (const link of menuLinks) {
    if (link === active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  for (const group of groups) group.classList.toggle('is-current', group === activeGroup);
}

function restoreEntry() {
  const url = new URL(location.href);
  const source = url.searchParams.get('nav-group');
  if (source !== null) {
    const navigationEntry = { pathname: url.pathname, source };
    url.searchParams.delete('nav-group');
    history.replaceState({ ...history.state, navigationEntry }, '', url);
  }
  const entry = history.state?.navigationEntry;
  showCurrent(entry?.pathname === url.pathname ? entry.source : undefined);
}

navigation.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[data-nav-page]:not([target])');
  if (!link) return;
  if (link.origin !== location.origin || link.pathname.replace(/\/$/, '') !== location.pathname.replace(/\/$/, '')) return;

  event.preventDefault();
  if (link.getAttribute('aria-current') !== 'page') {
    const navigationEntry = { pathname: location.pathname, source: entrySource(link) };
    history.replaceState({ ...history.state, navigationEntry }, '');
  }
  location.reload();
});

window.addEventListener('pageshow', event => {
  if (event.persisted) restoreEntry();
});
restoreEntry();
