import {language, t} from './language.mjs';
import {cyclePose, gearLabels, measurementRows, measurementText} from './motion.js';

const colors = {
  steel: '#89aa9b', outline: '#c4d9ce', body: '#315b50', dark: '#172c27', bright: '#d6f789',
  cyan: '#72e1de', orange: '#ffb86b', red: '#ff9079', label: '#e5f1e7', dim: '#a8c0b3', grid: '#355348',
};

function drawing(context) {
  const {steel, outline, body, dark, bright, label, dim} = colors;
  const line = (points, color = outline, width = 2) => {
    context.beginPath();
    points.forEach(([x, y], i) => i ? context.lineTo(x, y) : context.moveTo(x, y));
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.stroke();
  };
  const circle = (x, y, radius, fill = dark, border = outline, width = 2) => {
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = fill;
    context.fill();
    if (border) {
      context.strokeStyle = border;
      context.lineWidth = width;
      context.stroke();
    }
  };
  const rect = (x, y, w, h, fill = body, border = outline, radius = 4) => {
    context.beginPath();
    context.roundRect(x, y, w, h, radius);
    context.fillStyle = fill;
    context.fill();
    if (border) {
      context.strokeStyle = border;
      context.lineWidth = 2;
      context.stroke();
    }
  };
  const text = (value, x, y, color = label, size = 21, align = 'center') => {
    context.fillStyle = color;
    context.textAlign = align;
    context.font = `650 ${size}px system-ui, sans-serif`;
    context.fillText(value, x, y, 580);
  };
  const arrow = (x, y, endX, endY, color = bright, width = 3) => {
    const angle = Math.atan2(endY - y, endX - x);
    const distance = Math.min(13, Math.hypot(endX - x, endY - y) * .32);
    line([[x, y], [endX, endY]], color, width);
    line([
      [endX - distance * Math.cos(angle - .58), endY - distance * Math.sin(angle - .58)],
      [endX, endY],
      [endX - distance * Math.cos(angle + .58), endY - distance * Math.sin(angle + .58)],
    ], color, width);
  };
  const legend = (value, color = dim) => text(value, 320, 365, color, 19);
  const rotation = (x, y, angle, draw) => {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    draw();
    context.restore();
  };
  const gear = (x, y, radius, phase, active = false) => {
    const color = active ? bright : steel;
    rotation(x, y, phase, () => {
      const count = radius > 34 ? 14 : 11;
      for (let n = 0; n < count; n++) {
        rotation(0, 0, n * Math.PI * 2 / count, () => rect(-4, -radius - 6, 8, 11, color, null, 2));
      }
      circle(0, 0, radius, body, color);
      circle(0, 0, radius * .27, dark, color);
      line([[0, -radius * .55], [0, -radius * .83]], color, 3);
    });
  };
  return {arrow, circle, gear, legend, line, rect, rotation, text};
}

function engineBank(d, data) {
  const {bright, steel, body, dark, cyan, dim} = colors;
  const {angle, selectedPart, progress, step} = data;
  const order = step.demo.state.firingOrder ?? [1, 5, 4, 2, 6, 3, 7, 8];
  const lastFired = order[Math.floor((((angle - 360) % 720 + 720) % 720) / 90)];
  d.line([[120, 313], [520, 313]], steel, 8);
  for (const [bank, first] of [[-1, 1], [1, 5]]) {
    const x = bank < 0 ? 190 : 450;
    d.text(bank < 0 ? t('Циліндри 1–4') : t('Циліндри 5–8'), x, 94, dim, 23);
    for (let i = 0; i < 4; i++) {
      const cylinder = first + i;
      const y = 124 + i * 44;
      const active = selectedPart === `piston-${cylinder}` || (step.demo.state.stage === 'firing-order' && lastFired === cylinder);
      d.line([[x + bank * 17, y + 20], [320, 313]], active ? bright : steel, 3);
      d.rect(x - 64, y - 10, 128, 32, body, active ? bright : steel, 7);
      d.rect(x - 53 + (active ? Math.sin(progress * Math.PI) * 15 : 0), y - 2, 45, 16, active ? bright : steel, null, 3);
      d.text(String(cylinder), x + 36, y + 14, active ? bright : cyan, 21);
    }
  }
  d.circle(320, 313, 24, dark, bright, 3);
  const theta = angle * Math.PI / 180 + progress * Math.PI * 2;
  d.line([[320, 313], [320 + 16 * Math.cos(theta), 313 + 16 * Math.sin(theta)]], bright, 4);
  d.legend(step.demo.state.stage === 'firing-order' ? t("Порядок роботи  {0}", order.join(' · ')) : t('Два ряди циліндрів · спільний колінчастий вал'));
}

