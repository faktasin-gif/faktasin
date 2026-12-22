/* Faktasin · core.js — темы, тосты, навигация, палитра команд, help-модалка */
'use strict';

export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

export const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem('faktasin:' + key);
      return v === null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('faktasin:' + key, JSON.stringify(value)); } catch {}
  },
};

/* ---------- тосты ---------- */
export function toast(msg, kind = '') {
  let box = $('#toasts');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts';
    document.body.appendChild(box);
  }
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = '.3s'; }, 2600);
  setTimeout(() => t.remove(), 3000);
}

/* ---------- тема ---------- */
export function initTheme() {
  const btn = $('#themeToggle');
  const apply = theme => {
    document.documentElement.dataset.theme = theme;
    if (btn) btn.textContent = theme === 'light' ? '🌙' : '☀️';
    store.set('theme', theme);
  };
  const saved = store.get('theme', null);
  const prefersLight = matchMedia('(prefers-color-scheme: light)').matches;
  apply(saved || (prefersLight ? 'light' : 'dark'));
  btn && (btn.onclick = () => {
    apply(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
  });
}

/* ---------- прогресс скролла / кнопка «наверх» ---------- */
export function initScrollUI() {
  addEventListener('scroll', () => {
    const h = document.documentElement;
    const hp = h.scrollTop / (h.scrollHeight - h.clientHeight) * 100;
    $('#progress').style.width = hp + '%';
    $('#top').classList.toggle('show', h.scrollTop > 600);
  }, { passive: true });
  $('#top').onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- мобильное меню + подсветка активной секции ---------- */
export function initNav() {
  $('.burger').onclick = () => $('.navlinks').classList.toggle('open');
  $$('.navlinks a').forEach(a => a.onclick = () => $('.navlinks').classList.remove('open'));

  const links = new Map($$('.navlinks a').map(a => [a.getAttribute('href').slice(1), a]));
  const obs = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) {
      links.forEach(l => l.classList.remove('active'));
      links.get(e.target.id)?.classList.add('active');
    }
  }), { rootMargin: '-40% 0px -55% 0px' });
  $$('main section[id]').forEach(s => obs.observe(s));
}

/* ---------- reveal-анимации ---------- */
export function initReveal() {
  const observer = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); observer.unobserve(e.target); }
  }), { threshold: .12 });
  $$('.reveal').forEach(el => observer.observe(el));
}

/* ---------- кнопки «копировать» ---------- */
export function initCopyButtons() {
  $$('.copy').forEach(btn => btn.onclick = async () => {
    const text = btn.nextElementSibling?.innerText ?? '';
    try {
      await navigator.clipboard.writeText(text);
      toast('Скопировано в буфер обмена', 'ok');
    } catch {
      toast('Не удалось скопировать (нет доступа к буферу)', 'warn');
    }
    const old = btn.textContent;
    btn.textContent = '✓';
    setTimeout(() => btn.textContent = old, 1200);
  });
}

/* ---------- вкладки процесса ---------- */
export function initTabs() {
  window.setTab = setTab;
  function setTab(i) {
    $$('.tab').forEach(t => t.classList.toggle('active', +t.dataset.pane === i));
    $$('.pane').forEach(p => p.classList.toggle('active', +p.dataset.pane === i));
    $$('.step').forEach(s => s.classList.toggle('active', +s.dataset.step === i));
  }
  $$('.tab').forEach(t => t.onclick = () => setTab(+t.dataset.pane));
  $$('.step').forEach(s => s.onclick = () => setTab(+s.dataset.step));
}

/* ---------- hero-терминал ---------- */
export function initTerminal() {
  const el = $('#terminal');
  if (!el) return;
  const lines = [
    'python footprint_audit.py --authorized "Аудит собственного следа" --username ivan.petrov',
    '[auth]  основание принято',
    '[input] username=ivan.petrov',
    '[calib] контрольные сайты исключены',
    '[probe] найдено совпадений: 5',
    '[score] баллов риска: 9 → оценка B',
    '[report] report.html + report.json готовы ✓',
  ];
  let i = 0, j = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) { el.textContent = lines.join('\n'); return; }
  function tick() {
    if (i >= lines.length) { setTimeout(() => { i = 0; j = 0; tick(); }, 5000); return; }
    j++;
    el.textContent = lines.slice(0, i).join('\n') + (i ? '\n' : '') + lines[i].slice(0, j);
    if (j >= lines[i].length) { i++; j = 0; setTimeout(tick, 350); }
    else setTimeout(tick, 28);
  }
  tick();
}

/* ---------- палитра команд (Ctrl/Cmd+K) ---------- */
export function initPalette(commands) {
  const overlay = $('#paletteOverlay');
  const palette = $('#palette');
  const input = $('#paletteInput');
  const list = $('#paletteList');
  let sel = 0, filtered = [];

  const render = () => {
    const q = input.value.trim().toLowerCase();
    filtered = commands.filter(c => !q || (c.title + ' ' + (c.hint || '')).toLowerCase().includes(q));
    sel = Math.min(sel, Math.max(filtered.length - 1, 0));
    list.innerHTML = filtered.map((c, idx) =>
      `<li data-idx="${idx}" class="${idx === sel ? 'sel' : ''}">
         <span class="pi">${c.icon}</span><span>${c.title}</span>
         ${c.hint ? `<small>${c.hint}</small>` : ''}
       </li>`).join('') || '<li style="color:var(--muted)">Ничего не найдено</li>';
    $$('li[data-idx]', list).forEach(li => li.onclick = () => run(+li.dataset.idx));
  };
  const run = idx => {
    close();
    filtered[idx]?.run();
  };
  const open = () => {
    overlay.classList.add('open'); palette.classList.add('open');
    input.value = ''; sel = 0; render(); input.focus();
  };
  const close = () => { overlay.classList.remove('open'); palette.classList.remove('open'); };

  overlay.onclick = close;
  input.oninput = render;
  input.onkeydown = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(sel + 1, filtered.length - 1); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(sel - 1, 0); render(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
    else if (e.key === 'Escape') close();
  };
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open(); }
    if (e.key === 'Escape') close();
  });
  $('#paletteBtn') && ($('#paletteBtn').onclick = open);
  return { open, close };
}

/* ---------- модалка помощи (?) ---------- */
export function initHelp() {
  const modal = $('#helpModal');
  if (!modal) return;
  const toggle = on => modal.classList.toggle('open', on);
  modal.onclick = e => { if (e.target === modal || e.target.closest('[data-close]')) toggle(false); };
  addEventListener('keydown', e => {
    if (e.key === '?' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) toggle(!modal.classList.contains('open'));
    if (e.key === 'Escape') toggle(false);
  });
  $('#helpBtn') && ($('#helpBtn').onclick = () => toggle(true));
}
