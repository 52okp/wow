import { setDropdownValue } from './dropdowns.js';
import { classFor } from './talent-assets.js';

import {
  addProblems, currentBuild, decreaseRank, emptyPlan, increaseRank, loadSnapshot,
  levelingGuideSteps, parseShare, prepareSnapshot, rankAt, recommendedPlan,
  shareUrl, summarize, validatePlan,
} from './model.js';
import { createTrees, element, icon, updateTrees } from './tree-view.js';

const $ = id => document.getElementById(id);
const ui = {
  calculator: $('calculator'),
  classList: $('class-list'),
  classSelect: $('class-select'),
  mobileClassIcon: $('mobile-class-icon'),
  level: $('level-select'),
  remaining: $('remaining-points'),
  budget: $('budget-points'),
  overflow: $('overflow-note'),
  totals: $('tree-totals'),
  tabs: $('tree-tabs'),
  recommendations: $('recommendations'),
  recommendationOptions: $('recommendation-options'),
  recommendationMeta: $('recommendation-meta'),
  deck: $('tree-deck'),
  levelingGuide: $('leveling-guide'),
  levelingJump: $('leveling-jump'),
  levelingRouteName: $('leveling-route-name'),
  levelingCurrent: $('leveling-current-level'),
  levelingSteps: $('leveling-steps'),
  sharedNote: $('shared-note'),
  hint: $('talent-hint'),
  tooltip: $('talent-tooltip'),
  detailsDialog: $('talent-dialog'),
  resetDialog: $('reset-dialog'),
  copyDialog: $('copy-dialog'),
  add: $('add-point'),
  remove: $('remove-point'),
  undo: $('undo'),
  reset: $('reset'),
  feedback: $('feedback'),
};

const touchLayout = matchMedia('(max-width: 780px), (pointer: coarse)');
const wideLayout = matchMedia('(min-width: 1120px)');
const docked = () => wideLayout.matches && !touchLayout.matches;
const lastTree = new Map();
const localSessions = new Map();
let landingSnapshot;
let snapshot;
let viewRequest = 0;
let character;
let totals;
let sharedSession;
let resetSession;
let treeView;
let activeTree = 0;
let recommendationButtons = [];
let preferredRecommendation;
let displayedLevelingPreset;
let tooltipTalent;
let dialogTalent;
let feedbackTimer;

function clearFeedback() {
  clearTimeout(feedbackTimer);
  ui.feedback.textContent = '';
}

function notify(message, kind = 'info') {
  clearTimeout(feedbackTimer);
  ui.feedback.dataset.kind = kind;
  ui.feedback.textContent = message;
  feedbackTimer = setTimeout(() => { ui.feedback.textContent = ''; }, kind === 'error' ? 6500 : 3000);
}

function getStored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function setStored(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    notify('浏览器无法保存到本机，可以复制分享链接保留配点。', 'error');
  }
}

function selectionKey() {
  return 'wow-forever:class:' + snapshot.build;
}

function currentSession() {
  if (sharedSession?.build === snapshot.build && sharedSession.token === character.token) return sharedSession;

  const key = 'wow-forever:plan:' + snapshot.build + ':' + character.token;
  if (!localSessions.has(key)) {
    let plan = emptyPlan(snapshot);
    try {
      const stored = JSON.parse(getStored(key));
      if (!validatePlan(snapshot, character, stored)) plan = stored;
    } catch {
      // A damaged save does not stop the calculator from opening.
    }
    localSessions.set(key, { key, plan, history: [] });
  }
  return localSessions.get(key);
}

function commit(plan) {
  clearFeedback();
  const session = currentSession();
  session.history.push(session.plan);
  session.plan = plan;
  if (session.key) setStored(session.key, JSON.stringify(plan));
  renderPlan();
}

function undo() {
  const session = currentSession();
  if (session.history.length === 0) return;
  clearFeedback();
  session.plan = session.history.pop();
  if (session.key) setStored(session.key, JSON.stringify(session.plan));
  renderPlan();
}

