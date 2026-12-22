/* Faktasin · demo.js — симуляция аудита цифрового следа (без сети)
   Улучшения: отменяемость, детерминированность, сохранение последнего запуска,
   экспорт отчёта в JSON и HTML. */
'use strict';

import { $, $$, store, toast } from './core.js';

const SITES = ['GitHub', 'GitLab', 'Habr', 'Dev.to', 'Medium', 'Steam', 'Keybase', 'Reddit',
  'Pinterest', 'Dribbble', 'Behance', 'SoundCloud', 'Last.fm', 'Chess.com', 'Lichess',
  'Kaggle', 'CodePen', 'Replit'];

const TR = { 'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'e', 'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ъ': '', 'ы': 'y', 'ь': '', 'э': 'e', 'ю': 'yu', 'я': 'ya' };
const translit = s => [...String(s).toLowerCase()].map(c => TR[c] || c).join('').replace(/[^a-z0-9]/g, '');
const sleep = n => new Promise(r => setTimeout(r, n));
const hash = s => { let h = 0; for (let i = 0; i < s.length; i++)h = (Math.imul(31, h) + s.charCodeAt(i)) | 0; return Math.abs(h); };

let runToken = 0;

function candidatesOf(user, name, email) {
  const out = [];
  if (user) out.push(user);
  if (name) {
    const p = name.trim().split(/[\s._-]+/).map(translit).filter(Boolean);
    if (p.length > 1) [p[0] + p.at(-1), p[0] + '.' + p.at(-1), p[0][0] + p.at(-1)].forEach(v => !out.includes(v) && out.push(v));
  }
  if (email && !out.includes(email.split('@')[0])) out.push(email.split('@')[0]);
  return out;
}

async function runDemo(input, line, setStep) {
  const token = ++runToken;
  const guard = async ms => { await sleep(ms); if (token !== runToken) throw 'cancelled'; };

  line('[auth] основание принято');
  await guard(350); setStep(1);

  const candidates = candidatesOf(input.user, input.name, input.email);
  if (!candidates.length) { line('[input] нет входных данных — укажите username, имя или email'); return null; }
  line('[input] кандидаты: ' + candidates.join(', '));
  await guard(400); setStep(2);

  const bad = SITES.slice(0, 1 + (hash(input.auth) % 3));
  const good = SITES.filter(s => !bad.includes(s));
  line('[calib] исключены: ' + bad.join(', '));
  await guard(500); setStep(3);

  const findings = [];
  for (const c of candidates.slice(0, 4)) {
    await guard(280);
    const h = hash(c + input.auth) % 7;
    const found = [...new Set(Array.from({ length: h }, (_, i) => good[(h + i * 3) % good.length]))];
    if (found.length) {
      const sev = found.length >= 5 ? 'medium' : 'low';
      line('[probe] ' + c + ' найден на ' + found.length + ' сайтах');
      findings.push({ sev, title: `Ник «${c}»: найден на ${found.length} сайтах`, detail: found.join(', '), adv: 'Проверить принадлежность профиля вручную и ограничить публичность.' });
    } else {
      line('[probe] ' + c + ': совпадений нет');
      findings.push({ sev: 'info', title: `Ник «${c}»: совпадений нет`, detail: '', adv: '' });
    }
  }

  await guard(350); setStep(4);
  if (input.email) {
    line('[email] проверка email-модуля завершена');
    if (hash(input.email) % 3 === 0) {
      findings.push({ sev: 'medium', title: 'Email мог появиться в утечках', detail: 'Симуляция: ExampleBreach1, ExampleBreach2', adv: 'Сменить пароль и включить 2FA.' });
    }
  }

  await guard(350); setStep(5);
  const weights = { high: 10, medium: 4, low: 1, info: 0 };
  const points = findings.reduce((n, f) => n + (weights[f.sev] || 0), 0);
  const grade = points > 20 ? 'D' : points > 10 ? 'C' : points > 3 ? 'B' : 'A';
  line('[score] баллов риска: ' + points + ' → оценка ' + grade);
  await guard(300); setStep(6);
  line('[report] симуляция завершена ✓');

  return { input, candidates, findings, points, grade, ts: new Date().toISOString() };
}

function renderFindings(report) {
  $('#findings').innerHTML = `
    <div style="display:flex;align-items:center;margin-top:14px">
      <span class="grade-badge grade-${report.grade}">${report.grade}</span>
      <h3 style="margin:0;font-size:15px">Находки · ${report.points} баллов<br>
      <span style="color:var(--muted);font-weight:400;font-size:12px">${new Date(report.ts).toLocaleString('ru-RU')}</span></h3>
      <span style="margin-left:auto;display:flex;gap:6px">
        <button class="btn small" id="dlJson">JSON</button>
        <button class="btn small" id="dlHtml">HTML</button>
      </span>
    </div>` +
    report.findings.map(f => `<div class="finding ${f.sev}"><b>${f.title}</b>
      ${f.detail ? `<div style="color:var(--muted);margin-top:4px">${f.detail}</div>` : ''}
      ${f.adv ? `<div class="adv">Что сделать: ${f.adv}</div>` : ''}</div>`).join('');

  $('#dlJson').onclick = () => download('faktasin-report.json',
    JSON.stringify(report, null, 2), 'application/json');
  $('#dlHtml').onclick = () => download('faktasin-report.html', htmlReport(report), 'text/html');
}

function htmlReport(r) {
  const rows = r.findings.map(f => `<tr><td><b>${f.sev.toUpperCase()}</b></td><td>${f.title}</td><td>${f.detail || '—'}</td><td>${f.adv || '—'}</td></tr>`).join('');
  return `<!doctype html><meta charset="utf-8"><title>Faktasin · отчёт</title>
<style>body{font-family:system-ui;max-width:820px;margin:40px auto;padding:0 20px;color:#222}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;font-size:14px;text-align:left}
.g{display:inline-block;width:48px;height:48px;line-height:48px;text-align:center;border-radius:12px;color:#fff;font-size:24px;font-weight:800;background:${r.grade === 'D' ? '#c93670' : r.grade === 'C' ? '#a8741a' : '#1d9a5f'}}</style>
<h1>Faktasin — аудит цифрового следа</h1>
<p><b>Основание:</b> ${r.input.auth}<br><b>Дата:</b> ${new Date(r.ts).toLocaleString('ru-RU')}<br>
<b>Кандидаты:</b> ${r.candidates.join(', ')}</p>
<p>Оценка: <span class="g">${r.grade}</span> · баллов риска: ${r.points}</p>
<table><tr><th>Severity</th><th>Находка</th><th>Детали</th><th>Рекомендация</th></tr>${rows}</table>
<p><i>Отчёт сгенерирован симуляцией в браузере. Реальные сетевые проверки не выполнялись.</i></p>`;
}

function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
  toast('Отчёт сохранён: ' + name, 'ok');
}

