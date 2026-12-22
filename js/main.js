/* Faktasin · main.js — точка входа: связывает модули и палитру команд */
'use strict';

import {
  $, initTheme, initScrollUI, initNav, initReveal, initCopyButtons,
  initTabs, initTerminal, initPalette, initHelp, toast,
} from './core.js';
import { initSearch, searchApi, patterns } from './search.js';
import { initDemo, demoApi } from './demo.js';

initTheme();
initScrollUI();
initNav();
initReveal();
initCopyButtons();
initTabs();
initTerminal();
initDemo(i => window.setTab(i));
initSearch();

/* ---------- палитра команд ---------- */
const commands = [
  { icon: '🔎', title: 'Перейти к поиску по файлам', hint: 'секция 01', run: () => $('#files').scrollIntoView({ behavior: 'smooth' }) },
  { icon: '⌨️', title: 'Фокус на строке поиска', hint: '/', run: searchApi.focusInput },
  { icon: '🧹', title: 'Очистить индекс файлов', run: searchApi.clear },
  { icon: '🗂️', title: 'Открыть процесс аудита', run: () => $('#process').scrollIntoView({ behavior: 'smooth' }) },
  { icon: '▶️', title: 'Запустить демо-симуляцию', run: () => { $('#demo').scrollIntoView({ behavior: 'smooth' }); demoApi.rerun(); } },
  { icon: '🚀', title: 'Раздел «Запуск» (CLI)', run: () => $('#run').scrollIntoView({ behavior: 'smooth' }) },
  { icon: '⚖️', title: 'Этика и ограничения', run: () => $('#ethics').scrollIntoView({ behavior: 'smooth' }) },
  { icon: '🌗', title: 'Переключить тему', run: () => $('#themeToggle').click() },
  { icon: '❓', title: 'Показать справку', hint: '?', run: () => $('#helpModal').classList.add('open') },
];
for (const [key, p] of Object.entries(patterns)) {
  commands.push({ icon: '🏷️', title: `Паттерн: ${p.name}`, hint: 'поиск', run: () => searchApi.setPattern(key) });
}
initPalette(commands);
initHelp();

/* ---------- горячие клавиши ---------- */
addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA/.test(document.activeElement.tagName);
  if (e.key === '/' && !typing) { e.preventDefault(); searchApi.focusInput(); }
});

/* ---------- PWA: service worker + manifest ---------- */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
let deferredPrompt = null;
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  deferredPrompt = e;
  const btn = $('#installBtn');
  if (btn) {
    btn.hidden = false;
    btn.onclick = async () => {
      deferredPrompt?.prompt();
      deferredPrompt = null;
      btn.hidden = true;
    };
  }
});
addEventListener('appinstalled', () => toast('Faktasin установлен как приложение ✓', 'ok'));

console.info('%cFaktasin%c всё локально: данные не покидают вкладку.',
  'color:#b266f0;font-weight:bold', 'color:inherit');
