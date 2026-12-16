import {json, resumeOnSwitch, t} from './language.mjs';
import {lessonWorkshopRoutes, serviceHref} from './service-routes.mjs';
import {createDiagram} from './diagram.js';
import {cycleAngle, formatNumber, gearLabels, measurementRows, measurementText, modelLabels} from './motion.js';

const elements = Object.fromEntries([...document.querySelectorAll('[id]')].map(element => [element.id, element]));
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const remembered = new Map();
const attempts = new Map();
elements['service-link'].href = serviceHref();
const sceneLabels = {chassis: t('ГАЗ-53А'), engine: t('Двигун ЗМЗ-53 у шасі'), gearbox: t('Коробка передач у шасі')};
const modelTabs = {...modelLabels, chassis: t('ГАЗ-53А')};
const gears = ['N', '1', '2', '3', '4', 'R'];

let lessonData, models, references, operations;
let mode, lesson, step, stepIndex, model, selectedPart, comparison, attempt;
let modeButtons, modelButtons, scene, viewerModule, diagram, viewRequest = 0;
let requestedView = '3d', frameRequest = 0, sceneUnavailable = false, focusMarker = false, cabin = false;

function create(tag, text, attributes = {}) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function button(label, action, attributes = {}) {
  const result = create('button', label, {type: 'button', ...attributes});
  result.addEventListener('click', action);
  return result;
}

function showMessage(message) {
  elements['stage-status'].hidden = !message;
  elements['stage-status'].textContent = message;
}

function announce(message) {
  elements.announcement.textContent = message;
}

function currentHash() {
  return `#${mode.id}/${lesson.id}/${step.id}`;
}

function setRoute(hash = location.hash) {
  const [modeId, lessonId, stepId] = hash.slice(1).split('/');
  const newMode = lessonData.modes.find(item => item.id === modeId) ?? lessonData.modes[0];
  const newLesson = newMode.lessons.find(item => item.id === lessonId) ?? newMode.lessons[0];
  setLesson(newMode, newLesson, newLesson.steps.findIndex(item => item.id === stepId), false);
}

function hasCompleted(item) {
  return Boolean(attempts.get(`${lesson.id}/${item.id}`)?.done);
}

function setLesson(newMode, newLesson, index = 0, replace = true) {
  mode = newMode;
  lesson = newLesson;
  for (const [id, control] of modeButtons) control.setAttribute('aria-pressed', id === mode.id);
  elements.lessons.replaceChildren(...mode.lessons.map(item => create('option', item.title, {value: item.id})));
  elements.lessons.value = lesson.id;
  elements['lesson-title'].textContent = lesson.title;
  elements['lesson-summary'].textContent = lesson.summary;
  const links = lessonWorkshopRoutes[lesson.id] ?? [];
  elements['lesson-practice'].replaceChildren(...links.map(({title, station, hash}) => create('a', title, {href: station ? `./service-bay.html#${station}` : serviceHref(hash)})));
  elements['lesson-practice'].hidden = !links.length;
  elements.steps.replaceChildren(...lesson.steps.map((item, index) => {
    const entry = create('li');
    entry.append(button(String(index + 1), () => setStep(index), {
      title: item.title,
      'aria-label': t("Крок {0}. {1}", index + 1, item.title),
    }));
    return entry;
  }));
  setStep(Math.max(index, 0), {replace});
}

function currentAction() {
  return attempt.actions[attempt.index];
}

function pendingEntry() {
  return attempt.entered ? null : currentAction()?.entry;
}

function guideModel() {
  return pendingEntry()?.model ?? currentAction()?.model ?? step.demo.state.model;
}

function guideTarget() {
  const action = currentAction();
  return pendingEntry()?.target ?? action?.targets?.[attempt.targetIndex] ?? '';
}

function startingAngle() {
  const action = currentAction();
  if (Number.isFinite(action?.angleFrom)) return action.angleFrom;
  if (step.demo.kind === 'cycle') return cycleAngle(step.demo.state, 0);
  return step.demo.state.angleDeg ?? 0;
}