function setSnapshot(next) {
  snapshot = next;
  ui.classList.replaceChildren(...snapshot.classes.map(entry => {
    const button = element('button', 'class-button');
    button.type = 'button';
    button.dataset.token = entry.token;
    button.style.setProperty('--class-color', entry.color);
    const emblem = element('span', 'class-icon');
    emblem.append(icon(entry.icon));
    button.append(emblem, element('span', '', entry.name));
    return button;
  }));
  ui.classSelect.replaceChildren(...snapshot.classes.map(entry => new Option(entry.name, entry.token)));
  ui.level.replaceChildren(...Array.from({ length: snapshot.maxLevel }, (_, index) => new Option(index + 1, index + 1)));
}

function setRecommendationOptions() {
  const presets = character.recommendations ?? [];
  const groups = [['max', '满级'], ['leveling', '练级']]
    .map(([type, label]) => ({ label, presets: presets.filter(preset => preset.group === type) }))
    .filter(group => group.presets.length > 0);

  recommendationButtons = [];
  preferredRecommendation = undefined;
  ui.recommendations.hidden = groups.length === 0;

  const sections = groups.map(({ label, presets }) => {
    const group = element('div', 'recommendation-group');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label + '方案');
    if (groups.length > 1) group.append(element('span', 'recommendation-group-label', label));

    const buttons = element('div', 'recommendation-buttons');
    for (const preset of presets) {
      const button = element('button', 'button recommendation-preset');
      button.type = 'button';
      button.dataset.preset = preset.id;
      button.title = '点击应用，可撤销';
      if (preset.group === 'leveling') button.setAttribute('aria-controls', 'leveling-guide');
      const detail = element('span', 'recommendation-detail');
      button.append(element('span', 'recommendation-name', preset.name), detail);

      const option = { preset, button, detail };
      button.addEventListener('click', () => applyRecommendation(option));
      recommendationButtons.push(option);
      buttons.append(button);
    }
    group.append(buttons);
    return group;
  });
  ui.recommendationOptions.replaceChildren(...sections);
}

// Options are recreated on class change. Manual edits only affect the match.
function prepareRecommendation(option, level) {
  const { preset, button, detail } = option;
  const proposed = recommendedPlan(snapshot, character, preset, level);
  const preview = proposed ? summarize(character, proposed) : null;
  option.level = level;
  option.spent = preview?.spent;
  option.plan = preview?.spent ? proposed : null;
  option.rowTotals = preview?.rowTotals ?? preset.split;
  option.entries = option.plan ? Object.entries(option.plan.ranks) : [];
  button.disabled = !proposed || (!option.plan && preset.group !== 'leveling');
  if (preset.group === 'leveling') {
    button.title = option.plan ? '应用方案并查看加点步骤，可撤销' : '查看练级步骤';
  }
  detail.textContent = [preset.role, option.rowTotals.join('/')].filter(Boolean).join(' · ');
}

function renderRecommendations(plan) {
  for (const option of recommendationButtons) {
    if (option.level !== plan.level) prepareRecommendation(option, plan.level);
    option.matches = Boolean(option.plan) && option.spent === totals.spent
      && option.entries.every(([id, rank]) => rankAt(plan, id) === rank);
  }

  const current = preferredRecommendation?.matches
    ? preferredRecommendation
    : recommendationButtons.find(option => option.matches);
  const displayed = preferredRecommendation ?? current;
  for (const option of recommendationButtons) {
    if (option.preset.group === 'leveling') option.button.setAttribute('aria-expanded', String(option === displayed));
    if (option === current) option.button.setAttribute('aria-current', 'true');
    else option.button.removeAttribute('aria-current');
  }

  const points = snapshot.budgets[plan.level];
  let message = '';
  if (!points) message = snapshot.budgets.findIndex(budget => budget > 0) + ' 级起可加点';
  else if (plan.level < snapshot.maxLevel) message = '按 ' + plan.level + ' 级分配 ' + points + ' 点';
  ui.recommendationMeta.textContent = message;
  ui.recommendationMeta.hidden = !message;
  return displayed?.preset;
}

