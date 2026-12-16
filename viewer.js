import * as T from 'three';
import {GLTFLoader} from './vendor/three/loaders/GLTFLoader.js';
import {OrbitControls} from './vendor/three/controls/OrbitControls.js';
import {MeshoptDecoder} from './vendor/three/libs/meshopt_decoder.module.js';
import {createGuidedTools, guidedToolLabels} from './guided-tools.mjs';

const shellParts = {chassis: ['cab', 'cargo-bed']};
const chassisCover = {
  engine: ['cab', 'radiator'], 'oil-pan': ['cab', 'radiator', 'front-wheels'],
  clutch: ['cab', 'frame'], 'clutch-disc': ['cab', 'frame', 'clutch'],
  gearbox: ['cab', 'frame'], cardan: ['cab', 'cargo-bed', 'frame'],
  'cardan-front': ['cab', 'cargo-bed', 'frame'], 'cardan-joint': ['cargo-bed', 'frame'],
  'cardan-rear': ['cargo-bed', 'frame', 'fuel'], differential: ['cargo-bed', 'rear-axle'],
  'front-hubs': ['front-wheels'], 'front-hub-bearing': ['front-wheels', 'front-hubs'],
  'rear-hubs': ['cargo-bed', 'rear-wheels'], 'rear-hub-bearing': ['cargo-bed', 'rear-wheels', 'rear-hubs'],
  'front-springs': ['cab', 'front-wheels'], 'rear-springs': ['cargo-bed', 'rear-wheels'],
  steering: ['cab', 'front-wheels'], 'tie-rod': ['cab', 'front-wheels'],
  'front-axle': ['cab'], 'rear-axle': ['cargo-bed'],
};
const viewDirections = {underside: [1, -.62, .68], front: [.13, .22, -1], side: [1, .14, -.19]};
const gearVisuals = new Set(['operate', 'shift', 'choose', 'measure', 'set']);
const cameraFov = 33;
const contextParts = new Set(['cab', 'cargo-bed', 'frame', 'front-wheels', 'rear-wheels']);
const faintMaterials = {ghost: .26, dim: .085, 'truck-body': .16, 'truck-frame': .095};
const ghostStencil = {ghost: 2, dim: 2, 'truck-body': 4, 'truck-frame': 4};
const gearboxMove = {N: 0, 1: .047, 2: .019, 3: -.021, 4: -.038, R: .06};
const standardHotspots = {
  chassis: ['cab', 'cargo-bed', 'engine', 'gearbox', 'cardan', 'front-wheels', 'rear-axle'],
  engine: ['crankshaft', 'piston-1', 'piston-5', 'spark-plug', 'intake-valve', 'exhaust-valve'],
  gearbox: ['input-shaft', 'output-shaft', 'countershaft', 'selector', 'gear-train'],
};