function resetAttempt() {
  const actions = operations.lessons[lesson.id][step.id].actions;
  attempt = {actions, index: 0, targetIndex: 0, completed: [], entered: false, done: false, progress: 0, angle: 0};
  attempt.angle = startingAngle();
  attempts.set(`${lesson.id}/${step.id}`, attempt);
}

function setStep(index, {replace = true, focus = false} = {}) {
  stopMotion();
  cabin = false;
  stepIndex = index;
  step = lesson.steps[index];
  comparison = lesson.id === 'compression' && step.id === 'interpret'
    ? lesson.steps.find(item => item.id === 'crank-and-read').demo.state
    : null;
  attempt = attempts.get(`${lesson.id}/${step.id}`);
  if (!attempt) resetAttempt();
  remembered.set(mode.id, {lesson, index});
  if (replace && location.hash !== currentHash()) history.replaceState(null, '', currentHash());
  elements['step-count'].textContent = t("Крок {0} з {1}", index + 1, lesson.steps.length);
  elements['step-title'].textContent = step.title;
  elements.instruction.textContent = step.instruction;
  elements.observation.textContent = step.observation;
  elements.check.open = false;
  elements['check-text'].textContent = step.check;
  elements.sources.open = false;
  const citations = step.citations ?? [];
  elements.sources.hidden = citations.length === 0;
  elements['source-list'].replaceChildren(...citations.map(makeCitation));
  elements.previous.disabled = index === 0;
  elements.diagram.setAttribute('aria-label', t("Навчальна схема. {0}", step.title));
  elements['step-live'].hidden = false;
  elements.pagination.hidden = false;
  setModel(guideModel());
  announce(t("Крок {0} з {1}. {2}", index + 1, lesson.steps.length, step.title));
  verifyPractice();
  if (focus) {
    elements['step-title'].focus({preventScroll: true});
    if (window.innerWidth <= 940) elements.stage.scrollIntoView({block: 'nearest'});
  }
}

function makeCitation({sourceId, locator}) {
  const source = references.get(sourceId);
  const item = create('li');
  if (!source) return item;
  const title = [source.title, source.edition].filter(Boolean).join(' · ');
  if (source.number) item.append(document.createTextNode(`[${source.number}] `));
  const url = source.url ?? (typeof source.location === 'string' && /^https?:/.test(source.location) ? source.location : null);
  item.append(url ? create('a', title, {href: url, rel: 'noreferrer', target: '_blank'}) : document.createTextNode(title));
  if (locator) item.append(document.createTextNode(`, ${locator}`));
  return item;
}

function updateReadout() {
  const {kind, state} = step.demo;
  const authored = new Map();
  for (const {readout} of attempt.completed) {
    if (!readout) continue;
    if (!authored.has(readout.label)) authored.set(readout.label, new Map());
    for (const row of readout.rows) authored.get(readout.label).set(row.label, row);
  }
  const reading = comparison ?? state;
  const rows = attempt.done ? measurementRows(reading) : [];
  const fragment = document.createDocumentFragment();
  function appendRows(label, rows) {
    const table = create('table');
    table.append(create('caption', label));
    const body = create('tbody');
    for (const {label, value, unit} of rows) {
      const row = create('tr');
      row.append(create('th', label, {scope: 'row'}), create('td', measurementText(value, unit)));
      body.append(row);
    }
    table.append(body);
    fragment.append(table);
  }
  if (authored.size) {
    for (const [label, rows] of authored) appendRows(label, rows.values());
  } else if (rows.length) {
    appendRows(reading.label ?? t('Покази приладу'), rows);
    if (reading.dataType === 'training-example') fragment.append(create('p', t('Навчальний приклад.')));
  } else if (attempt.done && typeof state.readout === 'string') {
    fragment.append(create('p', state.readout));
  } else if (attempt.done && kind === 'gear' && state.ratio !== null && state.ratio !== undefined) {
    fragment.append(create('p', t("{0}. Передавальне число {1}.", gearLabels[state.gear], formatNumber.format(Math.abs(state.ratio)))));
  }
  elements.readout.hidden = !fragment.childNodes.length;
  elements.readout.replaceChildren(fragment);
  elements.result.hidden = !attempt.done && !authored.size;
  elements.observation.hidden = !attempt.done;
  elements.check.hidden = !attempt.done;
}

