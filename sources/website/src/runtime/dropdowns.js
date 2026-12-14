const dropdowns = new WeakMap();
let nextId = 0;

// Keep the visible control in sync when a page restores a value from its own state.
export function setDropdownValue(select, value) {
  select.value = value;
  dropdowns.get(select)?.sync();
}

function createDropdown(select) {
  const labels = Array.from(select.labels);
  const labelText = labels.map(label => {
    const copy = label.cloneNode(true);
    copy.querySelectorAll('select, button, [popover]').forEach(element => element.remove());
    return copy.textContent.trim();
  }).filter(Boolean).join(' ');
  const namedBy = (select.getAttribute('aria-labelledby') ?? '').split(/\s+/)
    .map(id => document.getElementById(id)?.textContent.trim()).filter(Boolean).join(' ');
  const name = namedBy || select.getAttribute('aria-label') || labelText || select.title || select.name || '选择选项';
  const prefix = 'site-dropdown-' + ++nextId;
  const trigger = document.createElement('button');
  trigger.id = prefix + '-trigger';
  trigger.type = 'button';
  trigger.className = 'select dropdown-trigger';
  trigger.tabIndex = select.tabIndex;
  trigger.setAttribute('role', 'combobox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-haspopup', 'listbox');
  const value = document.createElement('span');
  trigger.append(value);

  const menu = document.createElement('div');
  menu.id = prefix + '-options';
  menu.className = 'dropdown-menu';
  menu.popover = 'auto';
  menu.setAttribute('role', 'listbox');
  menu.setAttribute('aria-label', name);
  trigger.setAttribute('aria-controls', menu.id);
  trigger.setAttribute('popovertarget', menu.id);

  const scroll = document.createElement('div');
  scroll.className = 'dropdown-scroll';
  scroll.setAttribute('role', 'presentation');
  menu.append(scroll);

  select.after(trigger);
  // Keep option clicks outside wrapping labels so they do not reopen the trigger.
  (select.closest('label') ?? trigger).after(menu);
  select.dataset.dropdownNative = '';
  const labelTargets = labels.map(label => label.getAttribute('for'));
  labels.forEach(label => { label.htmlFor = trigger.id; });

  let options = [];
  let optionSignature;
  let cleanup;
  let previousActive;
  let active = 0;
  let typed = '';
  let lastTyped = 0;
  const isOpen = () => menu.matches(':popover-open');
  const optionEnabled = index => options[index]?.getAttribute('aria-disabled') === 'false';

  function sync() {
    const selected = select.selectedOptions[0];
    const text = selected?.label ?? select.options[0]?.label ?? '';
    value.textContent = text;
    trigger.setAttribute('aria-label', text ? name + ' ' + text : name);
    trigger.disabled = select.matches(':disabled') || !options.some((_, index) => optionEnabled(index));
    trigger.hidden = select.hidden;
    if (select.required) trigger.setAttribute('aria-required', 'true');
    else trigger.removeAttribute('aria-required');
    if (select.validity.valid) trigger.removeAttribute('aria-invalid');
    if ((trigger.disabled || trigger.hidden) && isOpen()) menu.hidePopover();
    options.forEach((row, index) => row.setAttribute('aria-selected', String(index === select.selectedIndex)));
  }

  function refresh() {
    const items = Array.from(select.options, option => [
      option.label, option.disabled || option.closest('optgroup')?.disabled || false,
    ]);
    const signature = JSON.stringify(items);
    if (signature !== optionSignature) {
      optionSignature = signature;
      options = items.map(([label, disabled], index) => {
        const row = document.createElement('div');
        row.id = prefix + '-' + index;
        row.className = 'dropdown-option';
        row.setAttribute('role', 'option');
        row.setAttribute('aria-disabled', String(disabled));
        row.textContent = label;
        row.addEventListener('click', () => choose(index));
        return row;
      });
      scroll.replaceChildren(...options);
      if (isOpen()) highlight(select.selectedIndex);
    }
    sync();
  }

  function revealActive() {
    if (!previousActive) return;
    const view = scroll.getBoundingClientRect();
    const option = previousActive.getBoundingClientRect();
    if (option.top < view.top) scroll.scrollTop += option.top - view.top;
    else if (option.bottom > view.bottom) scroll.scrollTop += option.bottom - view.bottom;
  }

  function highlight(index) {
    active = optionEnabled(index) ? index : options.findIndex((_, position) => optionEnabled(position));
    previousActive?.removeAttribute('data-active');
    previousActive = options[active];
    if (!previousActive) {
      trigger.removeAttribute('aria-activedescendant');
      return;
    }
    previousActive.dataset.active = '';
    trigger.setAttribute('aria-activedescendant', previousActive.id);
    if (menu.style.visibility !== 'hidden') revealActive();
  }

  function choose(index) {
    if (!optionEnabled(index)) return;
    if (select.selectedIndex !== index) {
      select.selectedIndex = index;
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (isOpen()) menu.hidePopover();
    trigger.focus({ preventScroll: true });
  }

  async function startPositioning() {
    const { autoUpdate, computePosition, flip, offset, shift, size } = await import('@floating-ui/dom');
    if (!isOpen() || cleanup) return;
    cleanup = autoUpdate(trigger, menu, async () => {
      try {
        const { x, y } = await computePosition(trigger, menu, {
          strategy: 'fixed',
          placement: 'bottom-start',
          middleware: [
            offset(5), flip({ padding: 8 }), shift({ padding: 8 }),
            size({
              padding: 8,
              apply({ availableHeight, rects }) {
                menu.style.width = rects.reference.width + 'px';
                menu.style.maxHeight = Math.min(378, Math.max(0, availableHeight)) + 'px';
              },
            }),
          ],
        });
        if (!isOpen()) return;
        menu.style.left = x + 'px';
        menu.style.top = y + 'px';
        if (menu.style.visibility === 'hidden') revealActive();
        menu.style.visibility = '';
      } catch {
        if (isOpen()) menu.hidePopover();
      }
    });
  }

  menu.addEventListener('beforetoggle', event => {
    if (event.newState === 'open') menu.style.visibility = 'hidden';
  });
  menu.addEventListener('toggle', () => {
    const open = isOpen();
    trigger.setAttribute('aria-expanded', String(open));
    cleanup?.();
    cleanup = undefined;
    if (open) {
      highlight(select.selectedIndex);
      void startPositioning().catch(() => { if (isOpen()) menu.hidePopover(); });
    } else {
      previousActive?.removeAttribute('data-active');
      trigger.removeAttribute('aria-activedescendant');
    }
  });

  trigger.addEventListener('keydown', event => {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const open = isOpen();
    const { key } = event;
    if (key === 'Escape' || key === 'Tab') {
      if (open) menu.hidePopover();
      if (open && key === 'Escape') event.preventDefault();
      return;
    }
    if (open && (key === 'Enter' || key === ' ')) {
      event.preventDefault();
      choose(active);
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) {
      event.preventDefault();
      const indices = options.map((_, index) => index).filter(optionEnabled);
      const current = Math.max(0, indices.indexOf(open ? active : select.selectedIndex));
      const target = key === 'Home' ? indices[0] : key === 'End' ? indices[indices.length - 1]
        : indices[Math.max(0, Math.min(indices.length - 1, current + (key === 'ArrowDown' ? 1 : -1)))];
      if (open) highlight(target);
      else {
        menu.showPopover({ source: trigger });
        menu.addEventListener('toggle', () => { if (isOpen()) highlight(target); }, { once: true });
      }
      return;
    }
    if (key.length === 1 && key !== ' ') {
      const now = Date.now();
      typed = (now - lastTyped < 650 ? typed : '') + key.toLowerCase();
      lastTyped = now;
      const index = options.findIndex((row, index) => optionEnabled(index) && row.textContent.toLowerCase().startsWith(typed));
      if (index < 0) return;
      event.preventDefault();
      if (open) highlight(index);
      else choose(index);
    }
  });

  const invalid = event => {
    event.preventDefault();
    trigger.setAttribute('aria-invalid', 'true');
    trigger.focus();
  };
  select.addEventListener('change', sync);
  select.addEventListener('invalid', invalid);
  refresh();
  return {
    sync,
    refresh,
    remove() {
      cleanup?.();
      select.removeEventListener('change', sync);
      select.removeEventListener('invalid', invalid);
      delete select.dataset.dropdownNative;
      labels.forEach((label, index) => {
        if (label.htmlFor !== trigger.id) return;
        const target = labelTargets[index];
        if (target === null) label.removeAttribute('for');
        else label.setAttribute('for', target);
      });
      trigger.remove();
      menu.remove();
    },
  };
}

function visitSelects(node, visit) {
  if (!(node instanceof Element)) return;
  if (node instanceof HTMLSelectElement) visit(node);
  else node.querySelectorAll('select').forEach(visit);
}

function refreshSelect(select) {
  const dropdown = dropdowns.get(select);
  if (!select.isConnected || select.multiple || select.size > 1) {
    dropdown?.remove();
    dropdowns.delete(select);
    return;
  }
  if (select.closest('astro-island[ssr]')) return;
  if (dropdown) dropdown.refresh();
  else if (select.options.length) dropdowns.set(select, createDropdown(select));
}

if (typeof document !== 'undefined' && typeof HTMLElement.prototype.showPopover === 'function') {
  visitSelects(document.body, refreshSelect);
  const observer = new MutationObserver(records => {
    const changed = new Set();
    const mark = select => changed.add(select);
    for (const record of records) {
      const element = record.target instanceof Element ? record.target : record.target.parentElement;
      const select = element?.closest('select');
      if (select) changed.add(select);
      if (record.type === 'childList') {
        record.addedNodes.forEach(node => visitSelects(node, mark));
        record.removedNodes.forEach(node => visitSelects(node, mark));
      } else if (record.type === 'attributes' && element?.matches('astro-island, fieldset')) {
        visitSelects(element, mark);
      }
    }
    changed.forEach(refreshSelect);
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['disabled', 'hidden', 'label', 'multiple', 'required', 'selected', 'size', 'ssr', 'value'],
  });
  document.addEventListener('reset', event => {
    if (event.target instanceof HTMLFormElement) {
      queueMicrotask(() => {
        for (const select of event.target.elements) dropdowns.get(select)?.sync();
      });
    }
  });
}
