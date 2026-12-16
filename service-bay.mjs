import {json, resumeOnSwitch, t} from './language.mjs';
import {serviceHref} from './service-routes.mjs';
import {cardanJoints, createPractice, currentStage, expectedAction, perform, pitStation, setupForStage, stages, toolIds, wheelNuts, wheelStation} from './service-bay-state.mjs';

const $ = id => document.getElementById(id);
const media = matchMedia('(prefers-reduced-motion: reduce)');
const labels = {
  hands: t('Руками'), 'wheel-nut-wrench': t('Балонний вороток 38 мм'), 'hub-cap-tool': t('Ремінний ключ ковпака'),
  'cotter-pliers': t('Кліщі для шплінта'), 'hub-nut-socket': t('Глибока головка 36 мм'),
  'service-wheel': t('Праве переднє колесо'), 'wheel-front-left': t('Ліве переднє колесо'),
  'hub-cap': t('Ковпак маточини'), 'hub-cotter': t('Шплінт'), 'hub-adjuster': t('Корончаста гайка маточини'),
  'hub-washer': t('Шайба з виступом'), 'hub-bearing-outer': t('Зовнішній підшипник'),
  'hub-bearing-inner': t('Внутрішній підшипник'), 'hub-drum': t('Маточина з барабаном'),
  'front-support': t('Опори'), 'front-jack': t('Домкрат'), chock: t('Противідкотні упори'),
  'pit-stairs': t('Сходи'), 'cardan-front': t('Проміжний карданний вал'), 'cardan-rear': t('Задній карданний вал'),
  'cardan-joint-front': t('Передній карданний шарнір'), 'cardan-joint': t('Середній карданний шарнір'), 'cardan-joint-rear': t('Задній карданний шарнір'), 'pit-support': t('Проміжна опора'),
  'report-correct': t('Перевірити карданну передачу на спеціалізованому стенді'),
  'report-wrong': t('Усунути дисбаланс кардана на колісному балансувальному стенді'), finish: t('Завершити контроль складання'),
  ...Object.fromEntries(wheelNuts.map((id, i) => [id, t("Гайка колеса {0}", i + 1)])),
};
const wheelParts = ['chock', 'wheel-front-left', 'front-jack', 'front-support', ...wheelNuts, 'service-wheel', 'hub-drum', 'hub-cap', 'hub-cotter', 'hub-adjuster', 'hub-washer', 'hub-bearing-outer', 'hub-bearing-inner'];
const pitParts = ['chock', 'pit-stairs', 'cardan-front', 'cardan-rear', ...cardanJoints, 'pit-support'];
const stationTabs = {[wheelStation]: t('Колесо й маточина'), [pitStation]: t('Оглядова канава')};
const views = {
  overview: t('Огляд'), wheel: t('Переднє колесо'), hub: t('Маточина зблизька'), bench: t('Верстак'),
  entrance: t('Біля сходів'), pit: t('Під автомобілем'),
};
const defaultText = {
  'wrong-wheel': t('Ця вправа стосується правого переднього колеса. Ліве колесо залишається встановленим.'),
  'wrong-order': t('Спершу виконайте поточну дію.'),
  'wrong-tool': t('Виберіть потрібний інструмент.'),
  'wrong-tool-selected': t('Для поточної дії потрібен інший інструмент.'),
  'wrong-report': t('Дисбаланс карданної передачі перевіряють на стенді для карданних валів.'),
  'tool-selected': t('Інструмент вибрано. Застосуйте його до потрібної деталі.'),
  'stage-complete': t('Дію виконано.'), 'action-complete': t('Дію виконано. Продовжуйте поточний крок.'),
  'finished': t('Вправу завершено. Можна розпочати її ще раз.'),
};
const hubSteps = ['remove-hub-cap', 'remove-hub-cotter', 'open-hub', 'inspect-bearing', 'close-hub'];

let lessonData, station, state, renderer, metadata;
let requested3D = true, viewLoad = 0, currentView = 'overview', lastResult;
let references, linkedExercise;
const sessions = new Map();
const stationControls = new Map();
const toolControls = new Map();
const componentControls = new Map();
const scenePartLabels = new Map();

function make(tag, label, attrs = {}) {
  const element = document.createElement(tag);
  if (label) element.textContent = label;
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
}

function control(label, onClick, attrs = {}) {
  const element = make('button', label, {type: 'button', ...attrs});
  element.addEventListener('click', onClick);
  return element;
}