function cylinder(d, data) {
  const {bright, outline, steel, body, dark, cyan, orange, red, dim} = colors;
  const {step, angle, selectedPart} = data;
  const stage = step.demo.state.stage;
  if (stage === 'identify-v8' || stage === 'firing-order') return engineBank(d, data);
  const pose = cyclePose(angle);
  const piston = 151 + 93 * pose.displacement;
  const seal = selectedPart === 'cylinder-cutaway' ? bright : outline;
  d.rect(245, 106, 150, 151, dark, seal, 10);
  if (pose.phase === 0 || pose.phase === 2 || pose.phase === 3) {
    const shade = ['#2b5b58', null, '#724528', '#51443d'][pose.phase];
    d.rect(253, 119, 134, piston - 115, shade, null, 5);
  }
  const inletY = 114 + 23 * pose.intake;
  const outletY = 114 + 23 * pose.exhaust;
  d.line([[280, 62], [280, inletY]], selectedPart === 'intake-valve' ? bright : steel, 8);
  d.line([[267, inletY], [293, inletY]], pose.intake > .02 ? cyan : outline, 7);
  d.line([[361, 62], [361, outletY]], selectedPart === 'exhaust-valve' ? bright : steel, 8);
  d.line([[348, outletY], [374, outletY]], pose.exhaust > .02 ? orange : outline, 7);
  d.rect(311, 54, 18, 59, outline, steel);
  if (pose.spark || pose.phase === 2 && pose.angle < 425) {
    d.line([[322, 106], [314, 125], [328, 121], [317, 136]], pose.spark ? bright : orange, 4);
  }
  d.rect(255, piston, 130, 23, steel, selectedPart === 'piston-1' ? bright : outline, 4);
  d.line([[257, piston + 6], [383, piston + 6]], body, 3);
  const pin = [320 + 22 * Math.sin(pose.theta), 305 - 19 * Math.cos(pose.theta)];
  d.circle(320, 305, 32, body, steel, 3);
  d.line([[320, piston + 20], pin], selectedPart === 'rod-1' ? bright : steel, 9);
  d.circle(...pin, 7, orange, null);
  d.circle(320, 305, 6, dark, bright);
  d.text(t('Впуск'), 169, 99, pose.phase === 0 ? cyan : dim);
  d.text(t('Випуск'), 471, 99, pose.phase === 3 ? orange : dim);
  if (pose.intake > .02) d.arrow(162, 124, 255, 157, cyan, 4);
  if (pose.exhaust > .02) d.arrow(382, 157, 476, 124, orange, 4);
  if (pose.phase === 1 || pose.phase === 2) d.arrow(443, 191, 443, pose.phase === 1 ? 145 : 237, pose.phase === 1 ? cyan : red);
  d.legend(`${pose.label} · ${Math.round(angle)}°`, bright);
}

function wheelPair(d, x, y, angle, selected) {
  const {body, steel, outline, bright} = colors;
  d.rotation(x, y, angle, () => {
    d.rect(-20, -32, 40, 64, '#202d30', selected ? bright : steel, 8);
    d.rect(-11, -23, 22, 46, body, outline, 5);
  });
}