function modelParts() {
  return models[model]?.parts ?? [];
}

function labelForPart(id) {
  return modelParts().find(part => part.id === id)?.label ?? scene?.partLabel(id);
}

function setModel(id) {
  const changed = model !== id;
  model = id;
  for (const [candidate, control] of modelButtons) control.setAttribute('aria-pressed', id === candidate);
  const parts = modelParts();
  const context = parts.filter(part => step.partIds.includes(part.id));
  const other = parts.filter(part => !step.partIds.includes(part.id));
  const options = [create('option', t('Оглянути деталі'), {value: ''})];
  for (const [name, group] of [[t('Деталі кроку'), context], [t('Інші деталі'), other]]) {
    if (!group.length) continue;
    const list = create('optgroup', undefined, {label: name});
    list.append(...group.map(part => create('option', part.label, {value: part.id})));
    options.push(list);
  }
  elements.part.replaceChildren(...options);
  selectPart('', false);
  renderGuide();
  if (requestedView === '3d' && (changed || scene?.model !== id)) void show3D();
}

function selectPart(id, userSelected = true) {
  selectedPart = id;
  elements.part.value = id;
  const part = modelParts().find(item => item.id === id);
  const matchingLesson = part && mode.lessons.find(item => item !== lesson && item.steps.some(item => item.partIds.includes(id)));
  const matchingStep = matchingLesson?.steps.find(item => item.partIds.includes(id));
  elements['part-note'].replaceChildren();
  if (part && matchingStep && userSelected) {
    elements['part-note'].append(document.createTextNode(t('Пов’язаний урок ')), create('a', matchingLesson.title, {
      href: `#${mode.id}/${matchingLesson.id}/${matchingStep.id}`,
    }));
  }
  elements['part-note'].hidden = !elements['part-note'].childNodes.length;
  updateFrame();
}

function frameData() {
  const action = currentAction();
  const entry = pendingEntry();
  const guided = !cabin && model === guideModel();
  const target = guided && !attempt.busy ? guideTarget() : '';
  return {
    model, lessonId: lesson.id, step, selectedPart, comparison,
    progress: attempt.progress, angle: attempt.angle,
    guidedAction: guided && !entry ? action : null,
    completedActions: guided && !entry ? attempt.completed : [],
    guidedTarget: target,
    guidedMarker: entry?.marker ?? (action?.targets.length > 1 ? labelForPart(target) ?? action.marker : action?.marker),
    guidedView: cabin ? 'cab' : entry ? 'overview' : action?.view ?? attempt.completed.findLast(item => item.view)?.view,
    guidedProgress: attempt.guidedProgress ?? 0,
    guidedKey: `${lesson.id}/${step.id}/${attempt.index}/${attempt.entered}/${model}/${cabin}`,
  };
}

function updateFrame() {
  if (!step) return;
  const frame = frameData();
  elements['cab-view'].setAttribute('aria-pressed', cabin);
  if (requestedView === '3d') elements['stage-caption'].textContent = cabin ? t("Кабіна {0}", sceneLabels.chassis) : sceneLabels[model];
  if (requestedView === 'diagram') diagram?.update(frame);
  if (requestedView === '3d' && scene?.model === model) {
    scene.update(frame);
    elements.shell.setAttribute('aria-pressed', scene.shellTransparent);
    elements.isolate.setAttribute('aria-pressed', scene.reveal === 'isolated');
  }
  elements['focus-part'].hidden = !frame.guidedTarget && !selectedPart;
  elements.isolate.hidden = !frame.guidedTarget && !selectedPart;
}