function titleOf(id) { return labels[id] ?? scenePartLabels.get(id) ?? id; }
function isPit() { return station?.id === pitStation; }
function practicePreview() {
  if (isPit()) return state.inPit ? './models/service-pit.webp' : './models/service-entrance.webp';
  if (hubSteps.includes(currentStage(state))) return './models/service-hub-engaged.webp';
  return state.index === 0 ? './models/service-bay.webp' : './models/service-wheel.webp';
}
function selectedStep() { return station.steps[state.index]; }
function currentViews() { return isPit() ? state.inPit ? ['pit'] : ['overview', 'entrance'] : ['overview', 'wheel', 'hub', 'bench']; }

function updateStagePosition() {
  $('bay-position').textContent = isPit()
    ? state.inPit ? t('Під автомобілем в оглядовій канаві') : t('На рівні підлоги майстерні')
    : state.supported ? t('Передня вісь на двох опорах') : state.jacked ? t('Передню вісь піднято домкратом') : t('Автомобіль на колесах');
}

function renderViewControls() {
  $('bay-views').replaceChildren(...currentViews().map(id => control(views[id], () => changeView(id), {'aria-pressed': id === currentView})));
}

function changeView(id, travel, targetId) {
  currentView = id;
  renderViewControls();
  renderer?.view(id, {reduced: media.matches, travel, targetId});
}

function actionButton(id, label = titleOf(id), className) {
  return control(label, () => act(id), {'data-action': id, ...(className ? {class: className} : {})});
}

function renderTools() {
  $('bay-tools-box').hidden = isPit();
  const expected = expectedAction(state);
  const required = currentStage(state) === 'select-wheel-tool' ? expected.ids[0] : expected.tool;
  for (const [id, button] of toolControls) {
    button.setAttribute('aria-pressed', id === state.tool);
    button.dataset.required = required === id && state.tool !== id;
    button.title = button.dataset.required === 'true' ? t('Потрібно для поточної дії') : '';
  }
  $('bay-tool-hint').textContent = required && required !== state.tool ? t('Оберіть спосіб дії · ') + titleOf(required) : t('Інструменти');
}

function renderComponents() {
  for (const [id, button] of componentControls) button.hidden = !(isPit() ? pitParts : wheelParts).includes(id);
  $('bay-components').hidden = currentStage(state) === 'finished';
}

function renderProgress() {
  const done = state.index === station.steps.length;
  $('bay-count').textContent = done ? t("{0} з {1} кроків виконано", station.steps.length, station.steps.length) : t("Крок {0} з {1}", state.index + 1, station.steps.length);
  $('bay-progress').max = station.steps.length;
  $('bay-progress').value = state.index;
  $('bay-step').textContent = selectedStep()?.title ?? station.complete ?? t('Вправу завершено');
  $('bay-instruction').textContent = selectedStep()?.instruction ?? '';
  $('bay-self-check').hidden = !selectedStep()?.check;
  $('bay-check-text').textContent = selectedStep()?.check ?? '';
  const citations = selectedStep()?.citations ?? [];
  $('bay-reference-list').replaceChildren(...citations.map(item => {
    const source = references.get(item.sourceId);
    const entry = make('li');
    const title = source ? `[${source.number}] ${source.title}` : item.sourceId;
    if (/^https?:/.test(source?.location)) entry.append(make('a', title, {href: source.location, target: '_blank', rel: 'noreferrer'}));
    else entry.append(title);
    entry.append(`, ${item.locator}`);
    return entry;
  }));
  $('bay-references').hidden = citations.length === 0;
  const seen = lastResult?.observation ?? '';
  $('bay-observation').hidden = !seen;
  $('bay-observation').textContent = seen;
}

function renderActions() {
  const {ids} = expectedAction(state);
  const stage = currentStage(state);
  const actions = stage === 'report' ? ['report-correct', 'report-wrong'] : ids.length === 1 && !toolIds.includes(ids[0]) && (stage === 'complete' || !wheelNuts.includes(ids[0])) ? ids : [];
  const current = [...$('bay-action').querySelectorAll('button')];
  if (actions.length === current.length && actions.every((id, i) => current[i].dataset.action === id)) return;
  const keyboard = $('bay-action').contains(document.activeElement) && document.activeElement.matches(':focus-visible');
  $('bay-action').replaceChildren(...actions.map(id => actionButton(id, id === 'pit-stairs' ? state.inPit ? t('Вийти сходами') : t('Спуститися в канаву') : titleOf(id), id === 'report-wrong' ? 'secondary' : 'primary')));
  if (keyboard) ($('bay-action').firstElementChild ?? $('bay-step')).focus();
}