function renderLevelingGuide(level, preset) {
  const visible = preset?.group === 'leveling';
  ui.levelingGuide.hidden = !visible;
  ui.levelingJump.hidden = !visible;
  if (!visible) return;

  if (preset !== displayedLevelingPreset) {
    displayedLevelingPreset = preset;
    ui.levelingRouteName.textContent = preset.name + ' · ' + preset.split.join('/');
    const steps = levelingGuideSteps(snapshot, character, preset);
    ui.levelingSteps.replaceChildren(...steps.map(({ talent, fromLevel, throughLevel, rank, points }) => {
      const row = element('tr');
      row.dataset.fromLevel = fromLevel;
      row.dataset.throughLevel = throughLevel;

      const levels = fromLevel === throughLevel ? fromLevel : fromLevel + '–' + throughLevel;
      const range = element('th', '', levels);
      range.scope = 'row';
      const tree = element('td', '', character.trees[talent.tree].name);
      const name = element('td');
      const talentLabel = element('div', 'leveling-talent');
      const talentIcon = element('span', 'leveling-icon');
      talentIcon.append(icon(talent.icon));
      talentLabel.append(talentIcon, element('span', '', talent.name));
      name.append(talentLabel);

      const target = element('td', 'leveling-target', rank + '/' + talent.maxRank);
      target.title = '本段投入 ' + points + ' 点';
      row.append(range, tree, name, target);
      return row;
    }));
  }

  ui.levelingCurrent.textContent = '当前 ' + level + ' 级';
  for (const row of ui.levelingSteps.rows) {
    const isCurrent = level >= Number(row.dataset.fromLevel) && level <= Number(row.dataset.throughLevel);
    if (isCurrent) row.setAttribute('aria-current', 'step');
    else row.removeAttribute('aria-current');
  }
}

function applyRecommendation(option) {
  if (option.button.disabled) return;
  closeDetails();
  preferredRecommendation = option;
  if (!option.plan || option.matches) {
    renderPlan();
    return;
  }
  selectTree(option.rowTotals.indexOf(Math.max(...option.rowTotals)));
  commit(option.plan);
}

async function selectClass(token, remember = false) {
  const request = ++viewRequest;
  const source = snapshot;
  const entry = source.classByToken.get(token);
  if (!entry) return;
  if (character && character.token !== token && !entry.talents) notify('正在读取' + entry.name + '天赋…');

  try {
    const next = await classFor(source, token);
    if (request === viewRequest) showClass(next, remember);
  } catch (error) {
    if (request !== viewRequest) return;
    if (!character) throw error;
    setDropdownValue(ui.classSelect, character.token);
    notify('职业天赋数据加载失败。已保留当前方案。', 'error');
  }
}

function showClass(next, remember = false) {
  const { token } = next;
  clearFeedback();
  if (remember) setStored(selectionKey(), token);

  const changed = next !== character;
  character = next;
  hideTooltip();
  closeDetails();
  if (changed) {
    activeTree = lastTree.get(token) ?? 0;
    setDropdownValue(ui.classSelect, token);
    for (const button of ui.classList.children) {
      button.setAttribute('aria-pressed', String(button.dataset.token === token));
    }
    ui.mobileClassIcon.style.setProperty('--class-color', character.color);
    ui.mobileClassIcon.replaceChildren(icon(character.icon));

    treeView?.disconnect();
    treeView = createTrees(ui.deck, character, snapshot.grid);
    ui.totals.replaceChildren(...character.trees.map(tree => {
      const item = element('li');
      item.append(element('span', '', tree.name), element('strong', '', 0));
      return item;
    }));
    ui.tabs.replaceChildren(...character.trees.map(tree => {
      const tab = element('button', 'tree-tab');
      tab.type = 'button';
      tab.id = 'tree-tab-' + tree.index;
      tab.dataset.tree = tree.index;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', treeView.panels[tree.index].id);
      tab.append(element('span', '', tree.name), element('span', 'tab-points', 0));
      return tab;
    }));
    setRecommendationOptions();
  }
  selectTree(activeTree);
  renderPlan();
}

