const page = document.querySelector('[data-class-food]');
const filters = page?.querySelector('[data-food-filters]');
const currentClass = page?.querySelector('[data-food-class-switch] a[aria-current="page"]');

currentClass?.addEventListener('click', event => {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  location.reload();
});

if (filters) {
  const level = filters.elements.namedItem('level');
  const skill = filters.elements.namedItem('skill');
  const facility = filters.elements.namedItem('facility');
  const status = page.querySelector('[data-food-status]');
  const specs = Array.from(page.querySelectorAll('[data-food-spec]'), spec => ({
    empty: spec.querySelector('[data-food-empty]'),
    groups: Array.from(spec.querySelectorAll('[data-food-group]'), group => ({
      element: group,
      recipes: Array.from(group.querySelectorAll('[data-food-recipe]')),
    })),
  }));

  const initial = new URLSearchParams(location.search);
  for (const field of [level, skill, facility]) {
    field.value = initial.get(field.name) ?? '';
    if (!field.validity.valid) field.value = '';
  }

  function applyFilters() {
    const maxLevel = level.value === '' ? Infinity : level.valueAsNumber;
    const maxSkill = skill.value === '' ? Infinity : skill.valueAsNumber;
    let visibleCount = 0;

    for (const spec of specs) {
      let specCount = 0;
      for (const { element, recipes } of spec.groups) {
        let groupCount = 0;
        for (const recipe of recipes) {
          const matches = Number(recipe.dataset.level) <= maxLevel && Number(recipe.dataset.skill) <= maxSkill
            && (!facility.value || recipe.dataset.facility === facility.value);
          recipe.hidden = !matches;
          if (matches) groupCount++;
        }
        element.hidden = groupCount === 0;
        specCount += groupCount;
      }
      spec.empty.hidden = specCount > 0;
      visibleCount += specCount;
    }

    status.textContent = '显示 ' + visibleCount + ' 条专精推荐';

    const url = new URL(location.href);
    for (const field of [level, skill, facility]) {
      if (field.value) url.searchParams.set(field.name, field.value);
      else url.searchParams.delete(field.name);
    }
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }

  filters.addEventListener('input', applyFilters);
  filters.addEventListener('submit', event => event.preventDefault());
  // Native form reset finishes after the reset event; read the cleared fields afterward.
  filters.addEventListener('reset', () => setTimeout(applyFilters, 0));
  filters.hidden = false;
  status.hidden = false;
  applyFilters();
}