function renderMap() {
  const required = expectedAction(state).ids;
  const wheel = $('wheel-map');
  const pit = $('pit-map');
  wheel.hidden = isPit();
  pit.hidden = !isPit();
  if (isPit()) {
    const stage = currentStage(state);
    const visibleParts = !state.inPit ? ['pit-stairs', 'chock']
      : stage === 'inspect-joints' ? cardanJoints
      : stage === 'check-support' ? ['pit-support', 'cardan-joint']
      : stage === 'exit' ? ['pit-stairs'] : ['cardan-front', 'cardan-rear', 'pit-support'];
    pit.dataset.inPit = state.inPit;
    for (const button of pit.querySelectorAll('button')) {
      button.hidden = !visibleParts.includes(button.dataset.action);
      button.dataset.target = required.includes(button.dataset.action);
    }
    pit.querySelector('p').textContent = state.inPit ? t('Карданна передача над канавою') : t('Сходи до оглядової канави');
    return;
  }
  wheel.dataset.exposed = state.wheelRemoved;
  const center = wheel.querySelector('.diagram-center');
  const hubPart = required.find(id => id.startsWith('hub-'));
  center.dataset.action = state.wheelRemoved ? hubPart ?? 'hub-drum' : 'service-wheel';
  if (currentStage(state) === 'refit-wheel' && state.wheelRemoved) center.dataset.action = 'service-wheel';
  center.textContent = state.wheelRemoved ? center.dataset.action === 'service-wheel' ? t('Установити колесо') : hubPart ? titleOf(hubPart) : t('Маточина') : t('Колесо');
  center.dataset.target = required.includes(center.dataset.action);
  for (const [i, id] of wheelNuts.entries()) {
    const button = wheel.querySelector(`[data-action="${id}"]`);
    button.dataset.status = state.nuts[i];
    button.dataset.target = required.includes(id);
    button.setAttribute('aria-label', `${titleOf(id)}. ${{tight: t('затягнуто'), loose: t('послаблено'), off: t('знято'), 'hand-set': t('наживлено')}[state.nuts[i]]}`);
  }
}

function updateScene(previous, motion, force = false) {
  const stage = currentStage(state);
  const oldStage = previous ? currentStage(previous) : null;
  const changed = oldStage !== stage;
  const entering = previous && state.inPit !== previous.inPit;
  const focus = expectedAction(state).ids[0];
  if (force) changeView(currentView, undefined, state.inPit ? focus : undefined);
  else if (entering) changeView(state.inPit ? 'pit' : 'entrance', state.inPit ? 'enter' : 'exit', state.inPit ? focus : undefined);
  else if (isPit() && state.inPit && previous && (previous.pitSeen.length !== state.pitSeen.length || stage === 'exit' && changed)) {
    changeView('pit', undefined, focus);
  }
  else if (motion?.id === 'hub-bearing-outer' && motion.stage === 'inspect-bearing' && !changed) changeView('bench');
  else if (changed && !isPit()) {
    if (stage === 'select-wheel-tool') changeView('bench');
    if (['release-wheel-fasteners', 'support-front', 'remove-wheel-fasteners', 'remove-wheel', 'refit-wheel', 'complete'].includes(stage)) changeView('wheel');
    if (hubSteps.includes(stage) && !hubSteps.includes(oldStage)) changeView('hub');
  }
  renderer?.update(state, expectedAction(state), motion, media.matches);
}

function render(previous, motion, force) {
  renderProgress();
  renderTools();
  renderComponents();
  renderActions();
  renderMap();
  updateStagePosition();
  updateScene(previous, motion, force);
}

function showFeedback(text, error = false) {
  $('bay-feedback').hidden = !text;
  $('bay-feedback').dataset.outcome = error ? 'error' : 'success';
  $('bay-feedback').textContent = text;
}

function act(id) {
  const before = state;
  const step = selectedStep();
  const outcome = perform(state, id);
  const text = lessonData.messages?.[outcome.code] ?? defaultText[outcome.code];
  const hint = outcome.expectedTool ?? outcome.expectedId;
  state = outcome.state;
  sessions.set(station.id, state);
  if (outcome.code === 'stage-complete') {
    lastResult = {observation: step.observation};
    if (linkedExercise && currentStage(before) === linkedExercise.until) {
      const completed = linkedExercise.key;
      try { localStorage.setItem(completed, String(Date.now())); } catch { /* Storage may be unavailable in private mode. */ }
      if (window.opener) window.opener.postMessage({type: 'gaz53-practice-completed', key: completed}, location.origin);
      $('back-to-lesson').textContent = t('Завдання виконано · До уроку');
    }
  }
  const correction = outcome.rejected || outcome.code.startsWith('wrong');
  showFeedback(hint ? `${text} ${titleOf(hint)}.` : text, correction);
  render(before, outcome.motion);
}