function selectTree(index, focus = false) {
  closeDetails();
  activeTree = index;
  lastTree.set(character.token, index);
  hideTooltip();
  for (const [position, tab] of Array.from(ui.tabs.children).entries()) {
    const active = position === index;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    treeView.panels[position].classList.toggle('is-current', active);
  }
  if (focus) ui.tabs.children[index].focus();
}

function renderPlan() {
  const session = currentSession();
  const { plan } = session;
  totals = summarize(character, plan);
  const budget = snapshot.budgets[plan.level];
  const remaining = budget - totals.spent;
  if (ui.level.value !== String(plan.level)) setDropdownValue(ui.level, plan.level);
  ui.remaining.textContent = remaining;
  ui.budget.textContent = budget;
  ui.remaining.closest('.budget-control').classList.toggle('is-over', remaining < 0);
  ui.overflow.hidden = remaining >= 0;
  ui.overflow.textContent = remaining < 0 ? '当前等级超出预算，请退回 ' + Math.abs(remaining) + ' 点。' : '';

  for (const [index, total] of totals.rowTotals.entries()) {
    ui.totals.children[index].lastElementChild.textContent = total;
    ui.tabs.children[index].lastElementChild.textContent = total;
    ui.tabs.children[index].setAttribute('aria-label', character.trees[index].name + '，已投入 ' + total + ' 点');
  }
  ui.undo.disabled = session.history.length === 0;
  ui.reset.disabled = totals.spent === 0;
  ui.sharedNote.hidden = session !== sharedSession;
  const preset = renderRecommendations(plan);
  renderLevelingGuide(plan.level, preset);
  updateTrees(treeView, snapshot, character, plan, totals);
  if (tooltipTalent) showTooltip(tooltipTalent);
  if (ui.detailsDialog.open && dialogTalent) renderDetails(dialogTalent);
}

function adjust(talent, delta) {
  const { plan } = currentSession();
  if (delta > 0) {
    const problems = addProblems(snapshot, character, plan, talent, totals);
    if (problems.length > 0) {
      notify(problems.join('。') + '。', 'error');
      return;
    }
    commit(increaseRank(plan, talent));
    return;
  }

  const result = decreaseRank(character, plan, talent);
  if (result.problem) {
    notify(result.problem + '。', 'error');
    return;
  }
  commit(result.plan);
}

function effect(label, description, fallback = false) {
  const section = element('section', 'effect');
  const body = element('p', '', description);
  if (fallback) body.lang = 'en';
  section.append(element('h3', '', fallback ? label + ' · 英文原文' : label), body);
  return section;
}

function talentInfo(talent, plan, showRemoval = false) {
  const fragment = document.createDocumentFragment();
  const rank = rankAt(plan, talent.id);
  const localizedEffect = (label, level) => effect(
    label + ' · ' + level + ' 级',
    talent.ranks[level - 1],
    talent.fallbackRanks?.includes(level),
  );
  if (rank > 0) fragment.append(localizedEffect('当前效果', rank));
  else fragment.append(effect('当前效果', '尚未投入点数。'));
  if (rank < talent.maxRank) fragment.append(localizedEffect('下一级效果', rank + 1));

  const problems = addProblems(snapshot, character, plan, talent, totals);
  const removal = rank > 0 ? decreaseRank(character, plan, talent) : { problem: '这个天赋还没有投入点数' };
  const status = problems.length ? problems.join('。') + '。' : '可投入 1 点。';
  const detail = element('p', 'talent-status', status);
  detail.classList.toggle('is-blocked', problems.length > 0 && rank !== talent.maxRank);
  fragment.append(detail);
  if (showRemoval && rank > 0 && removal.problem) {
    fragment.append(element('p', 'talent-status is-blocked', removal.problem + '。'));
  }
  return { fragment, problems, removal };
}