export const demoApi = {
  rerun: () => $('#demoForm')?.requestSubmit(),
};

export function initDemo(setTab) {
  // восстановить последний запуск
  const last = store.get('lastReport', null);
  if (last) {
    $('#demoLog').textContent = '[restore] показан последний сохранённый запуск\n';
    renderFindings(last);
  }

  $('#demoForm').onsubmit = async e => {
    e.preventDefault();
    const input = {
      auth: $('#demoAuth').value.trim(),
      user: $('#demoUser').value.trim(),
      email: $('#demoEmail').value.trim(),
      name: $('#demoName').value.trim(),
    };
    if (input.auth.length < 8) return toast('Основание проверки — минимум 8 символов', 'err');

    const log = $('#demoLog'), btn = $('#demoRun'), stopBtn = $('#demoStop');
    log.textContent = ''; $('#findings').innerHTML = '';
    btn.disabled = true; stopBtn.hidden = false;
    const token = runToken + 1;

    const line = t => { log.textContent += t + '\n'; log.scrollTop = log.scrollHeight; };
    try {
      const report = await runDemo(input, line, setTab);
      if (report) {
        renderFindings(report);
        store.set('lastReport', report);
        toast('Симуляция завершена. Отчёт можно скачать.', 'ok');
      }
    } catch (err) {
      if (err === 'cancelled') line('[abort] запуск остановлен пользователем');
    } finally {
      if (token === runToken) { btn.disabled = false; stopBtn.hidden = true; }
    }
  };

  $('#demoStop').onclick = () => {
    runToken++;
    $('#demoRun').disabled = false;
    $('#demoStop').hidden = true;
    toast('Запуск остановлен', 'warn');
  };
}