function setStation(route, restored) {
  const [id, stage] = route.split('/');
  station = lessonData.stations.find(item => item.id === id) ?? lessonData.stations[0];
  state = restored ?? (stages[station.id].includes(stage) ? setupForStage(station.id, stage) : sessions.get(station.id) ?? createPractice(station.id));
  currentView = isPit() ? state.inPit ? 'pit' : 'entrance'
    : hubSteps.includes(currentStage(state)) ? 'hub' : state.index === 1 ? 'bench' : state.index > 1 ? 'wheel' : 'overview';
  lastResult = undefined;
  showFeedback('');
  for (const [id, button] of stationControls) button.setAttribute('aria-pressed', id === station.id);
  $('bay-title').textContent = station.title;
  $('bay-summary').textContent = station.summary;
  $('bay-scope').textContent = station.scope ?? '';
  $('bay-references').open = false;
  $('bay-poster').src = practicePreview();
  const params = new URLSearchParams(location.search);
  const lesson = params.get('lesson') ?? '';
  linkedExercise = null;
  if (/^[a-z0-9-]+\/[a-z0-9-]+\/[a-z0-9-]+$/.test(lesson) && id === station.id && stages[id].includes(stage)) {
    const until = params.get('until');
    linkedExercise = {
      key: `gaz53.bay.completed:${lesson}:${id}/${stage}`,
      until: stages[id].indexOf(until) >= stages[id].indexOf(stage) ? until : stage,
    };
  }
  $('back-to-lesson').textContent = t('До пояснення в уроці');
  $('back-to-lesson').href = linkedExercise ? './#' + lesson : isPit() ? './#service/cardan-service/inspect' : './#service/hub-bearings/disassemble';
  renderViewControls();
  render(null, null, true);
}

function sceneStatus(text) {
  $('bay-status').textContent = text;
  $('bay-status').hidden = !text;
}

function showDiagram() {
  requested3D = false;
  viewLoad++;
  $('bay-poster').hidden = true;
  $('bay-scene').hidden = true;
  $('bay-camera').hidden = true;
  $('bay-views').hidden = true;
  $('bay-map').hidden = false;
  $('bay-stage').dataset.view = 'diagram';
  $('bay-caption').textContent = t('Навчальна схема');
  $('bay-diagram-button').setAttribute('aria-pressed', true);
  $('bay-3d-button').setAttribute('aria-pressed', false);
  renderer?.pause();
  sceneStatus('');
}

function showPoster(message) {
  $('bay-map').hidden = true;
  $('bay-scene').hidden = true;
  $('bay-camera').hidden = true;
  $('bay-views').hidden = true;
  $('bay-stage').dataset.view = 'poster';
  $('bay-poster').src = practicePreview();
  $('bay-poster').hidden = false;
  $('bay-caption').textContent = t('Зображення майстерні');
  $('bay-diagram-button').setAttribute('aria-pressed', false);
  $('bay-3d-button').setAttribute('aria-pressed', true);
  sceneStatus(message);
}

async function show3D() {
  requested3D = true;
  const load = ++viewLoad;
  showPoster(t('Завантажуємо автомобіль і майстерню…'));
  const context = $('bay-canvas').getContext('webgl2', {alpha: true, antialias: true, powerPreference: 'low-power'});
  if (!context) {
    sceneStatus(t('3D недоступне. Можна відкрити схему або скористатися діями з деталями.'));
    $('bay-components').open = true;
    return;
  }
  try {
    if (!renderer) {
      const [{createBayViewer}, config] = await Promise.all([import('./service-bay-viewer.mjs'), json('./models/service-bay.json')]);
      if (load !== viewLoad) return;
      metadata = config;
      for (const item of metadata.parts) scenePartLabels.set(item.id, item.label);
      const next = await createBayViewer($('bay-canvas'), context, $('bay-hotspots'), metadata, act);
      if (load !== viewLoad) { next.dispose(); return; }
      renderer = next;
    }
    $('bay-poster').hidden = true;
    $('bay-scene').hidden = false;
    $('bay-camera').hidden = false;
    $('bay-views').hidden = false;
    $('bay-stage').dataset.view = '3d';
    $('bay-caption').textContent = t('Навчальна 3D-майстерня');
    renderer.resume();
    renderer.view(currentView, {reduced: true, targetId: state.inPit ? expectedAction(state).ids[0] : undefined});
    renderer.update(state, expectedAction(state), null, true);
    sceneStatus('');
  } catch (error) {
    if (load !== viewLoad) return;
    console.error(error);
    showPoster(t('Не вдалося завантажити 3D. Натисніть «3D-стенд», щоб повторити.'));
  }
}