function positionTooltip() {
  if (!tooltipTalent || docked()) return;
  const button = treeView.talents.get(tooltipTalent.id)?.button;
  if (!button?.getClientRects().length) {
    hideTooltip();
    return;
  }
  const target = button.getBoundingClientRect();
  if (target.bottom < 0 || target.top > innerHeight) {
    hideTooltip();
    return;
  }
  const { offsetWidth, offsetHeight } = ui.tooltip;
  const gap = 12;
  const side = target.right + gap + offsetWidth <= innerWidth - 8
    ? target.right + gap
    : target.left - gap - offsetWidth;
  ui.tooltip.style.left = Math.max(8, Math.min(side, innerWidth - offsetWidth - 8)) + 'px';
  ui.tooltip.style.top = Math.max(8, Math.min(target.top - 6, innerHeight - offsetHeight - 8)) + 'px';
}

function showTooltip(talent) {
  if (touchLayout.matches || ui.detailsDialog.open || ui.resetDialog.open || ui.copyDialog.open) return;
  if (tooltipTalent?.id !== talent.id) hideTooltip();
  tooltipTalent = talent;
  const { plan } = currentSession();
  const heading = element('div', 'tooltip-heading');
  heading.append(element('strong', '', talent.name), element('span', '', rankAt(plan, talent.id) + '/' + talent.maxRank + ' 级'));
  ui.tooltip.replaceChildren(heading, talentInfo(talent, plan, true).fragment);
  ui.hint.hidden = true;
  ui.tooltip.hidden = false;
  treeView.talents.get(talent.id).button.setAttribute('aria-describedby', ui.tooltip.id);
  positionTooltip();
}

function hideTooltip() {
  if (!tooltipTalent) return;
  treeView.talents.get(tooltipTalent.id)?.button.removeAttribute('aria-describedby');
  tooltipTalent = undefined;
  ui.tooltip.hidden = true;
  ui.hint.hidden = false;
}

function renderDetails(talent) {
  const { plan } = currentSession();
  $('talent-title').textContent = talent.name;
  $('talent-rank').textContent = character.trees[talent.tree].name + ' · ' + rankAt(plan, talent.id) + '/' + talent.maxRank + ' 级';
  if (ui.calculator.classList.contains('reading-talent')) $('talent-rank').textContent += '　剩余 ' + ui.remaining.textContent + ' 点';
  const { fragment, problems, removal } = talentInfo(talent, plan, true);
  $('talent-details').replaceChildren(fragment);
  ui.add.disabled = problems.length > 0;
  ui.remove.disabled = Boolean(removal.problem);
}

function clearDetails() {
  if (dialogTalent) treeView.talents.get(dialogTalent.id)?.button.classList.remove('is-inspected');
  dialogTalent = undefined;
  ui.calculator.classList.remove('reading-talent');
  ui.detailsDialog.classList.remove('is-sheet');
}

function closeDetails() {
  if (ui.detailsDialog.open) ui.detailsDialog.close();
  if (dialogTalent) clearDetails();
}