function chassis(d, data) {
  const {bright, outline, steel, body, dark, dim} = colors;
  const {step, progress, selectedPart} = data;
  const highlighted = id => selectedPart === id ? bright : steel;
  const path = step.demo.state.path ?? [];
  const z = step.demo.state.stage === 'cardan-articulation' ? Math.sin(progress * Math.PI) * 15 : 0;
  d.line([[100, 145], [582, 145], [582, 268], [100, 268], [100, 145]], highlighted('frame'), 5);
  for (const [x, axle, wheels] of [[168, 'front-axle', 'front-wheels'], [481, 'rear-axle', 'rear-wheels']]) {
    d.line([[x, 106], [x, 306]], highlighted(axle), 6);
    wheelPair(d, x, 110, 0, selectedPart === wheels);
    wheelPair(d, x, 302, 0, selectedPart === wheels);
  }
  d.rect(109, 166, 105, 78, body, highlighted('engine'), 8);
  d.rect(214, 178, 45, 54, dark, highlighted('clutch'), 6);
  d.rect(259, 168, 93, 73, body, highlighted('gearbox'), 8);
  d.line([[353, 203], [487, 203 + z]], highlighted('cardan'), 8);
  d.circle(481, 203 + z, 17, body, highlighted('rear-axle'), 3);
  d.text(t('Двигун'), 162, 212, outline, 17);
  d.text(t('КПП'), 307, 212, outline, 18);
  d.text(t('Кардан'), 414, 184, dim, 18);
  d.text(t('Вісь'), 481, 247 + z, outline, 17);
  if (path.length) {
    const locations = {engine: 153, clutch: 234, 'clutch-disc': 248, gearbox: 306, cardan: 414, 'cardan-front': 372, 'cardan-joint': 411, 'cardan-rear': 449, differential: 481, 'rear-axle': 481, 'rear-hubs': 481, 'rear-wheels': 481};
    const from = locations[path[0]] ?? 153;
    const to = locations[path[path.length - 1]] ?? 481;
    const end = from + (to - from) * Math.max(.17, progress);
    if (end > from) d.arrow(from, 258, end, 258, bright, 4);
    if (path.includes('rear-wheels')) {
      d.arrow(481, 180, 481, 138, bright, 4);
      d.arrow(481, 261, 481, 278, bright, 4);
    }
  }
  d.legend(t('Шасі · вид згори'));
}

function clutch(d, data) {
  const {bright, outline, steel, body, dark, cyan, orange} = colors;
  const {step, progress, selectedPart} = data;
  const condition = step.demo.state.clutch;
  const gap = condition === 'disengaged' ? 24 * progress : condition === 'slipping' ? 8 * (1 - progress) : 0;
  d.line([[92, 176], [225, 176]], steel, 16);
  d.line([[298 + gap, 176], [548, 176]], steel, 10);
  d.rect(201, 111, 32, 129, body, outline, 5);
  d.rect(241, 130, 22, 92, '#956340', selectedPart === 'clutch-disc' ? bright : orange, 5);
  d.rect(264 + gap, 111, 36, 129, body, outline, 5);
  d.rect(313 + gap, 115, 21, 121, dark, steel, 5);
  d.line([[343 + gap, 123], [373, 175], [343 + gap, 226]], cyan, 6);
  d.text(t('Маховик'), 184, 275, outline);
  d.text(t('Ведений диск'), 305, 306, orange);
  d.text(t('Первинний вал'), 482, 275, outline);
  if (condition) d.arrow(97, 81, condition === 'disengaged' ? 227 : 350 + 160 * progress, 81, condition === 'slipping' ? orange : bright, 4);
  d.legend(condition === 'engaged' ? t('Педаль відпущено · момент передається') : condition === 'disengaged' ? t('Педаль натиснуто · потік моменту перервано') : condition === 'slipping' ? t('Диск проковзує під час змикання зчеплення') : t('Вузол між маховиком і первинним валом'));
}

