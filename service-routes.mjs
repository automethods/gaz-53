import {t} from './language.mjs';
// The standalone launcher mounts the existing Service Lab beside the stand.
export function serviceHref(hash = '') {
  if (location.pathname.startsWith('/projects/')) {
    return new URL('/projects/service-equipment/' + hash, location.href).href;
  }
  if (location.hostname === 'automethods.github.io') {
    return 'https://automethods.com/projects/service-equipment/' + hash;
  }
  const nested = /\/gaz-53\/[^/]*$/i.test(location.pathname);
  return new URL(`${nested ? '../' : './service-equipment/'}${hash}`, location.href).href;
}

const wheel = {title: t('Практикум зі зняття колеса й огляду маточини'), station: 'wheel-hub-workbench'};
const pit = {title: t('Практикум в оглядовій канаві'), station: 'underbody-pit'};
export const lessonWorkshopRoutes = {
  hubs: [wheel],
  'hub-bearings': [wheel, {title: t('Шиномонтаж на навчальному колесі'), hash: '#changer'}, {title: t('Балансування навчального колеса'), hash: '#balancer'}],
  driveline: [pit],
  'cardan-service': [pit],
  'suspension-service': [{title: t('Робота підіймача на прикладі Tesla Model 3'), hash: '#lift'}],
  'wheel-alignment': [{title: t('Стенд кутів установлення коліс на прикладі Tesla Model 3'), hash: '#alignment'}],
};
