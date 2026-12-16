export const wheelStation = 'wheel-hub-workbench';
export const pitStation = 'underbody-pit';
export const wheelNuts = Array.from({length: 6}, (_, i) => `wheel-nut-${i + 1}`);
export const finalTighteningOrder = [1, 4, 2, 5, 3, 6].map(number => `wheel-nut-${number}`);
export const cardanJoints = ['cardan-joint-front', 'cardan-joint', 'cardan-joint-rear'];
export const toolIds = ['hands', 'wheel-nut-wrench', 'hub-cap-tool', 'cotter-pliers', 'hub-nut-socket'];
export const stages = {
  [wheelStation]: ['secure', 'select-wheel-tool', 'release-wheel-fasteners', 'support-front', 'remove-wheel-fasteners', 'remove-wheel', 'remove-hub-cap', 'remove-hub-cotter', 'open-hub', 'inspect-bearing', 'close-hub', 'refit-wheel', 'complete'],
  [pitStation]: ['secure', 'enter', 'inspect-shaft', 'inspect-joints', 'check-support', 'report', 'exit'],
};

// Each removable component keeps its own state; the opposite wheel is never modified.
export function createPractice(station) {
  return {
    station, index: 0, tool: 'hands', chocked: false, jacked: false, supported: false, inPit: false,
    wheelRemoved: false, nuts: wheelNuts.map(() => 'tight'), removed: [], inspectedBearing: false,
    pitSeen: [], reported: false, takingLoad: false, hubTurned: false,
  };
}

export const currentStage = state => stages[state.station][state.index] ?? 'finished';
const hubAssembly = [
  ['hub-bearing-outer', 'hands'], ['hub-washer', 'hands'], ['hub-adjuster', 'hub-nut-socket'],
  ['hub-cotter', 'cotter-pliers'], ['hub-cap', 'hub-cap-tool'],
];
const target = (id, tool = 'hands') => ({ids: [id], tool});
const nutsAt = (state, label, tool) => ({ids: wheelNuts.filter((id, i) => state.nuts[i] === label), tool});

export function expectedAction(state) {
  const stage = currentStage(state);
  if (state.station === pitStation) {
    return {
      secure: target('chock'), enter: target('pit-stairs'),
      'inspect-shaft': target(['cardan-front', 'cardan-rear'].find(id => !state.pitSeen.includes(id))),
      'inspect-joints': target(cardanJoints.find(id => !state.pitSeen.includes(id))), 'check-support': target('pit-support'),
      report: target('report-correct'), exit: target('pit-stairs'),
    }[stage] ?? {ids: []};
  }
  switch (stage) {
    case 'secure': return target('chock');
    case 'select-wheel-tool': return target('wheel-nut-wrench');
    case 'release-wheel-fasteners': return nutsAt(state, 'tight', 'wheel-nut-wrench');
    case 'support-front': return target(state.jacked ? 'front-support' : 'front-jack');
    case 'remove-wheel-fasteners': return nutsAt(state, 'loose', 'wheel-nut-wrench');
    case 'remove-wheel': return target('service-wheel');
    case 'remove-hub-cap': return target('hub-cap', 'hub-cap-tool');
    case 'remove-hub-cotter': return target('hub-cotter', 'cotter-pliers');
    case 'open-hub': return state.removed.includes('hub-adjuster') ? target('hub-washer') : target('hub-adjuster', 'hub-nut-socket');
    case 'inspect-bearing': return target('hub-bearing-outer');
    case 'close-hub': {
      const part = hubAssembly.find(([id]) => state.removed.includes(id));
      return !state.hubTurned && part[0] === 'hub-cotter' ? target('hub-drum') : target(...part);
    }
    case 'refit-wheel': return state.wheelRemoved ? target('service-wheel') : nutsAt(state, 'off', 'hands');
    case 'complete': {
      if (state.supported) return target(state.takingLoad ? 'front-support' : 'front-jack');
      if (state.jacked) return target('front-jack');
      if (state.nuts.includes('hand-set')) return target(finalTighteningOrder.find(id => state.nuts[wheelNuts.indexOf(id)] === 'hand-set'), 'wheel-nut-wrench');
      return target('finish', null);
    }
    default: return {ids: []};
  }
}