function transmission(d, {step, progress, selectedPart, lessonId}) {
  const {bright, outline, steel, body, dark, dim, orange} = colors;
  const {gear = 'N', path = [], ratio, stage} = step.demo.state;
  const drive = gear !== 'N';
  const direct = gear === '4';
  const reverse = gear === 'R';
  const phase = progress * Math.PI * 3;
  if (lessonId === 'gearbox-service' && (stage === 'disconnect' || stage === 'replace')) {
    const offset = (stage === 'replace' ? 112 : 68) * progress;
    d.rect(103, 120, 165, 153, body, outline, 12);
    d.line([[267, 189], [347, 189]], orange, 14);
    d.gear(342 + offset, 189, 47, phase, true);
    d.arrow(348, 263, 350 + offset, 263, bright, 4);
    d.text(t('Картер'), 184, 304, dim);
    d.text(t('Деталь'), 343 + offset, 304, bright);
    return d.legend(stage === 'replace' ? t('Контроль і заміна за результатом дефектування') : t('Вали роз’єднано · коробку утримує опора'));
  }
  d.line([[84, 125], [225, 125]], selectedPart === 'input-shaft' ? bright : outline, 9);
  d.line([[225, 125], [553, 125]], drive ? bright : steel, 9);
  d.line([[123, 218], [504, 218]], selectedPart === 'countershaft' ? bright : steel, 9);
  for (const [i, x] of [155, 282, 388, 492].entries()) {
    const engaged = (gear === '1' && i === 3) || (gear === '2' && i === 2) || (gear === '3' && i === 1) || (gear === 'R' && i === 3);
    d.gear(x, 125, 31 + i * 3, i === 0 ? phase : drive ? phase / (ratio || 1) * (reverse ? -1 : 1) : 0, engaged || i === 0);
    d.gear(x, 218, 52 - i * 3, -phase, engaged || i === 0);
  }
  if (reverse) d.gear(546, 171, 16, -phase, true);
  const selectedAt = 214 + ({N: 0, 1: 259, 2: 164, 3: 54, 4: 0, R: 259}[gear] ?? 0);
  d.rect(selectedAt - 15, 96, 30, 58, direct ? body : dark, bright, 5);
  d.text(t('Первинний вал'), 159, 73, outline, 20);
  d.text(t('Вторинний вал'), 460, 73, drive ? bright : dim, 20);
  d.text(t('Проміжний вал'), 318, 308, outline, 20);
  if (path.includes('output-shaft')) {
    if (direct) d.arrow(91, 158, 547, 158, bright, 3);
    else d.arrow(552, 171, reverse ? 493 : 575, 171, reverse ? orange : bright, 3);
  }
  const readout = ratio ? `${gearLabels[gear]} · i = ${measurementText(ratio)}` : gearLabels[gear];
  d.legend(lessonId === 'gearbox-service' ? t('Навчальний розріз коробки передач') : readout, bright);
}

