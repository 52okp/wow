export function setupQuestMaps(guide) {
  const picker = guide.querySelector('[data-quest-maps]');
  if (!picker) return;
  const mapTabs = [...picker.querySelectorAll('[data-quest-map-tab]')];
  const views = [...picker.querySelectorAll('[data-quest-map-view]')];
  const pins = [...picker.querySelectorAll('[data-quest-pin]')];

  function chooseMap(value) {
    for (const tab of mapTabs) tab.setAttribute('aria-pressed', String(tab.dataset.questMapTab === value));
    for (const view of views) view.hidden = view.dataset.questMapView !== value;
  }

  function choosePin(value) {
    for (const pin of pins) pin.setAttribute('aria-pressed', String(pin.dataset.questPin === value));
  }

  for (const pin of pins) pin.addEventListener('click', () => choosePin(pin.dataset.questPin));
  for (const tab of mapTabs) tab.addEventListener('click', () => chooseMap(tab.dataset.questMapTab));
  for (const jump of guide.querySelectorAll('[data-quest-show-map]')) {
    jump.addEventListener('click', () => {
      chooseMap(jump.dataset.questShowMap);
      choosePin(jump.dataset.questShowPin);
      picker.scrollIntoView({ block: 'nearest' });
    });
  }
}

document.querySelectorAll('[data-quest-guide]').forEach(setupQuestMaps);