function revealTalent(button) {
  const edge = ui.detailsDialog.getBoundingClientRect().top - 12;
  const deck = ui.deck.getBoundingClientRect();
  const target = button.getBoundingClientRect();
  // Keep all seven rows visible where possible, otherwise prioritize the selected row.
  const bottom = deck.height <= edge - 10 ? deck.bottom : Math.max(deck.top + edge - 10, target.bottom);
  if (bottom > edge) {
    window.scrollBy({ top: bottom - edge, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
}

function openDetails(talent, sheet) {
  hideTooltip();
  if (dialogTalent) treeView.talents.get(dialogTalent.id).button.classList.remove('is-inspected');
  if (ui.detailsDialog.open && !sheet) closeDetails();
  dialogTalent = talent;
  const button = treeView.talents.get(talent.id).button;
  button.classList.add('is-inspected');
  ui.calculator.classList.toggle('reading-talent', sheet);
  ui.detailsDialog.classList.toggle('is-sheet', sheet);
  $('talent-dialog-icon').replaceChildren(icon(talent.icon));
  renderDetails(talent);
  $('talent-details').scrollTop = 0;
  if (!sheet) {
    ui.detailsDialog.showModal();
    return;
  }
  if (!ui.detailsDialog.open) ui.detailsDialog.show();
  revealTalent(button);
}

function talentFrom(target) {
  const button = target instanceof Element ? target.closest('.talent') : null;
  return button && character.nodes.get(Number(button.dataset.id));
}

async function copyPlan() {
  closeDetails();
  hideTooltip();
  const url = shareUrl(location.href, snapshot.build, character.token, currentSession().plan);
  try {
    await navigator.clipboard.writeText(url);
    notify('分享链接已复制。');
    return;
  } catch {
    const input = $('share-url');
    input.value = url;
    if (!ui.copyDialog.open) ui.copyDialog.showModal();
    input.focus();
    input.select();
    let copied = false;
    try {
      copied = document.execCommand('copy');
    } catch {
      // The selected URL remains available for manual copying.
    }
    if (copied) {
      ui.copyDialog.close();
      notify('分享链接已复制。');
    }
  }
}

async function openAddress() {
  const request = ++viewRequest;
  const hash = location.hash;
  const superseded = () => request !== viewRequest || hash !== location.hash;
  const incoming = parseShare(hash);
  if (!incoming) {
    if (sharedSession && character) {
      sharedSession = undefined;
      showClass(character);
    }
    return '';
  }
  if (incoming.error) return incoming.error;

  try {
    let source = snapshot;
    if (incoming.build !== source.build) {
      source = incoming.build === landingSnapshot.build ? landingSnapshot : await loadSnapshot(incoming.build);
    }
    const imported = await classFor(source, incoming.token);
    if (superseded()) return '';
    const problem = imported ? validatePlan(source, imported, incoming.plan) : '未知的职业';
    if (problem) return problem;

    if (source !== snapshot) setSnapshot(source);
    sharedSession = { ...incoming, history: [] };
    showClass(imported);
    return '';
  } catch {
    return superseded() ? '' : '分享链接的数据加载失败';
  }
}

ui.classList.addEventListener('click', event => {
  const token = event.target.closest('button')?.dataset.token;
  if (token) selectClass(token, true);
});
ui.classSelect.addEventListener('change', () => selectClass(ui.classSelect.value, true));
ui.level.addEventListener('change', () => {
  closeDetails();
  const { plan } = currentSession();
  const level = Number(ui.level.value);
  if (level !== plan.level) commit({ ...plan, level });
});
ui.levelingJump.addEventListener('click', () => {
  closeDetails();
  ui.levelingGuide.scrollIntoView({ block: 'start' });
  ui.levelingGuide.focus({ preventScroll: true });
});
ui.undo.addEventListener('click', undo);
ui.reset.addEventListener('click', () => {
  closeDetails();
  hideTooltip();
  resetSession = currentSession();
  $('reset-message').textContent = '清空' + character.name + '三个专精的配点，保留当前角色等级。';
  ui.resetDialog.returnValue = '';
  ui.resetDialog.showModal();
});
ui.resetDialog.addEventListener('close', () => {
  if (ui.resetDialog.returnValue !== 'reset' || resetSession !== currentSession()) return;
  commit({ ...resetSession.plan, ranks: {} });
});
$('share').addEventListener('click', copyPlan);
$('return-local').addEventListener('click', () => {
  viewRequest++;
  sharedSession = undefined;
  const url = new URL(location.href);
  url.hash = '';
  history.replaceState(history.state, '', url);
  showClass(character);
});

ui.tabs.addEventListener('click', event => {
  const index = event.target.closest('[data-tree]')?.dataset.tree;
  if (index !== undefined) selectTree(Number(index));
});
ui.tabs.addEventListener('keydown', event => {
  const last = ui.tabs.children.length - 1;
  let destination;
  if (event.key === 'ArrowRight') destination = activeTree === last ? 0 : activeTree + 1;
  if (event.key === 'ArrowLeft') destination = activeTree === 0 ? last : activeTree - 1;
  if (event.key === 'Home') destination = 0;
  if (event.key === 'End') destination = last;
  if (destination === undefined) return;
  event.preventDefault();
  selectTree(destination, true);
});

ui.deck.addEventListener('click', event => {
  const talent = talentFrom(event.target);
  if (!talent) return;
  const sheet = touchLayout.matches || event.pointerType === 'touch';
  if (sheet || event.detail === 0) openDetails(talent, sheet);
  else {
    closeDetails();
    adjust(talent, 1);
  }
});
ui.deck.addEventListener('contextmenu', event => {
  const talent = talentFrom(event.target);
  if (!talent || touchLayout.matches) return;
  event.preventDefault();
  adjust(talent, -1);
});
ui.deck.addEventListener('pointerover', event => {
  const talent = talentFrom(event.target);
  if (talent && event.pointerType !== 'touch') showTooltip(talent);
});
ui.deck.addEventListener('pointerout', event => {
  if (!docked() && talentFrom(event.target) === tooltipTalent && talentFrom(event.relatedTarget) !== tooltipTalent) hideTooltip();
});
ui.deck.addEventListener('focusin', event => {
  const talent = talentFrom(event.target);
  if (talent && event.target.matches(CSS.supports('selector(:focus-visible)') ? ':focus-visible' : ':focus')) showTooltip(talent);
});
ui.deck.addEventListener('focusout', event => {
  if (!docked() && talentFrom(event.target) === tooltipTalent) hideTooltip();
});
window.addEventListener('resize', positionTooltip);
window.addEventListener('scroll', positionTooltip, { passive: true });
function layoutChanged() {
  hideTooltip();
  closeDetails();
  ui.calculator.classList.toggle('has-reader', docked());
}
layoutChanged();
for (const media of [touchLayout, wideLayout]) {
  if (media.addEventListener) media.addEventListener('change', layoutChanged);
  else media.addListener(layoutChanged);
}
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  hideTooltip();
  if (ui.detailsDialog.classList.contains('is-sheet')) closeDetails();
});

ui.add.addEventListener('click', () => adjust(dialogTalent, 1));
ui.remove.addEventListener('click', () => adjust(dialogTalent, -1));
$('close-talent').addEventListener('click', closeDetails);
ui.detailsDialog.addEventListener('close', () => {
  // A queued close event can arrive after a different talent was opened.
  if (!ui.detailsDialog.open && dialogTalent) clearDetails();
});
$('retry').onclick = () => location.reload();

function showAddressProblem(problem) {
  if (problem) notify(problem + '。已保留当前方案。', 'error');
}

async function openAddressWithFeedback() {
  showAddressProblem(await openAddress());
}

async function start() {
  try {
    const catalog = $('talent-catalog');
    landingSnapshot = catalog ? prepareSnapshot(JSON.parse(catalog.textContent)) : await loadSnapshot(currentBuild);
    if (landingSnapshot.build !== currentBuild) throw new Error('天赋数据版本不匹配。');
    setSnapshot(landingSnapshot);

    const problem = await openAddress();
    if (!character) {
      const preferred = getStored(selectionKey());
      const requested = new URLSearchParams(location.search).get('class');
      const token = [requested, preferred].find(value => snapshot.classByToken.has(value));
      await selectClass(token ?? snapshot.classes[0].token);
    }
    showAddressProblem(problem);
    window.addEventListener('hashchange', openAddressWithFeedback);
    ui.calculator.hidden = false;
    $('load-status').hidden = true;
    $('retry').hidden = true;
  } catch {
    const status = $('load-status');
    status.dataset.failed = '';
    status.textContent = '天赋数据未能加载，请重新加载页面。';
    $('retry').hidden = false;
  }
}

start();