function suspension(d, data) {
  const {bright, outline, steel, body, dark, dim, orange} = colors;
  const {stage} = data.step.demo.state;
  const {progress, selectedPart} = data;
  const travel = stage === 'replace' ? progress * 52 : stage === 'support' ? 0 : Math.sin(progress * Math.PI) * -19;
  d.rect(91, 96, 461, 24, body, selectedPart === 'frame' ? bright : outline);
  for (const x of [126, 481]) d.line([[x, 115], [x, 190 + travel]], steel, 7);
  for (let row = 0; row < 4; row++) {
    const height = 184 + row * 9 + travel;
    d.line([[128 + row * 29, height], [182 + row * 19, height + 27], [310, height + 52], [435 - row * 17, height + 28], [484 - row * 29, height]], selectedPart?.includes('springs') ? bright : row === 0 ? orange : steel, 5);
  }
  d.rect(268, 215 + travel, 79, 37, dark, outline, 7);
  d.line([[388, 117], [368, 216 + travel]], stage === 'damper' ? bright : steel, 11);
  if (stage === 'support') {
    d.line([[225, 336], [310, 271], [396, 336], [225, 336]], bright, 5);
    d.rect(272, 261, 76, 11, orange, null);
  } else {
    d.arrow(546, 252, 546, stage === 'replace' ? 314 : 191, bright, 4);
  }
  d.text(t('Рама'), 144, 84, dim);
  d.text(t('Ресора'), 149, 283 + travel / 2, orange);
  d.text(t('Міст'), 322, 291 + travel / 2, dim);
  d.legend(stage === 'replace' ? t('Ресора відокремлюється після розвантаження') : t('Ресора з’єднує міст із рамою'));
}

function bearing(d, {step, progress}) {
  const {bright, outline, steel, body, dark, dim, orange} = colors;
  const stage = step.demo.state.stage;
  const removed = stage === 'disassemble' || stage === 'inspect';
  const offset = removed ? progress * 90 : 0;
  const wobble = stage === 'check-play' ? Math.sin(progress * Math.PI * 4) * .08 : 0;
  d.rect(71, 194, 499, 25, body, steel, 7);
  d.rect(210, 136, 205, 30, body, outline, 6);
  d.rect(210, 245, 205, 30, body, outline, 6);
  for (const [x, sign] of [[254, 1], [379 + offset, -1]]) {
    d.rotation(x, 207, wobble, () => {
      d.line([[-27 * sign, -34], [29 * sign, -17]], outline, 7);
      d.line([[-27 * sign, 35], [29 * sign, 17]], outline, 7);
      d.line([[-23 * sign, -29], [24 * sign, -23]], orange, 10);
      d.line([[-23 * sign, 29], [24 * sign, 23]], orange, 10);
    });
  }
  d.gear(428 + offset, 207, 27, stage === 'adjust' ? progress * Math.PI : 0, true);
  d.text(t('Маточина'), 319, 112, outline);
  d.text(t('Ролики'), 249, 311, orange);
  d.text(t('Гайка'), 430 + offset, 310, dim);
  if (removed) d.arrow(389, 100, 415 + offset, 100, bright, 4);
  if (stage === 'check-play') {
    d.arrow(108, 167, 146, 167, bright, 3);
    d.arrow(106, 167, 70, 167, bright, 3);
  }
  d.legend(t('Маточина · конічні роликові підшипники'));
}

function alignment(d, {step, progress}) {
  const {bright, steel, outline, cyan, orange} = colors;
  const {stage} = step.demo.state;
  if (stage === 'measure-angles') {
    const offset = progress * 15;
    const angles = [
      {x: 118, offset, color: bright, name: [t('Розвал')], view: t('Спереду')},
      {x: 320, offset: offset * 1.3, color: orange, name: [t('Поздовжній'), t('нахил шворня')], view: t('Збоку')},
      {x: 523, offset: offset * 1.9, color: '#b7d3fd', name: language === 'en' ? ['Kingpin', 'inclination'] : ['Поперечний', 'нахил шворня'], view: t('Спереду')},
    ];
    for (const item of angles) {
      d.line([[item.x - 75, 254], [item.x + 75, 254]], steel, 4);
      d.line([[item.x, 122], [item.x, 254]], cyan, 3);
      d.line([[item.x - item.offset, 122], [item.x + item.offset, 254]], item.color, 6);
      d.text(item.view, item.x, 95, outline, 20);
      item.name.forEach((name, i) => d.text(name, item.x, 287 + 27 * i, item.color, 22));
    }
    return d.legend(t('Кути показано із перебільшенням'));
  }
  const toe = stage === 'adjust-toe' ? .19 - .12 * progress : stage === 'remeasure' ? .07 : .19;
  wheelPair(d, 147, 195, toe, true);
  wheelPair(d, 495, 195, -toe, true);
  d.line([[157, 210], [485, 210]], orange, 7);
  d.line([[147, 165], [495, 165]], steel, 2);
  d.line([[147, 225], [495, 225]], steel, 2);
  d.arrow(320, 111, 320, 63, bright, 3);
  d.text(t('Перед автомобіля'), 320, 136, outline, 19);
  d.text('A', 321, 159, cyan, 21);
  d.text('B', 321, 255, cyan, 21);
  d.text(t('Поперечна рульова тяга'), 320, 310, orange, 20);
  d.legend(t('Сходження · різниця відстаней B − A'));
}

