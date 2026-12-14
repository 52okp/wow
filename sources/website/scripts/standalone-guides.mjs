// These HTML tools bypass the PHP GuidePanels shell. Keep their links usable
// even if guide recommendations or the remote data source are unavailable.
export const standalonePages = [
  'tools/talent-calc', 'map', 'legacy', 'dps-sim', 'stat-caps',
  'raid-planner', 'name-generator', 'rage-calculator', 'ah',
].map(path => path + '/index.html');

export function addGuideNavigation(name, html) {
  // Match GuidePanels::shell for direct links from one static tool to another.
  html = html.replace(/(<a\b[^<>]*?\shref="\/[^"?#]*\/)(\?[^"#]*)?(?=["#])/gi, (full, start, query = '') => {
    const path = start.slice(start.lastIndexOf('"/') + 2);
    if (!standalonePages.includes(path + 'index.html') || /(?:\?|&amp;|&)v=/.test(query)) return full;
    return full + (query ? '&amp;' : '?') + 'v=hub5';
  });
  const append = (pattern, link) => {
    if (!pattern.test(html)) throw new Error('Missing navigation in ' + name);
    html = html.replace(pattern, match => match + link);
  };
  if (name === 'ah/index.html') {
    if (!html.includes('href="/guides/"')) {
      append(/<nav\b[^>]*class="main-nav"[^>]*>[\s\S]*?<\/a>/,
        '<a href="/guides/">攻略中心</a>');
    }
    html = html.replace('href="/ah/style.css"', 'href="/ah/style.css?v=hub3"');
  } else {
    if (!html.includes('class="gh-entry"')) {
      append(/<div\b[^>]*class="navigation-shortcuts"[^>]*>/,
        '<a class="gh-entry" href="/guides/">攻略中心</a>');
      append(/<button\b[^>]*class="site-menu-toggle button"[^>]*>[^<]*<\/button>/,
        '<a class="gh-mobile" href="/guides/">攻略中心</a>');
      append(/<summary[^>]*>攻略<\/summary>\s*<div[^>]*class="navigation-dropdown"[^>]*>/,
        '<a class="gh-menu" href="/guides/">全部攻略 ›</a>');
    }
    html = html.replace(/href="\/wow-guides\.css(?:\?v=hub\d+)?"/, 'href="/wow-guides.css?v=hub5"');
  }
  // A deferred guide module in <head> can hold up unrelated module scripts.
  html = html.replace(/<script\b[^>]*src="\/wow-guides-widget\.js[^"]*"[^>]*><\/script>/g, '');
  return html.replace('</body>', '<script type="module" async src="/wow-guides-widget.js?v=hub5"></script></body>');
}
