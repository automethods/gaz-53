import {language, t} from './language.mjs';
export const modelLabels = {chassis: t('Шасі'), engine: t('Двигун V8'), gearbox: t('Коробка передач')};

export const formatNumber = new Intl.NumberFormat(language === 'uk' ? 'uk-UA' : 'en-GB', {maximumFractionDigits: 3});
export const gearLabels = {N: t('Нейтраль'), 1: t('І передача'), 2: t('ІІ передача'), 3: t('ІІІ передача'), 4: t('IV передача'), R: t('Задній хід')};

const strokeNames = [t('Впуск'), t('Стискання'), t('Робочий хід'), t('Випуск')];

export function cyclePose(angle) {
  const normalized = ((angle % 720) + 720) % 720;
  const phase = Math.floor(normalized / 180);
  const theta = normalized * Math.PI / 180;
  return {
    angle: normalized,
    theta,
    phase,
    label: strokeNames[phase],
    intake: phase === 0 ? Math.sin(theta) : 0,
    exhaust: phase === 3 ? -Math.sin(theta) : 0,
    displacement: (1 - Math.cos(theta)) / 2,
    spark: normalized >= 349 && normalized <= 369,
  };
}

export function cycleAngle(state, progress) {
  const starts = {intake: 0, compression: 180, ignition: 322, expansion: 360, exhaust: 540, timing: 0, 'firing-order': 0};
  const ends = {intake: 180, compression: 360, ignition: 385, expansion: 540, exhaust: 720, timing: 720, 'firing-order': 720};
  if (progress === 1) return state.angleDeg ?? 0;
  const start = starts[state.stage] ?? 0;
  const end = ends[state.stage] ?? 720;
  return start + (end - start) * progress;
}

export function measurementRows(state) {
  if (!Array.isArray(state.values)) return [];
  return state.values.map((value, index) => {
    if (value && typeof value === 'object') {
      return {label: value.label ?? state.labels?.[index] ?? String(index + 1), value: value.value, unit: value.unit ?? state.unit};
    }
    return {label: state.labels?.[index] ?? String(index + 1), value, unit: state.unit};
  });
}

export function measurementText(value, unit) {
  return `${typeof value === 'number' ? formatNumber.format(value) : value ?? '–'}${unit ? ` ${unit}` : ''}`;
}
