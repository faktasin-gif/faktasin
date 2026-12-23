/* Faktasin · search.js — локальный поиск по файлам (текст / слово / regex / паттерны)
   100% в браузере: файлы не покидают вкладку. Поддержка drag&drop, вставки из буфера,
   сохранения индекса в IndexedDB, истории запросов, экспорта результатов. */
'use strict';

import { $, $$, store, toast } from './core.js';

const MAX_FILES = 80;
const MAX_SIZE = 15 * 1024 * 1024; // 15 МБ на файл
const SNIPPET_LIMIT = 200;         // максимум сниппетов на файл

export const patterns = {
  email: { rx: /[\w.+-]+@[\w-]+\.[\w.-]+/gi, sev: 'high', name: 'Email' },
  phone: { rx: /(?:\+?7|8)[\s-(]?\d{3}[\s)-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g, sev: 'medium', name: 'Телефоны' },
  url:   { rx: /https?:\/\/[^\s"'<>()[\]]+/gi, sev: 'low', name: 'Ссылки' },
  ip:    { rx: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, sev: 'high', name: 'IP' },
  location: { rx: /(?:г\.?\s*|город\s*|адрес\s*|локация\s*|живу\s*|проживаю\s*|находится\s*)[А-Яа-яЁёA-Za-z-]{2,40}|\b(?:Москва|Москве|Санкт-Петербург|Новосибирск|Екатеринбург|Казань|Нижний Новгород|Краснодар|Сочи|Минск|Алматы|Киев)\b/gi, sev: 'medium', name: 'Локация' },
  identity: { rx: /(?:ФИО\s*[:—-]?\s*)?[А-ЯЁ][а-яё]+\s+[А-ЯЁ][а-яё]+(?:\s+[А-ЯЁ][а-яё]+)?|\b(?:меня зовут|мое имя|я —|директор|менеджер|инженер|врач|учитель|студент|CEO|CTO|founder)\b/gi, sev: 'medium', name: 'Кто это' },
  date:  { rx: /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/g, sev: 'info', name: 'Даты' },
  nick:  { rx: /@[A-Za-z0-9_]{2,30}/g, sev: 'low', name: 'Ники' },
  crypto:{ rx: /\b(?:bc1[a-z0-9]{20,60}|0x[a-fA-F0-9]{40}|[13][a-km-zA-HJ-NP-Z1-9]{25,34}|T[a-zA-Z0-9]{33})\b/g, sev: 'medium', name: 'Крипто' },
  card:  { rx: /\b(?:\d[ -]?){13,18}\d\b/g, sev: 'high', name: 'Карты' },
  hexmac:{ rx: /\b(?:[0-9a-fA-F]{2}[:-]){5}[0-9a-fA-F]{2}\b/g, sev: 'medium', name: 'MAC' },
  iban:  { rx: /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g, sev: 'high', name: 'IBAN' },
  passport: { rx: /(?:паспорт|серия и номер|ИНН|СНИЛС)\s*[:№#]?\s*[A-Za-zА-Яа-яЁё0-9 \-]{6,24}/gi, sev: 'high', name: 'Паспорт / ИНН' },
};

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtSize = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB';

/* ---------- IndexedDB: персистентный индекс ---------- */
function idb() {
  return new Promise((res, rej) => {
    const req = indexedDB.open('faktasin', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  });
}
async function idbSave(files) {
  try {
    const db = await idb();
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').clear();
    files.forEach(f => tx.objectStore('files').put({ name: f.name, size: f.size, text: f.text }, f.id));
  } catch { /* приватный режим и т.п. — работаем без персистентности */ }
}
async function idbLoad() {
  try {
    const db = await idb();
    return await new Promise(res => {
      const out = [];
      const cur = db.transaction('files').objectStore('files').openCursor();
      cur.onsuccess = () => {
        const c = cur.result;
        if (c) { out.push({ id: c.key, ...c.value }); c.continue(); } else res(out);
      };
      cur.onerror = () => res([]);
    });
  } catch { return []; }
}
/* ---------- состояние ---------- */
let files = [];          // {id,name,size,text}
let nextId = 1;
let mode = store.get('mode', 'text');
let activePattern = null;
let history = store.get('history', []);

const opts = () => ({
  caseSensitive: $('#caseToggle').checked,
  context: $('#contextToggle').checked,
  group: $('#groupToggle').checked,
});

/* ---------- рендер ---------- */
function renderFiles() {
  const total = files.reduce((n, f) => n + f.size, 0);
  $('#fileCount').textContent = files.length;
  $('#totalSize').textContent = fmtSize(total);
  if (!files.length) {
    $('#filelist').innerHTML = '<div class="empty">Файлы не загружены — индекс пуст</div>';
  } else {
    $('#filelist').innerHTML = files.map(f =>
      `<div class="filechip"><span>📄</span><span class="name" title="${esc(f.name)}">${esc(f.name)}</span>
       <span>${fmtSize(f.size)}</span><button data-id="${f.id}" aria-label="Удалить">×</button></div>`).join('');
    $$('#filelist button').forEach(b => b.onclick = e => {
      e.preventDefault();
      files = files.filter(f => f.id !== +b.dataset.id);
      renderFiles(); idbSave(files); search();
    });
  }
  stats();
}

function stats() {
  const chars = files.reduce((n, f) => n + f.text.length, 0);
  const lines = files.reduce((n, f) => n + f.text.split('\n').length, 0);
  $('#statFiles').textContent = files.length;
  $('#statLines').textContent = lines.toLocaleString('ru-RU');
  $('#statChars').textContent = chars > 1e6 ? (chars / 1e6).toFixed(1) + 'M' : chars.toLocaleString('ru-RU');
}

/* ---------- загрузка файлов ---------- */
function add(list) {
  let rejected = 0;
  for (const f of list) {
    if (files.length >= MAX_FILES) { toast(`Лимит ${MAX_FILES} файлов`, 'warn'); break; }
    if (f.size > MAX_SIZE) { rejected++; continue; }
    if (files.some(x => x.name === f.name && x.size === f.size)) continue;
    if (/\.zip$/i.test(f.name) && globalThis.JSZip) {
      globalThis.JSZip.loadAsync(f).then(zip => {
        let loaded = 0;
        Promise.all(Object.entries(zip.files).slice(0, 100).map(async ([path, entry]) => {
          if (entry.dir || !/\.(txt|md|csv|tsv|json|html?|log|xml|ya?ml|ini|cfg|conf|py|js|ts|css|sql|env)$/i.test(path)) return;
          const text = await entry.async('string');
          if (files.length >= MAX_FILES) return;
          addText(`${f.name} → ${path}`, text);
          loaded++;
        })).then(() => { if (loaded) toast(`Из архива добавлено файлов: ${loaded}`, 'ok'); });
      }).catch(() => toast(`Не удалось открыть «${f.name}»`, 'err'));
      continue;
    }
    const r = new FileReader();
    r.onload = () => {
      files.push({ id: nextId++, name: f.name, size: f.size, text: String(r.result) });
      renderFiles(); idbSave(files); search();
    };
    r.readAsText(f);
  }
  if (rejected) toast(`Пропущено файлов >${MAX_SIZE / 1048576} МБ: ${rejected}`, 'warn');
}

function addText(name, text) {
  if (files.length >= MAX_FILES) return toast(`Лимит ${MAX_FILES} файлов`, 'warn');
  files.push({ id: nextId++, name, size: new Blob([text]).size, text });
  renderFiles(); idbSave(files); search();
  toast(`«${name}» добавлен в индекс`, 'ok');
}

/* ---------- построение регулярки ---------- */
function buildRegex() {
  const o = opts();
  let src;
  if (activePattern) {
    src = patterns[activePattern].rx.source;
  } else {
    const q = $('#searchInput').value;
    if (!q) return null;
    const lit = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    src = mode === 'regex' ? q : mode === 'word' ? '\\b' + lit + '\\b' : lit;
  }
  try { return new RegExp(src, 'g' + (o.caseSensitive ? '' : 'i')); }
  catch { return { invalid: true }; }
}

/* ---------- поиск и рендер результатов ---------- */
function search() {
  const o = opts();
  const resultsEl = $('#results');
  if (!files.length) {
    $('#statMatches').textContent = '0';
    resultsEl.innerHTML = '<div class="noresults">🔍 Загрузите файлы и введите запрос.</div>';
    return;
  }
  const rx = buildRegex();
  if (!rx) {
    $('#statMatches').textContent = '0';
    resultsEl.innerHTML = '<div class="noresults">Индекс готов. Введите запрос или выберите паттерн.</div>';
    return;
  }
  if (rx.invalid) {
    resultsEl.innerHTML = '<div class="noresults">⚠️ Некорректное регулярное выражение.</div>';
    return;
  }

  let total = 0, shown = 0, html = '';
  for (const f of files) {
    const matches = [...f.text.matchAll(rx)];
    if (!matches.length) continue;
    total += matches.length;
    if (shown >= SNIPPET_LIMIT) continue;
    html += `<div class="resultitem"><div class="resulthead">
      <span class="filename">📄 ${esc(f.name)}</span>
      <span class="location">${matches.length} совпадений · ${fmtSize(f.size)}</span>
      ${activePattern ? `<span class="severity ${patterns[activePattern].sev}">${patterns[activePattern].name}</span>` : ''}
    </div>`;
    if (o.group) {
      const lines = f.text.split('\n');
      let li = 0, printed = 0;
      for (; li < lines.length && printed < 30 && shown < SNIPPET_LIMIT; li++) {
        const starts = [...lines[li].matchAll(new RegExp(rx.source, rx.flags))];
        if (!starts.length) continue;
        let off = 0, out = '';
        for (const m of starts) {
          const s = m.index, e = s + m[0].length;
          out += esc(lines[li].slice(off, s)) + `<mark>${esc(lines[li].slice(s, e))}</mark>`;
          off = e;
        }
        html += `<div class="snippet" data-file="${esc(f.name)}" data-line="${li + 1}">L${li + 1}  ${out}${esc(lines[li].slice(off))}</div>`;
        printed++; shown++;
      }
    } else {
      for (const m of matches.slice(0, 10)) {
        const s = m.index, e = s + m[0].length;
        const a = Math.max(0, s - (o.context ? 80 : 0)), b = Math.min(f.text.length, e + (o.context ? 80 : 0));
        const lineNo = f.text.slice(0, s).split('\n').length;
        html += `<div class="snippet" data-file="${esc(f.name)}" data-line="${lineNo}">${a ? '…' : ''}${esc(f.text.slice(a, s))}<mark>${esc(m[0])}</mark>${esc(f.text.slice(e, b))}${b < f.text.length ? '…' : ''}</div>`;
        shown++;
      }
    }
    html += '</div>';
  }

  $('#statMatches').textContent = total;

  resultsEl.innerHTML = total
    ? `<div class="metabar"><span>Найдено <b>${total}</b> совпадений${shown >= SNIPPET_LIMIT ? ` (показаны первые ${SNIPPET_LIMIT})` : ''} · регистр: ${o.caseSensitive ? 'важен' : 'игнорируется'}</span>
       <span><button class="btn small" id="exportBtn">⬇ Экспорт CSV</button></span></div>` + html
    : '<div class="noresults">🕳️ Совпадений не найдено.</div>';

  $('#exportBtn') && ($('#exportBtn').onclick = exportCsv);
  lastTotal = total;
}

let lastTotal = 0;
let lastScan = null;

function scanAll() {
  if (!files.length) return toast('Сначала загрузите файлы', 'warn');
  const weights = { high: 10, medium: 4, low: 1, info: 0 };
  const sevNames = { high: 'Высокий', medium: 'Средний', low: 'Низкий', info: 'Инфо' };
  let grand = 0, totalScore = 0;
  const rows = [];
  for (const [key, p] of Object.entries(patterns)) {
    let count = 0, fileCount = 0;
    for (const f of files) {
      const rx = new RegExp(p.rx.source, p.rx.flags);
      const hits = [...f.text.matchAll(rx)];
      if (hits.length) fileCount++;
      count += hits.length;
    }
    grand += count;
    totalScore += count * (weights[p.sev] || 0);
    rows.push({ key, name: p.name, severity: p.sev, count, files: fileCount });
  }
  const grade = totalScore > 200 ? 'D' : totalScore > 80 ? 'C' : totalScore > 20 ? 'B' : 'A';
  lastScan = { at: new Date().toISOString(), grade, totalScore, grand, results: rows };
  const cards = rows.filter(r => r.count).sort((a, b) => b.count - a.count).map(r =>
    `<div class="feature" style="min-height:auto"><span class="severity ${r.severity}">${sevNames[r.severity]}</span><h3 style="margin:10px 0 4px">${r.count}</h3><p>${esc(r.name)} · ${r.files} файл(ов)</p></div>`
  ).join('');
  $('#results').innerHTML = `<div class="metabar"><span>Полное сканирование: <b>${grand}</b> совпадений · индекс риска <b>${totalScore}</b> → оценка <b>${grade}</b></span></div>
    <div class="features" style="padding:14px">${cards || '<div class="noresults" style="grid-column:1/-1">Совпадений не найдено</div>'}</div>`;
  $('#statMatches').textContent = grand;
  toast(`Сканирование завершено · оценка ${grade}`, 'ok');
}

function exportJson() {
  if (!lastScan && !lastTotal) return toast('Нечего экспортировать — сначала выполните поиск или сканирование', 'warn');
  const data = {
    tool: 'Faktasin v2',
    exportedAt: new Date().toISOString(),
    files: files.map(f => ({ name: f.name, size: f.size, lines: f.text.split('\n').length })),
    scan: lastScan,
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'faktasin-report.json';
  a.click();
  URL.revokeObjectURL(a.href);
  toast('JSON-отчёт скачан', 'ok');
}

/* ---------- экспорт CSV ---------- */
function exportCsv() {
  const rx = buildRegex();
  if (!rx || rx.invalid) return toast('Нечего экспортировать', 'warn');
  const rows = [['file', 'line', 'match', 'context']];
  for (const f of files) {
    for (const m of f.text.matchAll(new RegExp(rx.source, rx.flags))) {
      const lineNo = f.text.slice(0, m.index).split('\n').length;
      const line = f.text.split('\n')[lineNo - 1] ?? '';
      rows.push([f.name, lineNo, m[0], line.trim().slice(0, 160)]);
      if (rows.length > 5000) break;
    }
  }
  const csv = '\uFEFF' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = 'faktasin-search.csv';
  a.click();
  URL.revokeObjectURL(a.href);
  toast(`Экспортировано строк: ${rows.length - 1}`, 'ok');
}

/* ---------- очистка ---------- */
function clearAll() {
  files = [];
  activePattern = null;
  $$('.chip').forEach(c => c.classList.remove('active'));
  $('#searchInput').value = '';
  renderFiles(); idbSave(files); search();
  toast('Индекс очищен', 'ok');
}

/* ---------- публичный API для палитры команд ---------- */
export const searchApi = {
  focusInput: () => { $('#files').scrollIntoView(); $('#searchInput').focus(); },
  clear: clearAll,
  setPattern: key => {
    if (!patterns[key]) return;
    activePattern = key;
    $$('.chip').forEach(c => c.classList.toggle('active', c.dataset.pattern === key));
    search();
    $('#files').scrollIntoView({ behavior: 'smooth' });
  },
  patterns: () => Object.keys(patterns),
};

/* ---------- инициализация ---------- */
export async function initSearch() {
  // восстановление сохранённого индекса
  const saved = await idbLoad();
  if (saved.length) {
    files = saved;
    nextId = Math.max(...saved.map(f => f.id)) + 1;
    toast(`Восстановлен индекс: ${saved.length} файл(ов)`, 'ok');
  }
  renderFiles();

  $('#fileInput').onchange = e => { add(e.target.files); e.target.value = ''; };
  const dz = $('#dropzone');
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('drag'); };
  dz.ondragleave = () => dz.classList.remove('drag');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('drag'); add(e.dataTransfer.files); };

  // вставка текста из буфера (Ctrl+V на странице)
  addEventListener('paste', e => {
    const text = e.clipboardData?.getData('text');
    if (text && text.length > 20 && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
      addText('clipboard-' + new Date().toISOString().slice(11, 19).replace(/:/g, '') + '.txt', text);
    }
  });

  $$('.mode').forEach(b => {
    if (b.dataset.mode === mode) { $$('.mode').forEach(x => x.classList.remove('active')); b.classList.add('active'); }
    b.onclick = () => {
      $$('.mode').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      mode = b.dataset.mode; store.set('mode', mode);
      activePattern = null; $$('.chip').forEach(c => c.classList.remove('active'));
      search();
    };
  });

  $$('.chip').forEach(b => b.onclick = () => {
    const was = b.classList.contains('active');
    $$('.chip').forEach(c => c.classList.remove('active'));
    if (was) { activePattern = null; }
    else { b.classList.add('active'); activePattern = b.dataset.pattern; }
    search();
  });

  let timer;
  const input = $('#searchInput');
  input.oninput = () => {
    if (activePattern) { activePattern = null; $$('.chip').forEach(c => c.classList.remove('active')); }
    clearTimeout(timer); timer = setTimeout(search, 160);
  };
  input.onkeydown = e => {
    if (e.key === 'Enter') {
      const q = input.value.trim();
      if (q) { history = [q, ...history.filter(h => h !== q)].slice(0, 10); store.set('history', history); }
    }
    if (e.key === 'ArrowDown' && document.activeElement === input) {
      e.preventDefault(); $('#results').scrollTop = 0; $('#results .snippet')?.focus?.();
    }
  };
  $('#clearBtn').onclick = () => { input.value = ''; search(); input.focus(); };
  $('#clearAllBtn').onclick = clearAll;
  $('#scanAllBtn').onclick = scanAll;
  $('#exportJsonBtn').onclick = exportJson;
  $('#exportCsvBtn').onclick = exportCsv;

  ['caseToggle', 'contextToggle', 'groupToggle'].forEach(id => $('#' + id).onchange = search);
  search();
}