function setFeedback(message = '', tone = 'status') {
  attempt.feedback = message;
  attempt.tone = tone;
  elements['action-feedback'].textContent = message;
  elements['action-feedback'].dataset.tone = tone;
  elements['action-feedback'].hidden = !message;
  if (requestedView === '3d' && scene?.model === model && elements.stage.dataset.ready === 'true') {
    showMessage(tone === 'wrong' || tone === 'busy' ? message : '');
  }
}

function expectedAngle() {
  return currentAction().angle ?? step.demo.state.angleDeg ?? 0;
}

function showRotateControl(holder) {
  const low = Math.min(startingAngle(), expectedAngle(), 0);
  const high = Math.max(startingAngle(), expectedAngle(), 720);
  const label = create('label', undefined, {class: 'angle-control control-angle'});
  const header = create('span', currentAction().label ?? t('Кут колінчастого вала'));
  const output = create('output', `${attempt.angle}°`, {for: 'angle'});
  const range = create('input', undefined, {type: 'range', id: 'angle', min: low, max: high, value: attempt.angle, step: 1});
  const updateAngle = value => {
    attempt.angle = Number(value);
    const from = startingAngle();
    const distance = expectedAngle() - from;
    attempt.guidedProgress = distance ? Math.max(0, Math.min(1, (attempt.angle - from) / distance)) : 0;
    range.value = attempt.angle;
    output.value = `${attempt.angle}°`;
    updateFrame();
  };
  range.addEventListener('input', () => updateAngle(range.value));
  header.append(output);
  label.append(header, range);
  holder.append(label, button('−1°', () => updateAngle(Math.max(low, attempt.angle - 1)), {'aria-label': t('Зменшити кут на один градус')}),
    button('+1°', () => updateAngle(Math.min(high, attempt.angle + 1)), {'aria-label': t('Збільшити кут на один градус')}),
    button(t('Підтвердити кут'), () => {
      if (attempt.angle !== expectedAngle()) {
        setFeedback(t("Вал повернуто на {0}°. Звірте положення з умовою й підкоригуйте кут.", attempt.angle), 'wrong');
        return;
      }
      finishAction();
    }, {class: 'primary'}));
}

function showChoiceControls(holder, action) {
  const choices = action.options ?? gears.map(value => ({value, label: gearLabels[value]}));
  const answer = action.answer ?? action.value ?? step.demo.state.gear;
  for (const {label, value} of choices) {
    holder.append(button(label, () => {
      if (String(value) !== String(answer)) {
        const response = action.type === 'shift' ? t('Це інше положення важеля. Виберіть передачу з умови.') : t('Цей варіант не відповідає умові кроку. Спробуйте ще раз.');
        setFeedback(response, 'wrong');
        return;
      }
      if (action.effect) runMotion();
      else finishAction();
    }, {'data-choice': value}));
  }
}

function showRouteControl(holder, action) {
  const {station, stage, until, title} = action.route;
  const key = `gaz53.bay.completed:${currentHash().slice(1)}:${station}/${stage}`;
  const url = new URL('./service-bay.html', location.href);
  url.searchParams.set('lesson', currentHash().slice(1));
  if (until) url.searchParams.set('until', until);
  url.hash = `${station}/${stage}`;
  const link = create('a', title ?? t('Відкрити практичну вправу'), {href: url.href, class: 'primary', target: '_blank', rel: 'opener'});
  link.addEventListener('click', () => {
    try { localStorage.removeItem(key); } catch { /* The same-origin tab can report via postMessage. */ }
    attempt.workshop = {key, openedAt: Date.now()};
    setFeedback(t('Виконайте завдання у практикумі, потім поверніться до цієї вкладки.'));
  });
  holder.append(link);
}

