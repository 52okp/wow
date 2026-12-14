const zoomLevels = [1, 1.5, 2, 2.5, 3];

export function setupTaskMapZoom(root) {
  const dialog = root.querySelector('[data-task-map-dialog]');
  if (typeof dialog?.showModal !== 'function') return;

  const title = dialog.querySelector('[data-task-map-title]');
  const viewport = dialog.querySelector('[data-task-map-scroll]');
  const scaleLabel = dialog.querySelector('[data-task-map-scale]');
  const controls = [...dialog.querySelectorAll('[data-task-map-zoom]')];
  let level = 0;

  function setLevel(value, focusPoint) {
    level = value;
    const percent = zoomLevels[level] * 100 + '%';
    viewport.style.setProperty('--task-map-width', percent);
    scaleLabel.textContent = percent;
    for (const button of controls) {
      const direction = button.dataset.taskMapZoom;
      button.disabled = direction === 'in' ? level === zoomLevels.length - 1 : level === 0;
    }
    if (focusPoint) {
      const image = viewport.firstElementChild;
      viewport.scrollTo({
        left: focusPoint.x * image.offsetWidth - viewport.clientWidth / 2,
        top: focusPoint.y * image.offsetHeight - viewport.clientHeight / 2,
      });
    }
  }

  function open(source) {
    if (dialog.open) return;
    const map = source.cloneNode(true);
    map.removeAttribute('data-task-map-source');
    map.setAttribute('data-task-map-expanded', '');
    for (const pin of map.querySelectorAll('button[data-quest-pin]')) {
      const marker = document.createElement('span');
      for (const { name, value } of pin.attributes) {
        if (!['type', 'data-quest-pin', 'aria-pressed', 'aria-label'].includes(name)) marker.setAttribute(name, value);
      }
      marker.textContent = pin.textContent;
      marker.setAttribute('aria-hidden', 'true');
      if (pin.getAttribute('aria-pressed') === 'true') marker.setAttribute('data-task-map-active-pin', '');
      pin.replaceWith(marker);
    }
    const image = map.querySelector('img');
    image.loading = 'eager';
    image.style.removeProperty('cursor');
    viewport.replaceChildren(map);
    title.textContent = image.alt;
    dialog.showModal();
    const pin = map.querySelector('[data-task-map-active-pin]') ?? map.querySelector('[data-task-map-marker]');
    const focusPoint = pin && { x: parseFloat(pin.style.left) / 100, y: parseFloat(pin.style.top) / 100 };
    setLevel(0, focusPoint);
  }

  for (const button of controls) {
    button.addEventListener('click', () => {
      const map = viewport.firstElementChild;
      if (!map) return;
      const focusPoint = {
        x: (viewport.scrollLeft + viewport.clientWidth / 2) / map.offsetWidth,
        y: (viewport.scrollTop + viewport.clientHeight / 2) / map.offsetHeight,
      };
      const direction = button.dataset.taskMapZoom;
      const next = direction === 'fit' ? 0 : level + (direction === 'in' ? 1 : -1);
      if (next >= 0 && next < zoomLevels.length) setLevel(next, focusPoint);
    });
  }

  for (const panel of root.querySelectorAll('[data-task-map]')) {
    const source = panel.querySelector('[data-task-map-source]');
    const trigger = panel.querySelector('[data-task-map-open]');
    if (!source || !trigger) continue;
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', dialog.id);
    trigger.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      open(source);
    });
    const image = source.querySelector('img');
    image.style.cursor = 'zoom-in';
    image.addEventListener('click', () => {
      trigger.focus({ preventScroll: true });
      open(source);
    });
  }
  dialog.addEventListener('close', () => viewport.replaceChildren());
}

document.querySelectorAll('[data-quest-guide], [data-sleeping-bag-guide]').forEach(setupTaskMapZoom);