export function perform(state, id) {
  const stage = currentStage(state);
  if (stage === 'finished') return {state, code: 'finished'};
  const expected = expectedAction(state);
  if (toolIds.includes(id)) {
    const advance = stage === 'select-wheel-tool' && expected.ids.includes(id);
    const selectingRequired = id === (stage === 'select-wheel-tool' ? 'wheel-nut-wrench' : expected.tool);
    return {
      state: {...state, tool: id, index: state.index + Number(advance)},
      code: advance ? 'stage-complete' : selectingRequired ? 'tool-selected' : 'wrong-tool-selected',
      expectedTool: stage === 'select-wheel-tool' ? 'wheel-nut-wrench' : expected.tool,
    };
  }
  if (id === 'wheel-front-left') return {state, code: 'wrong-wheel'};
  if (id === 'report-wrong' && stage === 'report') return {state, code: 'wrong-report'};
  if (!expected.ids.includes(id)) {
    let code = 'wrong-order';
    if (state.station === wheelStation) {
      if (id === 'service-wheel' && !state.wheelRemoved && state.nuts.some(status => status !== 'off')) code = 'wheel-fasteners-first';
      else if (id === 'hub-adjuster' && !state.removed.includes('hub-cotter')) code = 'cotter-before-adjuster';
      else if (id === 'hub-cotter' && !state.removed.includes('hub-cap')) code = 'cap-first';
    } else if (id.startsWith('cardan-') && !state.inPit) code = 'pit-entry-first';
    return {state, code, rejected: true, expectedId: expected.ids[0]};
  }
  if (expected.tool && state.tool !== expected.tool) return {state, code: 'wrong-tool', expectedTool: expected.tool};

  const next = {...state};
  let done = true;
  if (state.station === pitStation) {
    if (stage === 'secure') next.chocked = true;
    if (stage === 'enter' || stage === 'exit') next.inPit = stage === 'enter';
    if (stage === 'inspect-shaft' || stage === 'inspect-joints' || stage === 'check-support') {
      next.pitSeen = [...state.pitSeen, id];
      done = stage === 'inspect-shaft' ? id === 'cardan-rear' : stage === 'inspect-joints' ? id === 'cardan-joint-rear' : true;
    }
    if (stage === 'report') next.reported = true;
  } else {
    const nut = wheelNuts.indexOf(id);
    if (nut >= 0) {
      const after = {'release-wheel-fasteners': 'loose', 'remove-wheel-fasteners': 'off', 'refit-wheel': 'hand-set', complete: 'tight'}[stage];
      next.nuts = state.nuts.map((status, i) => i === nut ? after : status);
      done = stage !== 'complete' && expected.ids.length === 1;
    } else if (stage === 'secure') {
      next.chocked = true;
    } else if (stage === 'support-front') {
      next.jacked = true;
      next.supported = state.jacked;
      done = next.supported;
    } else if (stage === 'remove-wheel' || stage === 'refit-wheel') {
      next.wheelRemoved = stage === 'remove-wheel';
      done = next.wheelRemoved;
    } else if (stage === 'close-hub') {
      if (id === 'hub-drum') next.hubTurned = true;
      next.removed = state.removed.filter(part => part !== id);
      done = next.removed.length === 0;
    } else if (stage === 'complete') {
      if (id === 'front-support') next.supported = false;
      if (id === 'front-jack' && state.supported) next.takingLoad = true;
      else if (id === 'front-jack') { next.jacked = false; next.takingLoad = false; }
      done = id === 'finish';
    } else {
      if (!state.removed.includes(id)) next.removed = [...state.removed, id];
      if (stage === 'inspect-bearing') next.inspectedBearing = state.removed.includes(id);
      done = stage === 'open-hub' ? id === 'hub-washer' : stage !== 'inspect-bearing' || next.inspectedBearing;
    }
  }
  if (done) next.index++;
  return {state: next, code: done ? 'stage-complete' : 'action-complete', motion: {id, stage, tool: state.tool}};
}

// A link into the middle of a procedure starts with its prerequisite operations applied.
export function setupForStage(station, stage) {
  let state = createPractice(station);
  const targetIndex = stages[station].indexOf(stage);
  while (state.index < targetIndex) {
    const {ids, tool} = expectedAction(state);
    const id = ids[0];
    if (tool && state.tool !== tool && !toolIds.includes(id)) state = perform(state, tool).state;
    state = perform(state, id).state;
  }
  return state;
}
