import {t} from './language.mjs';
import * as T from 'three';
import {OrbitControls} from './vendor/three/controls/OrbitControls.js';
import {GLTFLoader} from './vendor/three/loaders/GLTFLoader.js';
import {MeshoptDecoder} from './vendor/three/libs/meshopt_decoder.module.js';
import {currentStage, pitStation, toolIds, wheelNuts} from './service-bay-state.mjs';

const vec = point => new T.Vector3(...point);
const xAxis = vec([1, 0, 0]);
const yAxis = vec([0, 1, 0]);
const ease = t => t * t * (3 - 2 * t);
const mixTime = (t, from, to) => ease(T.MathUtils.clamp((t - from) / (to - from), 0, 1));
const hubStack = ['hub-cap', 'hub-cotter', 'hub-adjuster', 'hub-washer', 'hub-bearing-outer'];
const pitParts = ['cardan-front', 'cardan-rear', 'cardan-joint-front', 'cardan-joint', 'cardan-joint-rear', 'pit-support'];
const hubTray = {
  'hub-cap': [3.89, .154, 2.71], 'hub-cotter': [3.91, .139, 2.79], 'hub-adjuster': [3.92, .147, 2.853],
  'hub-washer': [3.92, .143, 2.925], 'hub-bearing-outer': [3.57, .147, 2.61],
};

function markerAction(state, id, label) {
  const stage = currentStage(state);
  if (stage === 'secure') return t('Підкласти упори');
  if (id === 'pit-stairs') return state.inPit ? t('Вийти з канави') : t('Спуститися в канаву');
  if (id === 'wheel-nut-wrench') return t('Взяти балонний ключ');
  if (wheelNuts.includes(id)) {
    const verb = { 'release-wheel-fasteners': t('Послабити'), 'remove-wheel-fasteners': t('Зняти'), 'refit-wheel': t('Наживити'), complete: t('Затягнути') };
    return verb[stage] ? t("{0} гайку №{1}", verb[stage], wheelNuts.indexOf(id) + 1) : label;
  }
  if (id === 'service-wheel') return state.wheelRemoved ? t('Установити колесо') : t('Зняти колесо');
  if (id === 'front-support') return state.takingLoad ? t('Прибрати опори') : t('Підставити опори');
  if (id === 'front-jack') return state.jacked && !state.supported ? t('Опустити вісь') : t('Підняти вісь');
  if (id === 'hub-bearing-outer' && stage === 'inspect-bearing') return state.removed.includes(id) ? t('Оглянути підшипник') : t('Вийняти підшипник');
  if (id === 'hub-drum' && stage === 'close-hub') return t('Провернути маточину');
  if (stage === 'close-hub') return t('Установити деталь');
  if (id === 'hub-cap') return t('Відкрутити ковпак');
  if (id === 'hub-cotter') return t('Вийняти шплінт');
  if (id === 'hub-adjuster') return t('Відкрутити гайку');
  if (id === 'hub-washer') return t('Зняти шайбу');
  return label;
}