function verifyPractice(receipt) {
  const workshop = attempt?.workshop;
  if (!workshop || currentAction()?.type !== 'route') return;
  if (receipt !== workshop.key) {
    let completed = 0;
    try { completed = Number(localStorage.getItem(workshop.key)); } catch { /* The same-origin tab can report via postMessage. */ }
    if (!completed || completed < workshop.openedAt) return;
  }
  delete attempt.workshop;
  finishAction(t('Практичне завдання виконано.'));
}

function awaitingControl(action) {
  return ['choose', 'shift', 'rotate', 'route'].includes(action.type) || Boolean(action.options?.length);
}

function renderGuide({focusControl = false} = {}) {
  const action = currentAction();
  const entry = pendingEntry();
  const target = guideTarget();
  const placed = !cabin && model === guideModel();
  const operation = elements.operation;
  const diagramActions = elements['diagram-actions'];
  operation.replaceChildren();
  diagramActions.replaceChildren();
  elements['action-card'].hidden = false;
  elements['action-hint'].textContent = attempt.done
    ? t('Крок виконано')
    : entry?.prompt ?? entry?.marker ?? action.prompt ?? action.marker;
  if (action && action.targets?.length > 1 && target && !entry) {
    const part = labelForPart(target);
    elements['action-hint'].append(create('span', `${part ? part + ' · ' : ''}${attempt.targetIndex + 1}/${action.targets.length}`, {class: 'trace-part'}));
  }

  if (attempt.done) {
    operation.append(button(t('Повторити крок'), () => {
      stopMotion();
      resetAttempt();
      setModel(guideModel());
    }));
  } else if (!placed) {
    operation.append(button(t("Повернутися до вправи · {0}", sceneLabels[guideModel()]), () => {
      cabin = false;
      setModel(guideModel());
    }, {class: 'primary'}));
  } else if (attempt.busy) {
    operation.append(button(t('Зупинити'), () => {
      stopMotion();
      setFeedback(t('Дію зупинено. Почніть її знову.'));
      renderGuide();
      updateFrame();
    }));
  } else if (target) {
    if (requestedView === 'diagram') {
      const label = action.targets.length > 1 ? labelForPart(target) ?? action.marker : action.marker;
      diagramActions.append(button(entry?.marker ?? label, () => handlePart(target, {focusControl: true}), {class: 'primary'}));
    } else if (sceneUnavailable) {
      operation.append(button(t('Виконати за схемою'), () => showDiagram(), {class: 'primary'}));
    }
  } else if (action.type === 'rotate') {
    showRotateControl(operation);
  } else if (action.type === 'route') {
    showRouteControl(operation, action);
  } else if (action.type === 'shift' || action.type === 'choose' || action.options?.length) {
    showChoiceControls(operation, action);
  } else {
    operation.append(button(action.label ?? action.marker, () => runMotion(), {class: 'primary'}));
  }
  operation.hidden = !operation.childNodes.length;
  diagramActions.hidden = !diagramActions.childNodes.length;
  elements.next.disabled = !attempt.done || stepIndex === lesson.steps.length - 1;
  [...elements.steps.children].forEach((item, position) => {
    const control = item.firstElementChild;
    if (position === stepIndex) control.setAttribute('aria-current', 'step');
    else control.removeAttribute('aria-current');
    control.dataset.complete = hasCompleted(lesson.steps[position]);
  });
  setFeedback(attempt.feedback, attempt.tone);
  updateReadout();
  if (focusControl) {
    const control = operation.querySelector('input, button, a');
    if (control) control.focus({preventScroll: false});
  }
}

function focusGuidedMarker() {
  if (!focusMarker || requestedView !== '3d' || elements.stage.dataset.ready !== 'true') return;
  requestAnimationFrame(() => {
    const marker = elements.hotspots.querySelector('.is-target:not([hidden])');
    if (!marker) return;
    focusMarker = false;
    marker.focus({preventScroll: true});
  });
}