export function createViewer(canvas, context, hotspotLayer, onSelect) {
  const renderer = new T.WebGLRenderer({canvas, context, alpha: true, antialias: true, stencil: true});
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;

  const world = new T.Scene();
  const camera = new T.PerspectiveCamera(cameraFov, 1, .015, 100);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = false;
  orbit.enablePan = true;
  orbit.maxPolarAngle = Math.PI * .83;
  world.add(new T.HemisphereLight(0xfff8e9, 0x839298, 1.85));
  for (const [color, power, position] of [
    [0xfff5dc, 2.25, [3, 7, -4]], [0xd5e7ff, 1.5, [-4, 3, 4]], [0xfff2e4, 1, [4, 1, 7]],
  ]) {
    const lamp = new T.DirectionalLight(color, power);
    lamp.position.set(...position);
    world.add(lamp);
  }

  const floor = document.createElement('canvas');
  floor.width = floor.height = 96;
  const floorPaint = floor.getContext('2d');
  const gradient = floorPaint.createRadialGradient(48, 48, 2, 48, 48, 48);
  gradient.addColorStop(0, 'rgba(40,54,51,.23)');
  gradient.addColorStop(.42, 'rgba(40,54,51,.12)');
  gradient.addColorStop(1, 'rgba(40,54,51,0)');
  floorPaint.fillStyle = gradient;
  floorPaint.fillRect(0, 0, 96, 96);
  const ground = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({
    map: new T.CanvasTexture(floor), transparent: true, depthWrite: false,
  }));
  ground.rotation.x = -Math.PI / 2;
  world.add(ground);

  const environment = new T.Scene();
  environment.background = new T.Color(0x9caca8);
  for (const [color, size, position, intensity] of [
    [0xf7eee3, [3, 5], [-3, 3, 2], 2.2],
    [0xfffdfa, [3, 4], [1, 4, 0], 2.2],
    [0xdae9ff, [3, 4], [1, 0, -4], 1.3],
  ]) {
    const panel = new T.Mesh(new T.PlaneGeometry(...size), new T.MeshBasicMaterial({color, side: T.DoubleSide}));
    panel.material.color.multiplyScalar(intensity);
    panel.position.set(...position);
    panel.lookAt(0, 0, 0);
    environment.add(panel);
  }
  const pmrem = new T.PMREMGenerator(renderer);
  const reflectedLight = pmrem.fromScene(environment, .12);
  world.environment = reflectedLight.texture;
  world.environmentIntensity = .65;
  pmrem.dispose();
  release(environment);

  const truckContext = new T.Group();
  truckContext.name = 'Installed chassis context';
  world.add(truckContext);
  const guidedTools = createGuidedTools(world);
  let toolEntries = new Map();

  const flow = new T.Group();
  world.add(flow);
  const arrows = Array.from({length: 7}, () => new T.ArrowHelper(new T.Vector3(0, 0, 1), new T.Vector3(), 1, 0xd6f789));
  flow.add(...arrows);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const cached = new Map();
  const ray = new T.Raycaster();
  const pointer = new T.Vector2();
  const cameraOffset = new T.Vector3();
  const yAxis = new T.Vector3(0, 1, 0);
  const direction = new T.Vector3();
  const point = new T.Vector3();
  const bounds = new T.Box3();
  const styles = new Map();
  const quaternion = new T.Quaternion();
  const boxCenter = new T.Vector3();
  const boxSize = new T.Vector3();
  const axisRight = new T.Vector3();
  const axisUp = new T.Vector3();
  const projected = new T.Vector3();
  const projectedBounds = new T.Box3();
  const projectedCorners = [];
  const corners = [-1, 1];
  let current, active = false, disposed = false, loadVersion = 0;
  let width = 0, height = 0, raf = 0, pointerDown, adjustedView = false;

  async function fetchModel(id, manifest) {
    const gltf = await loader.loadAsync(new URL(manifest.url, import.meta.url).href);
    const {scene: root, animations} = gltf;
    if (disposed) { release(root); return; }
    root.updateMatrixWorld(true);
    const entries = new Map();
    root.traverse(node => {
      const partId = node.userData.partId;
      if (!partId) return;
      const part = manifest.parts.find(part => part.id === partId);
      const worldHotspot = part?.hotspot ?? node.userData.hotspot;
      const local = Array.isArray(worldHotspot) ? node.worldToLocal(new T.Vector3(...worldHotspot)) : new T.Vector3();
      if (['spark', 'combustion', 'intake-flow', 'exhaust-flow'].includes(partId)) local.multiply(node.scale);
      entries.set(partId, {node, part, local, start: node.position.clone(), rotation: node.quaternion.clone(), visible: node.visible});
    });
    const mixer = new T.AnimationMixer(root);
    const cycle = animations.find(clip => clip.name === 'four-stroke');
    const wheel = animations.find(clip => clip.name === 'wheel-rotation');
    if (cycle) mixer.clipAction(cycle).setLoop(T.LoopOnce, 1).clampWhenFinished = true;
    if (cycle) mixer.clipAction(cycle).play();
    if (wheel) mixer.clipAction(wheel).play();
    const surfaces = [];
    root.traverse(node => {
      if (!node.isMesh) return;
      surfaces.push({node, ids: partPath(node), material: node.material, pose: node.matrixWorld.clone()});
    });
    return {id, root, entries, manifest, mixer, cycle, wheel, surfaces, buttons: new Map(), reveal: 'guided'};
  }

  function queueRender() {
    if (active && !raf) raf = requestAnimationFrame(render);
  }

  function render() {
    raf = 0;
    if (!active || !current || !width || !height) return;
    renderer.render(world, camera);
    const buttons = [...current.buttons.values()].sort((a, b) => Number(b.target) - Number(a.target) || Number(b.active) - Number(a.active));
    const displayed = [];
    for (const {entry, button, target} of buttons) {
      if (!visible(entry.node)) { button.hidden = true; continue; }
      point.copy(entry.local);
      entry.node.localToWorld(point).project(camera);
      const x = (point.x + 1) * width / 2;
      const y = (1 - point.y) * height / 2;
      const tooClose = displayed.some(([otherX, otherY]) => Math.hypot(x - otherX, y - otherY) < 38);
      button.hidden = point.z < -1 || point.z > 1 || x < 20 || x > width - 20 || y < 24 || y > height - 23 || tooClose;
      if (button.hidden) continue;
      displayed.push([x, y]);
      button.style.left = `${x}px`;
      button.style.top = `${y}px`;
      if (target) {
        const labelWidth = button.firstElementChild.offsetWidth || 135;
        const left = x > width / 2 && x + labelWidth + 26 > width;
        button.classList.toggle('marker-left', left);
        button.style.setProperty('--marker-max-width', `${Math.max(85, (left ? x : width - x) - 25)}px`);
      }
    }
  }

  function visible(node) {
    for (let ancestor = node; ancestor; ancestor = ancestor.parent) if (!ancestor.visible) return false;
    return true;
  }

  function partPath(object) {
    const path = [];
    for (let node = object; node; node = node.parent) if (node.userData.partId) path.push(node.userData.partId);
    return path;
  }

  function entryFor(id) {
    return toolEntries.get(id) ?? current.entries.get(id);
  }

  function resize() {
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    if (!nextWidth || !nextHeight || (width === nextWidth && height === nextHeight)) return;
    width = nextWidth;
    height = nextHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (current && !adjustedView) resetView();
    queueRender();
  }

  function addCorners(box, matrix) {
    for (const x of corners) for (const y of corners) for (const z of corners) {
      const corner = new T.Vector3(x < 0 ? box.min.x : box.max.x, y < 0 ? box.min.y : box.max.y, z < 0 ? box.min.z : box.max.z);
      if (matrix) corner.applyMatrix4(matrix);
      projectedCorners.push(corner);
    }
  }

  function frameProjection(look) {
    axisRight.crossVectors(yAxis, look).normalize();
    axisUp.crossVectors(look, axisRight).normalize();
    projectedBounds.makeEmpty();
    for (const item of projectedCorners) {
      item.set(item.dot(axisRight), item.dot(axisUp), item.dot(look));
      projectedBounds.expandByPoint(item);
    }
    projectedBounds.getCenter(projected);
    projectedBounds.getSize(boxSize);
    const slope = Math.tan(camera.fov * Math.PI / 360);
    let distance = 0;
    for (const corner of projectedCorners) {
      const widthDistance = Math.abs(corner.x - projected.x) / (slope * camera.aspect * .91);
      const heightDistance = Math.abs(corner.y - projected.y) / (slope * .83);
      distance = Math.max(distance, corner.z - projected.z + Math.max(widthDistance, heightDistance));
    }
    projectedCorners.length = 0;
    orbit.target.copy(axisRight).multiplyScalar(projected.x).addScaledVector(axisUp, projected.y).addScaledVector(look, projected.z);
    camera.position.copy(orbit.target).addScaledVector(look, distance);
    orbit.minDistance = Math.max(.035, boxSize.length() * .11);
    const contextDistance = current.id === 'chassis' ? 0 : 13;
    orbit.maxDistance = Math.max(distance * 3, boxSize.length() * 4, contextDistance);
    orbit.update();
    queueRender();
  }

  function resetView() {
    if (!current) return;
    adjustedView = false;
    const {position, target} = current.manifest.camera;
    const guidedView = current.frame?.guidedView;
    camera.fov = guidedView === 'cab' ? 66 : cameraFov;
    camera.updateProjectionMatrix();
    if (guidedView === 'cab') {
      camera.position.set(.56, 1.075, 2.227);
      orbit.target.set(-.19, .67, 1.55);
      orbit.minDistance = .20;
      orbit.maxDistance = 2.4;
      orbit.update();
      queueRender();
      return;
    }
    if (viewDirections[guidedView]) cameraOffset.fromArray(viewDirections[guidedView]);
    else cameraOffset.fromArray(position).sub(direction.fromArray(target));
    if (current.id === 'chassis' && guidedView === 'front') {
      bounds.min.set(-1.28, -.9, .18);
      bounds.max.set(1.28, .42, 1.5);
      addCorners(bounds);
    } else for (const {node} of current.surfaces) {
      if (!visible(node) || current.id !== 'chassis' && node.userData.guidedGhost) continue;
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
      addCorners(node.geometry.boundingBox, node.matrixWorld);
    }
    const tool = toolEntries.get(current.frame?.guidedTarget);
    tool?.node.traverseVisible(node => {
      if (!node.isMesh) return;
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
      addCorners(node.geometry.boundingBox, node.matrixWorld);
    });
    if (!projectedCorners.length) {
      const {min, max} = current.manifest.bounds;
      bounds.min.fromArray(min);
      bounds.max.fromArray(max);
      addCorners(bounds);
    }
    frameProjection(cameraOffset.normalize());
  }

  function cameraAction(command) {
    if (!current) return;
    if (command === 'reset') return resetView();
    adjustedView = true;
    if (command === 'focus') {
      const selected = entryFor(current.frame?.selectedPart || current.frame?.guidedTarget);
      if (!selected || !visible(selected.node)) return;
      bounds.setFromObject(selected.node);
      if (bounds.isEmpty()) return;
      bounds.getCenter(boxCenter);
      bounds.getSize(boxSize);
      const margin = current.id === 'chassis' ? Math.max(boxSize.length() * .15, .26) : .15;
      bounds.expandByScalar(margin);
      cameraOffset.copy(camera.position).sub(orbit.target).normalize();
      addCorners(bounds);
      frameProjection(cameraOffset);
      return;
    }
    cameraOffset.copy(camera.position).sub(orbit.target);
    if (command === 'left' || command === 'right') cameraOffset.applyAxisAngle(yAxis, command === 'left' ? -.28 : .28);
    else cameraOffset.multiplyScalar(command === 'near' ? .82 : 1.21);
    camera.position.copy(orbit.target).add(cameraOffset);
    orbit.update();
    queueRender();
  }

  function markHotspots(frame) {
    const {selectedPart, guidedTarget, guidedMarker, guidedView} = frame;
    const neighbors = guidedView === 'cab' ? ['steering-wheel', 'cab-dashboard', 'cab-seat']
      : guidedView === 'overview' ? [] : current.context ? frame.step.partIds : standardHotspots[current.id];
    const ids = [...new Set([guidedTarget, selectedPart, ...neighbors])];
    const displayed = ids.filter(id => id && entryFor(id)?.part).slice(0, guidedTarget ? 4 : 7);
    if (displayed.length !== current.buttons.size || displayed.some(id => !current.buttons.has(id))) {
      current.buttons.clear();
      for (const id of displayed) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'hotspot';
        button.dataset.partId = id;
        const label = document.createElement('span');
        label.setAttribute('aria-hidden', 'true');
        button.append(label);
        button.addEventListener('click', event => {
          const keyboard = event.detail === 0;
          onSelect(id, {keyboard, focusControl: keyboard || width < 720});
        });
        current.buttons.set(id, {button, label});
      }
      hotspotLayer.replaceChildren(...[...current.buttons.values()].map(({button}) => button));
    }
    for (const [id, marker] of current.buttons) {
      marker.entry = entryFor(id);
      marker.target = id === guidedTarget;
      marker.active = id === selectedPart;
      marker.button.classList.toggle('is-target', marker.target);
      const label = marker.target && guidedMarker ? guidedMarker : marker.entry.part.label;
      marker.button.setAttribute('aria-label', label);
      if (marker.target) marker.button.removeAttribute('aria-pressed');
      else marker.button.setAttribute('aria-pressed', marker.active);
      if (marker.label.textContent !== label) marker.label.textContent = label;
    }
  }

  function materialStyle(original, style) {
    let variants = styles.get(original);
    if (!variants) {
      variants = new Map();
      styles.set(original, variants);
    }
    if (variants.has(style)) return variants.get(style);
    const material = original.clone();
    material.stencilWrite = true;
    if (style === 'highlight') {
      material.color?.set(0xb9691a);
      material.emissive?.set(0xd79527);
      material.emissiveIntensity = .30;
      material.stencilRef = 1;
      material.stencilWriteMask = 1;
      material.stencilZPass = T.ReplaceStencilOp;
    } else {
      material.transparent = true;
      material.depthWrite = false;
      material.side = T.FrontSide;
      material.opacity = faintMaterials[style] * original.opacity;
      // A chassis or housing contributes one translucent layer at each pixel.
      // Both layers leave the visible face of the selected part untinted.
      const layer = ghostStencil[style];
      material.stencilFunc = T.EqualStencilFunc;
      material.stencilFuncMask = 1 | layer;
      material.stencilWriteMask = layer;
      material.stencilZPass = T.InvertStencilOp;
    }
    variants.set(style, material);
    return material;
  }

  function applyReveal(frame) {
    const target = frame.guidedTarget || frame.selectedPart || frame.guidedAction?.targets?.[0];
    const handSelected = frame.selectedPart;
    const tool = toolEntries.get(target);
    const anchor = tool?.node.userData.anchorPart ?? target;
    const shells = current.manifest.defaultHidden?.length ? current.manifest.defaultHidden : shellParts[current.id] ?? [];
    const ghosts = new Set();
    if (current.reveal === 'transparent') {
      for (const shell of [...shells, ...(chassisCover[anchor] ?? [])]) ghosts.add(shell);
    } else if (current.reveal === 'guided' && !['overview', 'cab'].includes(frame.guidedView)) {
      if (current.id !== 'chassis') for (const shell of shells) {
        if (shell !== anchor) ghosts.add(shell);
      }
      else for (const cover of chassisCover[anchor] ?? []) ghosts.add(cover);
    }
    current.shellTransparent = ghosts.size > 0;
    truckContext.visible = current.id !== 'chassis' && current.reveal !== 'isolated';
    for (const {node, ids, material} of current.surfaces) {
      const role = ids.find(id => current.entries.get(id)?.part) ?? ids[0];
      const isTarget = target && ids.includes(target);
      const isAnchor = anchor && ids.includes(anchor);
      let style;
      if ((isTarget && frame.guidedView !== 'overview') || handSelected && ids.includes(handSelected)) style = 'highlight';
      else if (current.reveal === 'isolated' && !isAnchor) style = 'dim';
      else if (ids.some(id => ghosts.has(id)) && !isAnchor && (role !== 'oil-pan' || frame.lessonId !== 'engine-oil')) style = 'ghost';
      node.userData.guidedGhost = style === 'dim' || style === 'ghost';
      node.material = !style ? material : Array.isArray(material)
        ? material.map(item => materialStyle(item, style))
        : materialStyle(material, style);
    }
  }

  function placeTruckContext(chassis, detailedModel) {
    truckContext.clear();
    const pose = detailedModel.manifest.installedPose;
    if (!pose) return;
    // Keep service tools in model coordinates and transform the installed truck into that frame.
    truckContext.quaternion.fromArray(pose.rotation).invert();
    truckContext.position.fromArray(pose.translation).negate().applyQuaternion(truckContext.quaternion);
    for (const {node, ids, material, pose} of chassis.surfaces) {
      if (!ids.some(id => contextParts.has(id))) continue;
      const style = ids.includes('cab') || ids.includes('cargo-bed') ? 'truck-body' : 'truck-frame';
      const ghost = new T.Mesh(node.geometry, Array.isArray(material)
        ? material.map(item => materialStyle(item, style))
        : materialStyle(material, style));
      ghost.renderOrder = style === 'truck-body' ? 3 : 4;
      ghost.matrixAutoUpdate = false;
      ghost.matrix.copy(pose);
      truckContext.add(ghost);
    }
    truckContext.updateMatrixWorld(true);
  }

  function locate(id, target) {
    const entry = entryFor(id);
    return entry ? entry.node.localToWorld(target.copy(entry.local)) : null;
  }

  function spin(id, amount, axis) {
    const entry = current.entries.get(id);
    if (!entry) return;
    const actual = axis ?? entry.node.userData.animationAxis ?? [0, 0, 1];
    direction.fromArray(actual).normalize();
    entry.node.quaternion.copy(entry.rotation).multiply(quaternion.setFromAxisAngle(direction, amount));
  }

  function move(id, x = 0, y = 0, z = 0) {
    const entry = current.entries.get(id);
    if (entry) entry.node.position.copy(entry.start).add(direction.set(x, y, z));
  }

  function applyGear(state, selectorProgress, driveProgress) {
    const rotation = driveProgress * Math.PI * 4;
    const reverse = state.direction === 'reverse';
    spin('input-shaft', rotation);
    const counter = rotation * 17 / 41;
    const output = rotation / (state.ratio ?? Number.POSITIVE_INFINITY) * (reverse ? -1 : 1);
    spin('countershaft', -counter);
    spin('gear-second', counter * 25 / 32);
    spin('gear-third', counter * 34 / 24);
    spin('gear-first', output);
    spin('gear-reverse', reverse ? counter : 0);
    spin('output-shaft', output);
    move('selector', 0, 0, (gearboxMove[state.gear] ?? 0) * Math.min(selectorProgress * 2.5, 1));
  }

  function driveFlow(path, progress) {
    const positions = path.map(id => locate(id, new T.Vector3())).filter(Boolean);
    for (let i = 0; i < arrows.length; i++) {
      const arrow = arrows[i];
      const origin = positions[i];
      const tip = positions[i + 1];
      arrow.visible = Boolean(tip);
      if (!tip) continue;
      direction.copy(tip).sub(origin);
      const length = direction.length();
      if (length < .005) { arrow.visible = false; continue; }
      const fraction = Math.min(1, Math.max(.15, (progress - .1 * i) * 1.55));
      arrow.position.copy(origin);
      arrow.position.y += current.id === 'chassis' ? .23 : .035;
      arrow.setDirection(direction.normalize());
      arrow.setLength(length * fraction * .92, Math.min(.13, length * .35), Math.min(.08, length * .2));
    }
  }

  function update(frame) {
    if (!current || current.id !== frame.model) return;
    const {step, angle, progress, lessonId, guidedKey, guidedAction, completedActions} = frame;
    const prior = current.frame;
    const newGuidance = prior?.guidedKey !== guidedKey;
    if (newGuidance) current.reveal = 'guided';
    current.context = current.id === step.demo.state.model;
    current.frame = frame;
    const {kind, state} = step.demo;
    const demoStarted = Boolean(progress || completedActions.some(action => gearVisuals.has(action.type)));
    for (const item of current.entries.values()) {
      item.node.position.copy(item.start);
      item.node.quaternion.copy(item.rotation);
      item.node.visible = item.visible;
    }
    if (current.cycle) {
      const turns = current.context && demoStarted && ['identify-v8', 'crank-and-read'].includes(state.stage);
      const crank = turns && !guidedAction?.angle ? progress * 720 : angle;
      current.mixer.setTime(Math.min(current.cycle.duration - .00001, Math.max(0, crank / 720 * current.cycle.duration)));
      if (kind !== 'cycle') for (const part of ['spark', 'combustion', 'intake-flow', 'exhaust-flow']) {
        const entry = current.entries.get(part);
        if (entry) entry.node.visible = false;
      }
    }
    if (current.wheel) {
      const rolling = current.context && kind === 'power-flow' && state.path?.includes('rear-wheels');
      current.mixer.setTime(rolling ? current.wheel.duration * progress * .85 : 0);
    }
    if (current.context) {
      if (kind === 'gear') {
        const shift = completedActions.some(action => action.effect === 'gear-select') ? 1
          : guidedAction?.effect === 'gear-select' ? frame.guidedProgress : 0;
        const drive = completedActions.some(action => action.effect === 'gear-drive') ? 1
          : guidedAction?.effect === 'gear-drive' ? frame.guidedProgress : 0;
        applyGear(state, shift, drive);
      }
      const cardanDrive = lessonId === 'driveline' && state.path?.some(id => id.startsWith('cardan'));
      if (cardanDrive || lessonId === 'cardan-service' && state.stage === 'balance') {
        spin('cardan-front', progress * Math.PI * 4);
        spin('cardan-rear', progress * Math.PI * 4);
      }
    }
    current.root.updateMatrixWorld(true);
    toolEntries = guidedTools.update({
      model: current.id, lessonId, stepId: step.id, action: guidedAction, completed: completedActions,
      progress: frame.guidedProgress, camera, locate, move, spin, getEntry: id => current.entries.get(id),
    });
    applyReveal(frame);
    current.root.updateMatrixWorld(true);
    const flowing = current.context && (demoStarted || completedActions.length > 0) && !frame.guidedTarget;
    driveFlow(flowing ? state.path ?? [] : [], progress);
    markHotspots(frame);
    if (newGuidance && (!prior || prior.step.id !== step.id || prior.guidedView !== frame.guidedView)) {
      resetView();
    } else if (frame.guidedTarget && frame.guidedTarget !== prior?.guidedTarget) {
      const target = entryFor(frame.guidedTarget);
      if (target) {
        target.node.localToWorld(point.copy(target.local)).project(camera);
        if (Math.abs(point.x) > .84 || Math.abs(point.y) > .80 || point.z < -1 || point.z > 1) resetView();
      }
    }
    queueRender();
  }

  function onPointerDown(event) {
    // OrbitControls reverses the left/right drag actions when a modifier is held.
    const modified = event.shiftKey || event.ctrlKey || event.metaKey;
    orbit.mouseButtons.LEFT = orbit.touches.ONE === T.TOUCH.PAN && !modified ? T.MOUSE.PAN : T.MOUSE.ROTATE;
    orbit.mouseButtons.RIGHT = modified ? T.MOUSE.ROTATE : T.MOUSE.PAN;
    pointerDown = event.isPrimary && event.button === 0 && !event.shiftKey && !event.ctrlKey && !event.metaKey
      ? [event.clientX, event.clientY] : null;
  }

  function onPointerUp(event) {
    const start = pointerDown;
    pointerDown = null;
    if (!current || !start || event.button !== 0 || Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5) return;
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    ray.setFromCamera(pointer, camera);
    const target = current.frame?.guidedTarget;
    for (const hit of ray.intersectObjects([current.root, guidedTools.root], true)) {
      if (!visible(hit.object) || hit.object.userData.guidedGhost) continue;
      const ids = partPath(hit.object);
      let id = ids.includes(target) ? target : ids.find(item => entryFor(item)?.part);
      if (current.frame?.guidedView === 'overview' && target === 'engine' && id === 'cab' && hit.point.z < 1.12 && hit.point.y < .90) id = target;
      if (id) {
        onSelect(id, {focusControl: width < 720});
        return;
      }
    }
    onSelect('');
  }

  function release(root) {
    root.traverse(node => {
      if (node.geometry) node.geometry.dispose();
      if (node.material) for (const material of [].concat(node.material)) {
        for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
        material.dispose();
      }
    });
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  orbit.addEventListener('change', () => { pointerDown = null; queueRender(); });
  orbit.addEventListener('start', () => { adjustedView = true; });
  canvas.addEventListener('pointerdown', onPointerDown, true);
  canvas.addEventListener('pointerup', onPointerUp);

  return {
    get model() { return current?.id; },
    get reveal() { return current?.reveal; },
    get shellTransparent() { return current?.shellTransparent; },
    partLabel(id) { return current?.entries.get(id)?.part?.label ?? guidedToolLabels[id]; },
    async load(id, manifest, chassisManifest) {
      const request = ++loadVersion;
      if (current?.id === id) return true;
      function obtain(modelId, description) {
        if (!cached.has(modelId)) cached.set(modelId, fetchModel(modelId, description).catch(error => {
          cached.delete(modelId);
          throw error;
        }));
        return cached.get(modelId);
      }
      const [loaded, chassis] = await Promise.all([
        obtain(id, manifest), id === 'chassis' ? null : obtain('chassis', chassisManifest),
      ]);
      if (request !== loadVersion || disposed || !loaded) return false;
      if (current) world.remove(current.root);
      current = loaded;
      current.frame = null;
      current.buttons.clear();
      hotspotLayer.replaceChildren();
      world.add(loaded.root);
      toolEntries = new Map();
      if (chassis) placeTruckContext(chassis, loaded);
      else truckContext.clear();
      bounds.min.fromArray(manifest.bounds.min);
      bounds.max.fromArray(manifest.bounds.max);
      bounds.getCenter(boxCenter);
      bounds.getSize(boxSize);
      ground.visible = id === 'chassis';
      ground.position.set(boxCenter.x, bounds.min.y - .008, boxCenter.z);
      ground.scale.set(boxSize.x * 1.68, boxSize.z * 1.28, 1);
      resetView();
      return true;
    },
    update,
    cameraAction,
    setPanDrag(enabled) {
      orbit.touches.ONE = enabled ? T.TOUCH.PAN : T.TOUCH.ROTATE;
    },
    toggleReveal(style) {
      if (!current?.frame) return;
      if (style === 'transparent') current.reveal = current.shellTransparent ? 'opaque' : 'transparent';
      else current.reveal = current.reveal === style ? 'guided' : style;
      applyReveal(current.frame);
      queueRender();
    },
    resume() { active = true; resize(); queueRender(); },
    suspend() { active = false; cancelAnimationFrame(raf); raf = 0; },
    dispose() {
      active = false;
      disposed = true;
      cancelAnimationFrame(raf);
      orbit.dispose();
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown, true);
      canvas.removeEventListener('pointerup', onPointerUp);
      for (const promise of cached.values()) promise.then(model => { if (model) release(model.root); }, () => {});
      if (current) world.remove(current.root);
      truckContext.clear();
      guidedTools.dispose();
      release(world);
      reflectedLight.dispose();
      for (const variants of styles.values()) for (const material of variants.values()) material.dispose();
      renderer.dispose();
      hotspotLayer.replaceChildren();
    },
  };
}