export async function createBayViewer(canvas, context, hotspotLayer, config, onPick) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [chassis, environment, wheelEnd] = await Promise.all([config.vehicleUrl, config.environmentUrl, config.wheelEndUrl]
    .map(path => loader.loadAsync(new URL(path, import.meta.url).href).then(result => result.scene)));
  const model = new T.Group();
  model.add(chassis, wheelEnd);
  const world = new T.Scene();
  world.background = new T.Color(0x263936);
  world.add(model, environment);

  const renderEngine = new T.WebGLRenderer({canvas, context, antialias: true, alpha: false});
  renderEngine.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderEngine.toneMapping = T.ACESFilmicToneMapping;
  renderEngine.toneMappingExposure = 1.32;
  world.add(new T.HemisphereLight(0xe4f6e8, 0x7d877d, 2));
  for (const [color, intensity, at] of [
    [0xffe6c1, 2.8, [3, 5, -4]], [0xc1ebff, 1.15, [-3, 3, 7]],
  ]) {
    const lamp = new T.DirectionalLight(color, intensity);
    lamp.position.set(...at);
    world.add(lamp);
  }
  const fill = new T.PointLight(0xffe2b4, 24, 6, 1.25);
  fill.position.set(-.25, -1.65, 2.75);
  world.add(fill);
  const camera = new T.PerspectiveCamera(42, 1, .034, 80);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = true;
  orbit.enableDamping = false;
  const entries = new Map();
  const roots = new Map();
  const original = new Map();
  chassis.traverse(node => { if (node.userData.partId) original.set(node.userData.partId, node); });
  for (const root of [chassis, wheelEnd, environment]) root.traverse(node => {
    if (node.userData.partId) roots.set(node.userData.partId, node);
  });
  for (const id of config.vehicleHidden) {
    const node = original.get(id);
    if (node) node.visible = false;
  }
  for (const id of config.vehicleHideOwnSurfaces ?? []) {
    for (const child of original.get(id)?.children ?? []) if (!child.userData.partId) child.visible = false;
  }
  world.updateMatrixWorld(true);
  for (const part of config.parts) {
    const node = roots.get(part.id);
    const point = vec(part.hotspot ?? part.position);
    entries.set(part.id, {
      part, node, localHotspot: node ? node.worldToLocal(point.clone()) : null,
      base: node?.position.clone(), rotation: node?.quaternion.clone(), point,
    });
  }
  for (const id of ['wheel-front-left', 'cardan-joint']) {
    if (!entries.has(id) && roots.has(id)) {
      const node = roots.get(id);
      const point = node.getWorldPosition(new T.Vector3());
      entries.set(id, {part: {id, label: id === 'wheel-front-left' ? t('Ліве переднє колесо') : t('Карданний шарнір')}, node, point, localHotspot: new T.Vector3(), base: node.position.clone(), rotation: node.quaternion.clone()});
    }
  }

  let width = 0, height = 0, running = false, frame = 0, pointerStart;
  let state, expected, viewName, viewTarget, moveCamera, movePart;
  const screen = new T.Vector3();
  const cameraOffset = new T.Vector3();
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  const viewButtons = new Map();
  const pivot = vec(config.support.vehiclePivot);
  const sceneStage = canvas.closest('.bay-stage');
  const pitEntrance = vec(config.pit.entry);
  const entrance = config.views.entrance ?? {
    position: [2.28, 1.45, pitEntrance.z + 1.12], target: [0, -.77, pitEntrance.z - .8], fov: 51,
  };
  const markerOnly = new Set(['front-jack', 'front-support', 'chock', 'pit-stairs']);

  function queue() { if (running && !frame) frame = requestAnimationFrame(render); }
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w;
    height = h;
    renderEngine.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    queue();
  }

  function resetEntries() {
    for (const entry of entries.values()) if (entry.node && entry.base) {
      entry.node.position.copy(entry.base);
      entry.node.quaternion.copy(entry.rotation);
    }
  }
  function setWorld(entry, position) {
    if (entry?.node) entry.node.position.copy(entry.node.parent.worldToLocal(position.clone()));
  }
  function setTurn(entry, angle) {
    if (entry?.node) entry.node.quaternion.copy(entry.rotation)
      .multiply(new T.Quaternion().setFromAxisAngle(vec(entry.part.axis ?? [1, 0, 0]).normalize(), angle));
  }
  function installed(entry) { return entry.node.parent.localToWorld(entry.base.clone()); }
  function partPoint(entry) {
    return entry.node && entry.localHotspot ? entry.node.localToWorld(entry.localHotspot.clone()) : entry.point.clone();
  }
  function partDestination(entry) {
    if (entry.part.tray) return vec(entry.part.tray);
    return vec(hubTray[entry.part.id] ?? entry.part.position);
  }
  function setVisible(id, visible) { const node = entries.get(id)?.node; if (node) node.visible = visible; }

  function mutatePose(value = 1) {
    if (!state) return;
    resetEntries();
    const {id, stage, tool, previous} = movePart ?? {};
    const easing = ease(value);
    const currentLift = Number(state.jacked);
    const earlierLift = Number(previous?.jacked ?? state.jacked);
    model.rotation.x = config.support.vehiclePitchRadians * T.MathUtils.lerp(earlierLift, currentLift, easing);
    model.position.copy(pivot).sub(pivot.clone().applyAxisAngle(xAxis, model.rotation.x));
    model.updateMatrixWorld(true);
    setVisible('chock', state.chocked);
    setVisible('front-jack', state.jacked && (!state.supported || state.takingLoad));
    setVisible('front-support', state.supported);

    const wheel = entries.get('service-wheel');
    if (wheel?.node) {
      const place = wheel.part.path;
      if (id === 'service-wheel') {
        const progression = state.wheelRemoved ? easing : 1 - easing;
        const normal = model.localToWorld(vec(place[0]));
        const clear = model.localToWorld(vec(place[1]));
        const stowed = vec(place[2]);
        const pos = progression < .55 ? normal.lerp(clear, progression / .55) : clear.lerp(stowed, (progression - .55) / .45);
        setWorld(wheel, pos);
        wheel.node.quaternion.multiply(new T.Quaternion().setFromAxisAngle(xAxis, -model.rotation.x * progression));
      } else if (state.wheelRemoved) {
        setWorld(wheel, vec(place.at(-1)));
        wheel.node.quaternion.multiply(new T.Quaternion().setFromAxisAngle(xAxis, -model.rotation.x));
      }
    }
    for (const [i, id] of wheelNuts.entries()) {
      const entry = entries.get(id);
      if (!entry?.node) continue;
      const status = state.nuts[i];
      const before = previous?.nuts[i] ?? status;
      const seat = installed(entry);
      const grow = status === 'loose' ? .009 : status === 'hand-set' ? .003 : 0;
      const shift = seat.clone().add(vec(entry.part.axis).multiplyScalar(grow));
      if (movePart?.id === id && before !== status) {
        const from = before === 'off' ? partDestination(entry) : seat.clone().addScaledVector(xAxis, before === 'loose' ? .009 : before === 'hand-set' ? .003 : 0);
        if (status === 'off') {
          const clear = shift.clone().add(vec(entry.part.removeOffset));
          setWorld(entry, value < .56 ? from.lerp(clear, mixTime(value, .28, .56)) : clear.lerp(partDestination(entry), mixTime(value, .56, 1)));
        } else {
          setWorld(entry, from.lerp(shift, mixTime(value, before === 'off' ? 0 : .3, before === 'off' ? 1 : .59)));
        }
        setTurn(entry, (status === 'loose' || status === 'off' ? 1 : -1) * mixTime(value, .26, .63) * Math.PI * (status === 'off' ? 1.8 : .22));
      } else {
        setWorld(entry, status === 'off' ? partDestination(entry) : shift);
      }
    }
    for (const name of hubStack) {
      const entry = entries.get(name);
      if (!entry?.node) continue;
      const removed = state.removed.includes(name);
      const wasRemoved = previous?.removed.includes(name) ?? removed;
      if (name === id && removed !== wasRemoved) {
        const seat = installed(entry);
        const clear = seat.clone().add(vec(entry.part.removeOffset));
        const place = partDestination(entry);
        const t = removed ? value : 1 - value;
        setWorld(entry, t < .58 ? seat.lerp(clear, mixTime(t, .27, .58)) : clear.lerp(place, mixTime(t, .58, 1)));
        if (['hub-cap', 'hub-adjuster'].includes(name)) setTurn(entry, (removed ? 1 : -1) * mixTime(value, .26, .62) * Math.PI * 1.18);
      } else if (removed) setWorld(entry, partDestination(entry));
    }
    if (id === 'hub-drum') setTurn(entries.get(id), easing * Math.PI * 1.8);
    const usesTool = id && toolIds.includes(tool) && tool !== 'hands';
    if (usesTool) moveTool(tool, id, stage, value);
    sceneStage.dataset.toolEngaged = usesTool && value >= .27 && value <= .62 ? id : '';
    model.updateMatrixWorld(true);
    environment.updateMatrixWorld(true);
  }

  function moveTool(toolId, activeId, stage, t) {
    const tool = entries.get(toolId);
    const part = entries.get(activeId);
    if (!tool?.node || !part?.part.engagement) return;
    const insertion = vec(part.part.engagement);
    if (stage === 'remove-wheel-fasteners') insertion.x += .009;
    model.localToWorld(insertion);
    const turn = mixTime(t, .25, .6) * (stage === 'complete' || stage === 'refit-wheel' || stage === 'close-hub' ? -1 : 1) * Math.PI * .48;
    const engagement = t <= .27 ? mixTime(t, 0, .27) : 1 - mixTime(t, .62, 1);
    setWorld(tool, installed(tool).lerp(insertion, engagement));
    tool.node.quaternion.copy(tool.rotation).multiply(new T.Quaternion().setFromAxisAngle(xAxis, turn * engagement));
  }

  function showable(entry) {
    if (markerOnly.has(entry.part.id)) return true;
    for (let node = entry.node; node; node = node.parent) if (!node.visible) return false;
    return true;
  }

  function activeMarkers() {
    if (!state) return [];
    const stage = currentStage(state);
    const exercise = state.station === pitStation;
    if (exercise) return state.inPit ? [...expected.ids, ...pitParts, 'pit-stairs'] : ['chock', 'pit-stairs'];
    if (viewName === 'bench') return [...toolIds.slice(1), ...state.removed, ...wheelNuts.filter((id, i) => state.nuts[i] === 'off')];
    if (viewName === 'overview') return [...expected.ids, 'wheel-front-left', 'service-wheel', 'chock'];
    if (['wheel', 'hub'].includes(viewName)) {
      const exposed = state.wheelRemoved ? hubStack.find(id => !state.removed.includes(id)) : null;
      const wheelHardware = state.wheelRemoved ? [exposed, 'hub-drum'] : ['service-wheel', ...wheelNuts.filter((id, i) => state.nuts[i] !== 'off')];
      const serviceGear = stage === 'close-hub' ? ['hub-drum'] : ['front-support', 'front-jack'];
      return [...expected.ids, ...wheelHardware, ...serviceGear];
    }
    return expected.ids;
  }

  function mark() {
    const active = activeMarkers();
    const ids = [...new Set([...expected.ids.filter(id => active.includes(id)), ...active])].filter(id => entries.has(id));
    let hasGuide = false;
    const allowed = new Set(ids);
    for (const [id, button] of viewButtons) if (!allowed.has(id)) button.hidden = true;
    const positions = [];
    for (const id of ids) {
      const entry = entries.get(id);
      if (!viewButtons.has(id)) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'hotspot';
        button.dataset.partId = id;
        button.setAttribute('aria-label', entry.part.label);
        const label = document.createElement('span');
        label.textContent = entry.part.label;
        label.setAttribute('aria-hidden', true);
        button.append(label);
        button.addEventListener('click', () => onPick(id));
        hotspotLayer.append(button);
        viewButtons.set(id, button);
      }
      const button = viewButtons.get(id);
      const high = expected.ids.includes(id);
      screen.copy(partPoint(entry)).project(camera);
      const x = (screen.x + 1) / 2 * width;
      const y = (1 - screen.y) / 2 * height;
      const collides = positions.some(p => Math.hypot(x - p.x, y - p.y) < (high ? 20 : 29));
      button.hidden = !showable(entry) || screen.z < -1 || screen.z > 1 || x < 16 || x > width - 16 || y < 15 || y > height - 19 || collides;
      const guide = high && !button.hidden && !hasGuide;
      button.dataset.guide = guide;
      if (guide) hasGuide = true;
      const title = high ? markerAction(state, id, entry.part.label) : entry.part.label;
      if (button.firstElementChild.textContent !== title) {
        button.firstElementChild.textContent = title;
        button.setAttribute('aria-label', title);
      }
      button.dataset.align = x > width * .50 ? 'left' : 'right';
      button.dataset.target = high;
      button.dataset.selected = state.tool === id;
      if (!button.hidden) {
        positions.push({x, y});
        button.style.left = `${x}px`;
        button.style.top = `${y}px`;
      }
    }
  }

  function targetPose(name, targetId) {
    let preset = name === 'entrance' ? entrance : config.views[name];
    const entry = name === 'pit' && entries.get(targetId);
    if (entry) {
      const point = entry.point;
      if (targetId === 'pit-stairs') {
        preset = {position: [0, -1.7, config.pit.entry[2] - 2.45], target: [0, -1.49, point.z], fov: 63};
      } else if (pitParts.includes(targetId)) {
        preset = {position: [-.27, -1.73, point.z - .94], target: point.toArray(), fov: 55};
      }
    }
    const target = vec(preset.target);
    const position = vec(preset.position);
    if (width && height && width < height && name !== 'pit') position.sub(target).multiplyScalar(Math.min(1.58, 1 + .85 * (1 - width / height))).add(target);
    return {target, position, fov: preset.fov};
  }
  function writeCamera(position, target, fov) {
    camera.position.copy(position);
    orbit.target.copy(target);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    orbit.update();
  }
  function view(name, {reduced = false, travel, targetId} = {}) {
    const {position, target, fov} = targetPose(name, targetId);
    viewName = name;
    viewTarget = targetId;
    orbit.enabled = false;
    orbit.minDistance = name === 'pit' ? .7 : .35;
    orbit.maxDistance = name === 'pit' ? 4.8 : 32;
    orbit.minPolarAngle = name === 'pit' ? .35 : .1;
    orbit.maxPolarAngle = name === 'pit' ? 2.55 : 1.72;
    if (reduced) {
      moveCamera = null;
      writeCamera(position, target, fov);
      orbit.enabled = true;
    } else {
      const stairs = pitEntrance.clone().add(vec([0, .81, -.12]));
      const landing = vec([0, config.pit.min[1] + .92, pitEntrance.z - 1.85]);
      const waypoints = travel === 'enter' ? [stairs, landing] : travel === 'exit' ? [landing, stairs] : [];
      moveCamera = {
        start: performance.now(), duration: travel ? 1400 : 510,
        path: new T.CatmullRomCurve3([camera.position.clone(), ...waypoints, position], false, 'centripetal'),
        fromTarget: orbit.target.clone(), target, fromFov: camera.fov, fov,
      };
    }
    queue();
  }
  function cameraAction(command) {
    if (moveCamera) return;
    cameraOffset.copy(camera.position).sub(orbit.target);
    if (command === 'left' || command === 'right') cameraOffset.applyAxisAngle(yAxis, command === 'left' ? -.21 : .21);
    else cameraOffset.multiplyScalar(command === 'near' ? .83 : 1.21);
    camera.position.copy(orbit.target).add(cameraOffset);
    orbit.update();
    queue();
  }

  function render(time) {
    frame = 0;
    if (!running || !width || !height || !state) return;
    if (moveCamera) {
      const u = Math.min(1, (time - moveCamera.start) / moveCamera.duration);
      const t = ease(Math.max(0, u));
      writeCamera(moveCamera.path.getPoint(t), moveCamera.fromTarget.clone().lerp(moveCamera.target, t), T.MathUtils.lerp(moveCamera.fromFov, moveCamera.fov, t));
      if (u === 1) { moveCamera = null; orbit.enabled = true; }
    }
    if (movePart) {
      const t = Math.max(0, Math.min(1, (time - movePart.start) / movePart.duration));
      mutatePose(t);
      if (t === 1) { movePart = null; mutatePose(); }
    }
    if (viewName === 'pit' && !moveCamera) {
      camera.position.x = T.MathUtils.clamp(camera.position.x, config.pit.min[0] + .08, config.pit.max[0] - .08);
      camera.position.y = T.MathUtils.clamp(camera.position.y, config.pit.min[1] + .42, config.pit.max[1] - .24);
      camera.position.z = T.MathUtils.clamp(camera.position.z, config.pit.min[2] + .22, config.pit.max[2] - .22);
      camera.lookAt(orbit.target);
    }
    sceneStage.dataset.cameraY = camera.position.y.toFixed(3);
    sceneStage.dataset.inPit = Boolean(state.inPit);
    sceneStage.dataset.hubExposed = Boolean(state.wheelRemoved && entries.get('hub-drum')?.node?.visible);
    sceneStage.dataset.wheelOff = Boolean(state.wheelRemoved);
    sceneStage.dataset.leftWheelInstalled = roots.get('wheel-front-left')?.visible ?? false;
    renderEngine.render(world, camera);
    mark();
    if (movePart || moveCamera) queue();
  }

  function pointerDown(event) {
    pointerStart = event.isPrimary && event.button === 0 && !event.shiftKey && !event.ctrlKey && !event.metaKey
      ? [event.clientX, event.clientY] : null;
  }
  function pointerUp(event) {
    if (!state || !pointerStart || Math.hypot(event.clientX - pointerStart[0], event.clientY - pointerStart[1]) > 5) return;
    const box = canvas.getBoundingClientRect();
    pointer.set((event.clientX - box.left) / box.width * 2 - 1, -(event.clientY - box.top) / box.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    for (const hit of ray.intersectObjects([model, environment], true)) {
      for (let node = hit.object; node; node = node.parent) {
        const id = node.userData.partId;
        if (entries.has(id) && activeMarkers().includes(id) && showable(entries.get(id))) { onPick(id); return; }
      }
    }
  }
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  orbit.addEventListener('change', () => { pointerStart = null; queue(); });
  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointerup', pointerUp);

  return {
    view, cameraAction,
    update(next, targets, motion, reduced) {
      const previous = state;
      state = next;
      expected = targets;
      if (motion && !reduced) {
        movePart = {...motion, previous, start: performance.now(), duration: motion.id === 'service-wheel' ? 1100 : 680};
        mutatePose(0);
      } else {
        movePart = null;
        mutatePose();
      }
      queue();
    },
    resume() { running = true; resize(); queue(); },
    pause() { running = false; cancelAnimationFrame(frame); frame = 0; },
    setReduced() {
      if (moveCamera) view(viewName, {reduced: true, targetId: viewTarget});
      if (movePart) { movePart = null; mutatePose(); queue(); }
    },
    dispose() {
      running = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      orbit.dispose();
      canvas.removeEventListener('pointerdown', pointerDown);
      canvas.removeEventListener('pointerup', pointerUp);
      world.traverse(node => {
        node.geometry?.dispose();
        for (const material of [].concat(node.material ?? [])) {
          for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
          material.dispose();
        }
      });
      renderEngine.dispose();
      hotspotLayer.replaceChildren();
    },
  };
}