function cardan(d, data) {
  const {bright, steel, outline, body, dark, orange, dim} = colors;
  const {step, progress, selectedPart} = data;
  const stage = step.demo.state.stage;
  const bend = stage === 'cardan-articulation' ? 34 * Math.sin(progress * Math.PI) : 0;
  const separated = stage === 'remove' ? 45 * progress : 0;
  const vibration = stage === 'balance' ? (1 - progress) * Math.sin(progress * 25) * 15 : 0;
  d.rect(81, 169, 66, 72, body, outline, 10);
  d.rect(491, 153 - bend / 2, 74, 103, body, outline, 10);
  d.line([[145 + separated, 201], [274, 201 + vibration], [319, 201 + vibration], [489 - separated, 201 - bend]], selectedPart?.includes('cardan') ? bright : steel, 22);
  for (const [x, y] of [[155, 201], [310, 201 + vibration], [481, 201 - bend]]) {
    d.circle(x, y, 16, dark, stage === 'mark' ? orange : outline, 3);
    d.rotation(x, y, progress * Math.PI * 2, () => d.line([[-10, 0], [10, 0], [0, 0], [0, -10], [0, 10]], bright, 3));
  }
  if (stage === 'balance') {
    for (const x of [221, 464]) {
      d.line([[x - 30, 257], [x, 217], [x + 30, 257], [x - 30, 257]], bright, 5);
      d.rect(x - 26, 257, 52, 9, body, bright, 4);
    }
    if (progress >= .58) d.rect(376, 174, 29, 16, orange, null);
    d.text(progress >= .58 ? t('Коригувальна маса') : t('Вимірювання дисбалансу'), 391, 134, orange, 21);
  }
  d.text(t('КПП'), 112, 279, dim);
  d.text(t('Шарніри і вал'), 318, 279, outline);
  d.text(t('Ведучий міст'), 532, 279, dim, 19);
  const stages = {'cardan-articulation': t('Шарніри змінюють кут під час ходу підвіски'), mark: t('Мітки зберігають взаємне положення фланців'), balance: t('Динамічне балансування виконують на стенді')};
  d.legend(stages[stage] ?? t('Карданна передача · шлях крутного моменту'));
}

function sparkPlug(d, {step, progress}) {
  const {bright, outline, steel, body, dark, orange, cyan} = colors;
  const stage = step.demo.state.stage;
  const movement = stage === 'remove' ? 45 * progress : stage === 'fit' ? 45 * (1 - progress) : 0;
  const y = 81 - movement;
  d.rect(293, y, 54, 91, '#d4d7c5', steel, 8);
  d.rect(274, y + 81, 92, 26, steel, outline, 5);
  d.rect(295, y + 107, 50, 64, body, outline, 5);
  for (let k = 0; k < 5; k++) d.line([[297, y + 116 + 10 * k], [344, y + 116 + 10 * k]], dark, 2);
  d.line([[315, y + 170], [315, y + 194]], bright, 8);
  d.line([[338, y + 171], [338, y + 217], [314, y + 217]], orange, 8);
  if (stage === 'check-gap') {
    const offset = 85 * (1 - progress);
    d.line([[319 + offset, y + 205], [502, y + 205]], cyan, 7);
    d.text(t('Дротяний щуп'), 510, y + 211, cyan);
  } else if (stage === 'remove' || stage === 'fit') {
    d.arrow(430, 174, 430, stage === 'remove' ? 101 : 227, bright, 4);
  }
  d.legend(stage === 'check-gap' ? t('Проміжок між електродами') : t('Свічка запалювання'));
}