function handlePart(id, {keyboard = false, focusControl = false} = {}) {
  if (attempt.busy) return;
  const target = guideTarget();
  const action = currentAction();
  if (!target || cabin || model !== guideModel()) {
    if (modelParts().some(part => part.id === id)) selectPart(id);
    return;
  }
  if (id !== target) {
    const name = labelForPart(id);
    const required = labelForPart(target);
    const correction = required ? t("Натисніть мітку «{0}».", required) : t('Натисніть жовту мітку на моделі.');
    setFeedback(name ? t("Вибрано «{0}». {1}", name, correction) : correction, 'wrong');
    return;
  }
  focusMarker = keyboard;
  if (pendingEntry()) {
    attempt.entered = true;
    setFeedback();
    setModel(guideModel());
    return;
  }
  attempt.targetIndex++;
  if (guideTarget()) {
    setFeedback(t('Точку зафіксовано. Виберіть наступну мітку.'));
    renderGuide();
    updateFrame();
    focusGuidedMarker();
    return;
  }
  if (awaitingControl(action)) {
    setFeedback();
    focusMarker = false;
    renderGuide({focusControl});
    updateFrame();
  } else if (['trace', 'select'].includes(action.type)) {
    finishAction();
  } else {
    runMotion();
  }
}

function stopMotion() {
  cancelAnimationFrame(frameRequest);
  frameRequest = 0;
  if (attempt?.busy) {
    attempt.busy = false;
    attempt.guidedProgress = 0;
    attempt.progress = attempt.restProgress ?? 0;
    attempt.angle = attempt.restAngle ?? startingAngle();
  }
}

function finishAction(message) {
  const action = currentAction();
  focusMarker ||= document.activeElement?.matches('.action-controls :focus-visible');
  attempt.completed.push(action);
  attempt.index++;
  attempt.targetIndex = 0;
  attempt.busy = false;
  attempt.guidedProgress = 0;
  attempt.done = attempt.index === attempt.actions.length;
  if (attempt.done) focusMarker = false;
  if (!attempt.done && Number.isFinite(currentAction().angleFrom)) attempt.angle = currentAction().angleFrom;
  setFeedback(message ?? action.result ?? (attempt.done ? t('Вправу виконано. Перегляньте результат кроку.') : t('Дію виконано.')));
  if (model !== guideModel()) setModel(guideModel());
  else {
    renderGuide();
    updateFrame();
    focusGuidedMarker();
  }
}

function runMotion() {
  if (attempt.busy) return;
  const action = currentAction();
  if (reducedMotion.matches) {
    applyProgress(1, action);
    finishAction();
    return;
  }
  attempt.busy = true;
  attempt.restProgress = attempt.progress;
  attempt.restAngle = attempt.angle;
  const startedAt = performance.now();
  const duration = step.demo.kind === 'cycle' ? 3100 : 1500;
  setFeedback(action.progressLabel ?? t('Дія виконується…'), 'busy');
  renderGuide();
  const play = timestamp => {
    const fraction = Math.min(1, (timestamp - startedAt) / duration);
    applyProgress(fraction, action);
    if (fraction < 1) frameRequest = requestAnimationFrame(play);
    else {
      frameRequest = 0;
      finishAction();
    }
  };
  frameRequest = requestAnimationFrame(play);
}

function applyProgress(value, action) {
  attempt.progress = value;
  attempt.guidedProgress = value;
  if (step.demo.kind === 'cycle' && action.type === 'operate' && !Number.isFinite(action.angle)) {
    attempt.angle = cycleAngle(step.demo.state, value);
  }
  if (Number.isFinite(action.angle)) {
    const from = action.angleFrom ?? 0;
    attempt.angle = from + (action.angle - from) * value;
  }
  updateFrame();
}

function setViewControls(is3D) {
  elements['show-diagram'].setAttribute('aria-pressed', !is3D);
  elements['show-3d'].setAttribute('aria-pressed', is3D);
}

function setViewTools(visible) {
  elements['view-actions'].hidden = !visible;
  elements['reveal-actions'].hidden = !visible;
  elements['part-control'].hidden = !visible;
  elements['stage-tip'].hidden = !visible;
}