function prepareMap() {
  const center = control(t('Колесо'), () => act(center.dataset.action), {class: 'diagram-center', 'data-action': 'service-wheel'});
  $('wheel-map').append(center, ...wheelNuts.map((id, i) => {
    const button = actionButton(id, String(i + 1), 'diagram-nut');
    const angle = i * Math.PI / 3 - Math.PI / 2;
    button.style.setProperty('--x', `${50 + 34 * Math.cos(angle)}%`);
    button.style.setProperty('--y', `${50 + 34 * Math.sin(angle)}%`);
    return button;
  }));
  const pitActions = make('div', undefined, {class: 'bay-buttons'});
  pitActions.append(...pitParts.map(id => actionButton(id)));
  $('pit-map').append(make('p'), pitActions);
}

function externalLink(item) {
  const link = make('a', item.title, {href: serviceHref(item.hash)});
  const li = make('li');
  li.append(link, make('p', item.description ?? item.note));
  return li;
}

function init(data, sources) {
  lessonData = data;
  references = new Map(sources.sources.map(source => [source.id, source]));
  if (!data.stations.every(item => item.steps.map(step => step.id).join('|') === stages[item.id]?.join('|'))) throw new Error('Station steps differ from the exercise sequence');
  $('service-lab-link').href = serviceHref();
  $('bay-step').tabIndex = -1;
  for (const item of data.stations) stationControls.set(item.id, control(item.shortTitle ?? stationTabs[item.id], () => {
    if (station.id !== item.id) location.hash = item.id;
  }));
  $('bay-stations').append(...stationControls.values());
  for (const id of toolIds) toolControls.set(id, actionButton(id));
  $('bay-tools').append(...toolControls.values());
  for (const id of new Set([...wheelParts, ...pitParts])) componentControls.set(id, actionButton(id));
  $('bay-components-list').append(...componentControls.values());
  $('bay-external').append(...(data.links ?? []).map(externalLink));
  $('bay-note').textContent = data.accessibility?.instructions ?? data.note ?? t('Умови на стенді змодельовано для навчання. Перед реальною роботою звірте процедуру й допустиме навантаження обладнання.');
  prepareMap();
  $('bay-loading').hidden = true;
  $('bay').hidden = false;
  const saved = resumeOnSwitch(() => ({state, sessions, requested3D}));
  for (const [id, session] of saved?.sessions ?? []) sessions.set(id, session);
  setStation(location.hash.slice(1), saved?.state);
  if (saved?.requested3D === false) showDiagram();
  else void show3D();
}

$('back-to-lesson').addEventListener('click', event => {
  if (!linkedExercise || !window.opener || window.opener.closed) return;
  try {
    if (window.opener.location.href !== $('back-to-lesson').href) return;
    event.preventDefault();
    window.opener.focus();
    window.close();
  } catch { /* Follow the link when the opener has navigated away. */ }
});
media.addEventListener('change', () => { if (media.matches) renderer?.setReduced(); });
$('bay-reset').addEventListener('click', () => {
  sessions.delete(station.id);
  setStation(location.hash.slice(1));
  showFeedback(t('Вправу розпочато спочатку.'));
});
$('bay-3d-button').addEventListener('click', () => { if (!requested3D || $('bay-stage').dataset.view === 'poster') void show3D(); });
$('bay-diagram-button').addEventListener('click', () => showDiagram());
$('bay-camera').addEventListener('click', event => { if (event.target.dataset.camera) renderer?.cameraAction(event.target.dataset.camera); });
$('bay-canvas').addEventListener('webglcontextlost', () => {
  viewLoad++;
  if (requested3D) showPoster(t('З’єднання з 3D втрачено. Натисніть «3D-стенд», щоб повторити.'));
  renderer?.dispose();
  renderer = null;
});
window.addEventListener('hashchange', () => { if (lessonData) setStation(location.hash.slice(1)); });

try {
  init(...await Promise.all([json('./lessons/service-bay.json'), json('./lessons/sources.json')]));
} catch (error) {
  console.error(error);
  $('bay-loading').textContent = t('Не вдалося відкрити практикум. Оновіть сторінку, щоб спробувати ще раз.');
}