function compression(d, {step, progress, comparison}) {
  const {bright, outline, steel, body, dark, cyan, orange} = colors;
  const stage = step.demo.state.stage;
  if (stage === 'interpret' && comparison?.values?.length === 8) {
    const rows = measurementRows(comparison);
    d.line([[81, 283], [562, 283]], steel, 3);
    for (const [i, row] of rows.entries()) {
      const x = 89 + i * 58;
      const height = row.value * 182 * Math.max(.02, progress);
      const focus = Number(row.label) === step.demo.state.cylinder;
      d.rect(x, 281 - height, 35, height, focus ? orange : bright, null);
      if (progress === 1) d.text(measurementText(row.value), x + 17, 273 - height, focus ? orange : outline, 16);
      d.text(row.label, x + 17, 313, outline, 20);
    }
    return d.legend(t('Компресія за циліндрами · навчальний приклад'));
  }
  d.rect(136, 159, 111, 132, body, steel, 9);
  const position = stage === 'crank-and-read' ? Math.sin(progress * Math.PI * 8) * 31 : 0;
  d.rect(150, 233 + position, 82, 23, steel, outline, 5);
  const connector = stage === 'prepare' ? 45 : stage === 'fit-gauge' ? 45 * (1 - progress) : 0;
  d.line([[190, 233 + position], [190, 158]], steel, 7);
  d.line([[190 + connector, 155 - connector], [254, 117], [357, 117]], cyan, 7);
  d.circle(433, 181, 84, dark, outline, 5);
  for (let i = 0; i <= 8; i++) d.rotation(433, 181, -2.13 + i * .53, () => d.line([[0, -72], [0, -59]], steel, 3));
  const pressure = stage === 'crank-and-read' ? Math.min(1, progress * 1.7) : 0;
  d.rotation(433, 181, -2.13 + pressure * 3.26, () => d.line([[0, 0], [0, -54]], bright, 4));
  d.circle(433, 181, 8, bright, null);
  d.text(t('МПа'), 433, 220, outline, 18);
  d.legend(stage === 'prepare' ? t('Підготуйте компресометр і двигун') : t('Компресометр під’єднано до отвору свічки'));
}

function oil(d, {step, progress}) {
  const {bright, outline, steel, body, dark, orange, dim} = colors;
  const stage = step.demo.state.stage;
  const level = stage === 'drain' ? 1 - progress : stage === 'fill' ? progress : .8;
  d.rect(169, 110, 279, 147, body, steel, 13);
  d.line([[170, 223], [223, 284], [399, 284], [448, 223]], outline, 5);
  if (level > 0) d.rect(223, 280 - 54 * level, 176, 54 * level, '#926836', null, 3);
  d.line([[283, 282], [283, 297]], stage === 'drain' ? orange : bright, 7);
  if (stage === 'drain' || stage === 'fill') {
    const x = stage === 'drain' ? 279 : 373;
    const y = stage === 'drain' ? 297 : 73;
    const stream = stage === 'drain' ? (1 - progress) * 27 : 36;
    for (let i = 0; i < 3; i++) d.circle(x + i * 4, y + 5 + stream * ((progress * 5 + i * .35) % 1), 4, orange, null);
  }
  d.rect(487, 146, 44, 87, body, stage === 'clean-filter' ? bright : steel, 7);
  d.line([[447, 183], [487, 183]], orange, 5);
  d.text(t('Фільтр'), 507, 130, dim, 19);
  if (stage === 'verify' || stage === 'fill') {
    d.line([[388, 76], [364, 262 - (stage === 'verify' ? 55 * progress : 0)]], bright, 5);
    d.text(t('Щуп'), 397, 79, bright, 19, 'left');
  }
  d.legend(t('Картер · контроль рівня оливи за щупом'));
}