function showDiagram(message = '') {
  requestedView = 'diagram';
  focusMarker = false;
  viewRequest++;
  setViewControls(false);
  elements.scene3d.hidden = true;
  elements['stage-poster'].hidden = true;
  elements.stage.dataset.ready = 'false';
  setViewTools(false);
  elements.diagram.hidden = false;
  elements.stage.dataset.view = 'diagram';
  elements['stage-caption'].textContent = t('Навчальна схема');
  scene?.suspend();
  diagram ??= createDiagram(elements.diagram);
  renderGuide();
  updateFrame();
  showMessage(message);
}

function showModelPoster(message) {
  sceneUnavailable = true;
  elements.scene3d.setAttribute('aria-busy', 'false');
  elements.scene3d.hidden = true;
  elements['stage-poster'].hidden = false;
  elements.stage.dataset.ready = 'false';
  setViewTools(false);
  renderGuide();
  showMessage(message);
}

async function show3D() {
  requestedView = '3d';
  sceneUnavailable = false;
  setViewControls(true);
  const request = ++viewRequest;
  const wantedModel = model;
  const poster = elements['stage-poster'];
  const preview = new URL(models[wantedModel].preview, import.meta.url).href;
  if (poster.src !== preview) poster.src = preview;
  poster.alt = sceneLabels[wantedModel];
  poster.hidden = false;
  elements.scene3d.hidden = false;
  elements.scene3d.setAttribute('aria-busy', 'true');
  elements.diagram.hidden = true;
  elements.stage.dataset.view = '3d';
  elements.stage.dataset.ready = 'false';
  elements['stage-caption'].textContent = sceneLabels[wantedModel];
  showMessage(t('Завантажуємо 3D-модель…'));
  setViewTools(false);
  renderGuide();
  try {
    const context = elements.viewport.getContext('webgl2', {alpha: true, antialias: true, stencil: true, powerPreference: 'low-power'});
    if (!context) throw Object.assign(new Error('WebGL 2 unavailable'), {code: 'WEBGL'});
    viewerModule ??= import('./viewer.js');
    const {createViewer} = await viewerModule;
    if (request !== viewRequest) return;
    scene ??= createViewer(elements.viewport, context, elements.hotspots, handlePart);
    scene.setPanDrag(elements['pan-view'].getAttribute('aria-pressed') === 'true');
    const loaded = await scene.load(wantedModel, models[wantedModel], models.chassis);
    if (!loaded || request !== viewRequest) return;
    elements['stage-caption'].textContent = sceneLabels[wantedModel];
    scene.resume();
    updateFrame();
    await new Promise(resolve => requestAnimationFrame(resolve));
    if (request !== viewRequest) return;
    poster.hidden = true;
    elements.scene3d.setAttribute('aria-busy', 'false');
    elements.stage.dataset.ready = 'true';
    setViewTools(true);
    setFeedback(attempt.feedback, attempt.tone);
    focusGuidedMarker();
  } catch (error) {
    if (request !== viewRequest) return;
    if (error.code !== 'WEBGL') console.error(error);
    showModelPoster(error.code === 'WEBGL'
      ? t('Інтерактивне 3D недоступне. Можна відкрити схему.')
      : t('3D-модель не завантажилася. Відкрийте схему або спробуйте завантажити 3D знову.'));
  }
}

