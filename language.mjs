const storageKey = 'motion-lab-language';
const automaticKey = 'motion-lab-language-auto';

async function initialLanguage() {
  if (typeof document === 'undefined') return 'uk';
  const pending = history.state?.gaz53Language;
  let saved;
  try { saved = localStorage.getItem(storageKey); } catch { /* Storage is optional. */ }
  // The homepage bootstrap gives an explicit choice priority over the Cloudflare country.
  if (location.pathname.startsWith('/projects/')) {
    try {
      await import('/language.js');
      await import('/api/language.js');
      return pending ?? globalThis.AutoMethodsLanguage.language;
    } catch { /* The standalone preview has no Pages worker. */ }
  }
  if (pending) return pending;
  if (saved === 'en' || saved === 'uk') return saved;
  return /^uk\b|-UA$/i.test(navigator.language) || /^Europe\/K(yi|ie)v$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? 'uk' : 'en';
}

export const language = await initialLanguage();
const english = language === 'en' ? (await import('./english.mjs')).default : null;

export function t(source, ...values) {
  const text = english && Object.hasOwn(english, source) ? english[source] : source;
  return values.length ? text.replace(/\{(\d+)\}/g, (_, i) => values[i]) : text;
}

export async function json(path) {
  const response = await fetch(new URL(path, import.meta.url));
  if (!response.ok) throw new Error(`${path} (${response.status})`);
  if (!english) return response.json();
  return JSON.parse(await response.text(), (_, value) => typeof value === 'string' ? t(value) : value);
}

// Keep progress only across this language change, including deep links into the workshop.
export function resumeOnSwitch(snapshot) {
  const saved = history.state?.gaz53Progress;
  if (history.state?.gaz53Language) history.replaceState(null, '');
  function switchTo(next) {
    if (next === language) return;
    history.replaceState({gaz53Language: next, gaz53Progress: snapshot()}, '');
    location.reload();
  }
  for (const button of document.querySelectorAll('button[data-language]')) {
    const next = button.dataset.language;
    button.setAttribute('aria-pressed', String(next === language));
    button.addEventListener('click', () => {
      try {
        localStorage.setItem(storageKey, next);
        localStorage.removeItem(automaticKey);
      } catch { /* The history entry also carries the choice. */ }
      switchTo(next);
    });
  }
  document.addEventListener('automethodslanguagechange', () => switchTo(AutoMethodsLanguage.language));
  return saved;
}

function addAccountLink() {
  const link = document.createElement('a');
  link.className = 'account-link';
  link.target = '_blank';
  link.rel = 'noopener';
  const shared = location.pathname.startsWith('/projects/') && globalThis.AutoMethodsLanguage;
  const home = shared ? '/' : 'https://automethods.com/';
  function render(signedIn) {
    link.href = signedIn ? home : home + '?account=signin';
    link.textContent = signedIn
      ? (english ? 'My account' : 'Мій профіль')
      : (english ? 'Sign in' : 'Увійти');
  }
  document.querySelector('.languages').before(link);
  render(false);
  if (!shared) return;
  async function refresh() {
    try {
      const response = await fetch('/api/session', {cache: 'no-store'});
      if (response.ok) render(Boolean((await response.json()).user));
    } catch { /* The lesson remains usable offline. */ }
  }
  window.addEventListener('focus', refresh);
  void refresh();
}

if (typeof document !== 'undefined') {
  document.documentElement.lang = language;
  if (english) {
    document.title = t(document.title);
    const description = document.querySelector('meta[name="description"]');
    description.content = t(description.content);
    const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (nodes.nextNode()) {
      const node = nodes.currentNode;
      const text = node.data.trim();
      if (text) node.data = node.data.replace(text, t(text));
    }
    for (const attr of ['aria-label', 'alt', 'title']) {
      for (const node of document.querySelectorAll(`[${attr}]`)) node.setAttribute(attr, t(node.getAttribute(attr)));
    }
  }
  addAccountLink();
}