function valveLash(d, {step, progress, angle}) {
  const {bright, outline, steel, body, dark, cyan, orange, dim} = colors;
  const stage = step.demo.state.stage;
  const gap = stage === 'set-lash' ? 29 - 14 * progress : 15;
  d.line([[135, 243], [261, 120], [457, 159]], steel, 26);
  d.circle(292, 126, 28, body, outline, 4);
  d.line([[448, 156], [448, 199 - gap]], orange, 10);
  d.line([[448, 199], [448, 285]], outline, 10);
  d.line([[429, 285], [467, 285]], outline, 9);
  d.line([[431, 224], [467, 234], [429, 246], [467, 258], [431, 271]], dim, 4);
  if (stage === 'measure-lash' || stage === 'set-lash') {
    const inset = (1 - progress) * 83;
    const blade = 199 - gap / 2;
    d.line([[450 + inset, blade], [551, blade]], cyan, 5);
    d.text(t('Плоский щуп'), 554, blade + 24, cyan, 18);
  }
  d.text(t('Коромисло'), 310, 87, outline);
  d.text(t('Клапан'), 449, 322, dim);
  d.legend(stage === 'compression-tdc' ? t("ВМТ такту стискання · {0}°", Math.round(angle)) : t('Тепловий зазор між коромислом і клапаном'));
}

function drawFrame(d, data) {
  const {model, lessonId, step} = data;
  if (model !== step.demo.state.model) {
    if (model === 'engine') return engineBank(d, data);
    if (model === 'gearbox') return transmission(d, {...data, lessonId: 'gearbox', step: {demo: {state: {}}}});
    return chassis(d, data);
  }
  if (lessonId === 'valve-lash') return valveLash(d, data);
  if (lessonId === 'engine-oil') return oil(d, data);
  if (lessonId === 'spark-plugs') return sparkPlug(d, data);
  if (lessonId === 'compression') return compression(d, data);
  if (model === 'engine') return cylinder(d, data);
  if (lessonId === 'gearbox-service') return transmission(d, data);
  if (model === 'gearbox') return transmission(d, data);
  if (lessonId === 'clutch') return clutch(d, data);
  if (lessonId === 'wheel-alignment') return alignment(d, data);
  if (lessonId.includes('suspension')) return suspension(d, data);
  if (lessonId === 'hubs' || lessonId === 'hub-bearings') return bearing(d, data);
  if (lessonId === 'cardan-service' || (lessonId === 'driveline' && step.demo.state.stage === 'cardan-articulation')) return cardan(d, data);
  return chassis(d, data);
}

export function createDiagram(canvas) {
  const context = canvas.getContext('2d');
  let data;
  function refresh() {
    if (!data || !context || canvas.hidden) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(width / 640, (height - 15) / 390);
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(height * density);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    context.setTransform(density, 0, 0, density, 0, 0);
    context.clearRect(0, 0, width, height);
    const gridSize = Math.max(19, 34 * scale);
    const coordinates = drawing(context);
    for (let x = (width / 2) % gridSize; x <= width; x += gridSize) coordinates.line([[x, 0], [x, height]], '#45645750', 1);
    for (let y = (height / 2) % gridSize; y <= height; y += gridSize) coordinates.line([[0, y], [width, y]], '#45645750', 1);
    context.translate((width - 640 * scale) / 2, (height - 390 * scale) / 2 + 5);
    context.scale(scale, scale);
    drawFrame(drawing(context), data);
  }
  new ResizeObserver(refresh).observe(canvas.parentElement);
  return {
    update(next) {
      data = next;
      refresh();
    },
    refresh,
  };
}