for (const [id, command] of Object.entries({'rotate-left': 'left', 'rotate-right': 'right', 'zoom-in': 'near', 'zoom-out': 'far', 'reset-view': 'reset', 'focus-part': 'focus'})) {
  elements[id].addEventListener('click', () => scene?.cameraAction(command));
}
elements['pan-view'].addEventListener('click', () => {
  const enabled = elements['pan-view'].getAttribute('aria-pressed') !== 'true';
  elements['pan-view'].setAttribute('aria-pressed', String(enabled));
  elements['stage-tip'].textContent = enabled
    ? t('Перетягніть модель, щоб перемістити її. Для обертання вимкніть зсув виду.')
    : t('Зсув виду — Shift і перетягування або рух двома пальцями.');
  scene?.setPanDrag(enabled);
});
elements.viewport.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  viewRequest++;
  showModelPoster(t('Підключення до 3D втрачено. Ви можете відкрити схему.'));
  scene?.dispose();
  scene = null;
  elements['show-3d'].disabled = true;
});
elements.viewport.addEventListener('webglcontextrestored', () => { elements['show-3d'].disabled = false; });
window.addEventListener('focus', () => verifyPractice());
window.addEventListener('storage', event => { if (event.key === attempt?.workshop?.key) verifyPractice(); });
window.addEventListener('message', event => {
  if (event.origin === location.origin && event.data?.type === 'gaz53-practice-completed') verifyPractice(event.data.key);
});
elements['cab-view'].addEventListener('click', () => {
  cabin = !cabin;
  setModel(cabin ? 'chassis' : guideModel());
});
elements.shell.addEventListener('click', () => {
  scene?.toggleReveal('transparent');
  updateFrame();
});
elements.isolate.addEventListener('click', () => {
  scene?.toggleReveal('isolated');
  updateFrame();
});
elements.lessons.addEventListener('change', () => setLesson(mode, mode.lessons.find(item => item.id === elements.lessons.value)));
elements.part.addEventListener('change', () => selectPart(elements.part.value));
elements.previous.addEventListener('click', () => setStep(stepIndex - 1, {focus: true}));
elements.next.addEventListener('click', () => setStep(stepIndex + 1, {focus: true}));
elements['show-diagram'].addEventListener('click', () => showDiagram());
elements['show-3d'].addEventListener('click', () => { if (requestedView !== '3d' || sceneUnavailable) void show3D(); });
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches && frameRequest) {
    stopMotion();
    applyProgress(1, currentAction());
    finishAction();
  }
});

try {
  const [lessons, manifest, sources, guidedOperations] = await Promise.all([
    json('./lessons/lessons.json'), json('./models/manifest.json'), json('./lessons/sources.json'), json('./lessons/guided-operations.json'),
  ]);
  lessonData = lessons;
  models = manifest.models;
  const revision = manifest.sources?.vehicle?.revision ?? manifest.sources?.bodyStudy?.revision;
  if (revision) sceneLabels.chassis += t(" · ред. {0}", revision);
  operations = guidedOperations;
  const saved = resumeOnSwitch(() => {
    stopMotion();
    return {
      view: requestedView,
      attempts: [...attempts].map(([key, {actions, completed, feedback, ...progress}]) => [key, progress]),
    };
  });
  for (const [key, progress] of saved?.attempts ?? []) {
    const [lessonId, stepId] = key.split('/');
    const {actions} = operations.lessons[lessonId][stepId];
    attempts.set(key, {...progress, actions, completed: actions.slice(0, progress.index)});
  }
  references = new Map(sources.sources.map(source => [source.id, source]));
  modeButtons = new Map(lessons.modes.map(item => [item.id, button(item.title, () => {
    if (mode === item) return;
    const previous = remembered.get(item.id);
    setLesson(item, previous?.lesson ?? item.lessons[0], previous?.index ?? 0);
  })]));
  elements.modes.append(...modeButtons.values());
  modelButtons = new Map(Object.entries(modelTabs).map(([id, title]) => [id, button(title, () => {
    cabin = false;
    setModel(id);
  })]));
  elements.models.append(...modelButtons.values());
  elements.startup.hidden = true;
  elements.lessons.disabled = false;
  elements['show-3d'].disabled = false;
  elements['show-diagram'].disabled = false;
  if (saved?.view === 'diagram') requestedView = 'diagram';
  setRoute();
  if (requestedView === 'diagram') showDiagram();
  window.addEventListener('hashchange', () => setRoute());
} catch (error) {
  console.error(error);
  elements.startup.hidden = false;
  elements.startup.textContent = t('Не вдалося завантажити уроки. Оновіть сторінку, щоб спробувати ще раз.');
  showMessage('');
}
