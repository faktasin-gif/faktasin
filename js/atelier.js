import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

document.querySelectorAll(".mark").forEach((node) => {
  node.textContent = "<" + "/>";
});

const stage = document.querySelector("[data-stage]");
if (stage) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  stage.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
  camera.position.set(0.2, 0.08, 5.15);
  scene.add(new THREE.AmbientLight(0xffffff, 0.28));
  const key = new THREE.DirectionalLight(0xfff6ec, 1.85);
  key.position.set(2.8, 3.4, 2.2);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xe7e0d4, 0.7);
  fill.position.set(0.4, 0.2, 4.2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xb7c0cc, 0.72);
  rim.position.set(-3.1, 1.1, -1.4);
  scene.add(rim);
  const geo = new THREE.SphereGeometry(1, 220, 400);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    const fold =
      1 +
      Math.sin(v.x * 2.15 + 0.55) * Math.cos(v.y * 1.35) * 0.24 +
      Math.cos(v.z * 2.35 - 0.25) * Math.sin(v.x * 1.15 + v.y) * 0.17 +
      Math.sin(v.y * 2.7 + v.z * 1.65) * 0.12 +
      Math.cos(v.x * 3.1 + v.z * 1.9) * 0.05;
    const flow = v.y * 3.15 + Math.sin(v.x * 2.25 + v.z * 1.05) * 0.42 + Math.cos(v.z * 2.5) * 0.14;
    const rib = Math.sin(flow * 54);
    v.multiplyScalar(fold + rib * 0.028);
    v.x *= 1.2;
    v.y *= 0.72;
    v.z *= 1.04;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({
      color: 0x121212,
      roughness: 0.86,
      metalness: 0.02,
      clearcoat: 0,
      sheen: 0.16,
      sheenColor: new THREE.Color("#c9c3b8"),
      sheenRoughness: 0.75,
      envMapIntensity: 0.32,
    }),
  );
  const wide = () => matchMedia("(min-width: 960px)").matches;
  scene.add(mesh);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pointer = { x: 0, y: 0 };
  if (!reduced && matchMedia("(pointer: fine)").matches) {
    addEventListener("pointermove", (e) => {
      pointer.x = e.clientX / innerWidth - 0.5;
      pointer.y = e.clientY / innerHeight - 0.5;
    });
  }
  const fit = () => {
    const r = stage.getBoundingClientRect();
    renderer.setSize(r.width, r.height, false);
    camera.aspect = r.width / Math.max(r.height, 1);
    camera.updateProjectionMatrix();
    mesh.position.set(wide() ? 1.15 : 0, wide() ? 0.28 : 0.02, 0);
    mesh.scale.setScalar(wide() ? 0.96 : 0.86);
  };
  fit();
  addEventListener("resize", fit);
  const clock = new THREE.Clock();
  const loop = () => {
    const d = Math.min(clock.getDelta(), 0.05);
    if (!reduced) {
      mesh.rotation.y += d * 0.16;
      mesh.rotation.x += (0.18 + pointer.y * -0.18 - mesh.rotation.x) * Math.min(1, d * 2);
    }
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  mesh.rotation.set(0.18, 0.42, 0.02);
  loop();
}

const patterns = [
  ["email", "Почта", "high", /[\w.+-]+@[\w-]+\.[\w.-]+/gi],
  ["phone", "Телефон", "medium", /(?:\+?7|8)[\s-(]?\d{3}[\s)-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}/g],
  ["ip", "IP", "high", /\b(?:\d{1,3}\.){3}\d{1,3}\b/g],
  ["location", "Локация", "medium", /(?:г\.?\s*|город\s*|адрес\s*)[А-Яа-яЁёA-Za-z-]{2,40}|\b(?:Москва|Санкт-Петербург|Казань)\b/gi],
  ["identity", "Личность", "medium", /(?:меня зовут|директор|инженер)\b/gi],
  ["url", "Ссылки", "low", /https?:\/\/[^\s"'<>]+/gi],
  ["nick", "Ники", "low", /@[A-Za-z0-9_]{2,30}/g],
  ["date", "Даты", "info", /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b/g],
];
const sev = { high: "высокий", medium: "средний", low: "низкий", info: "инфо" };
const weight = { high: 10, medium: 4, low: 1, info: 0 };
const SAMPLE = "Демонстрационный файл Faktasin. Данные вымышлены.\nМеня зовут Анна Демедова, инженер.\nПочта: anna.demo@example.com\nРезерв: ivan.petrov@example.org\nТелефон: +7 495 000-00-00\nIP стенда: 203.0.113.24\nАдрес: город Москва\nНик: @demo_user\nСсылка: https://example.com/profile/demo\nДата: 12.03.1994\n";
let files = [];
let mode = "text";
let active = null;
const $ = (s) => document.querySelector(s);
const note = (t) => { const n = $("#note"); if (n) n.textContent = t; };
function renderFiles() {
  const box = $("#fileList");
  if (!box) return;
  box.innerHTML = files.map((f, i) => `<div class="file-row"><span class="file-name">${escape(f.name)}</span><button class="icon-btn" data-i="${i}" aria-label="Убрать">×</button></div>`).join("");
  box.querySelectorAll("button").forEach((b) => b.onclick = () => { files.splice(+b.dataset.i, 1); renderFiles(); search(); });
  const lines = files.reduce((n, f) => n + f.text.split("\n").length, 0);
  $("#stats").textContent = `${files.length} файлов · ${lines} строк`;
}
function addText(name, text) {
  if (files.some((f) => f.name === name)) return note("Уже в индексе.");
  files.push({ name, text: text.slice(0, 1500000), size: text.length });
  renderFiles();
  search();
}
async function ingest(list) {
  for (const file of list) {
    if (file.size > 15 * 1024 * 1024) continue;
    if (/\.zip$/i.test(file.name) && globalThis.JSZip) {
      const zip = await JSZip.loadAsync(file);
      for (const [path, entry] of Object.entries(zip.files).slice(0, 30)) {
        if (entry.dir || !/\.(txt|md|csv|json|html?|log)$/i.test(path)) continue;
        addText(`${file.name} / ${path}`, await entry.async("string"));
      }
      continue;
    }
    addText(file.name, await file.text());
  }
  note("Файлы остались в этой вкладке.");
}
function search() {
  const q = $("#q").value.trim();
  const out = $("#results");
  if (!files.length) { out.innerHTML = ""; return; }
  const found = active ? patterns.find((p) => p[0] === active) : null;
  let src = found ? found[3].source : q;
  if (!found) {
    if (!q) { out.innerHTML = ""; $("#matchStat").textContent = "0 совпадений"; return; }
    const lit = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    src = mode === "regex" ? q : mode === "word" ? `\\b${lit}\\b` : lit;
  }
  let rx;
  try { rx = new RegExp(src, found ? found[3].flags : "gi"); }
  catch { out.textContent = "Выражение не собирается."; return; }
  let total = 0, html = "";
  for (const f of files) {
    const hits = [...f.text.matchAll(rx)];
    if (!hits.length) continue;
    total += hits.length;
    html += `<article class="result"><div class="result-head"><strong>${f.name}</strong><span class="quiet">${hits.length}${found ? " · " + sev[found[2]] : ""}</span></div>`;
    hits.slice(0, 4).forEach((m) => {
      const s = m.index ?? 0;
      const line = f.text.slice(0, s).split("\n").length;
      const before = f.text.slice(Math.max(0, s - 48), s).replace(/\s+/g, " ");
      const after = f.text.slice(s + m[0].length, s + m[0].length + 48).replace(/\s+/g, " ");
      html += `<p class="snippet">${line} · ${escape(before)} <mark>${escape(m[0])}</mark> ${escape(after)}</p>`;
    });
    html += "</article>";
  }
  out.innerHTML = html || `<p class="quiet">Совпадений нет.</p>`;
  $("#matchStat").textContent = `${total} совпадений`;
}
function escape(s) {
  return s.replace(/[&<>]/g, (c) => (c === "&" ? "&" + "amp;" : c === "<" ? "&" + "lt;" : "&" + "gt;"));
}
function grade(score) { return score > 200 ? "D" : score > 80 ? "C" : score > 20 ? "B" : "A"; }
function scan() {
  if (!files.length) return note("Сначала положите файлы в индекс.");
  let score = 0, total = 0, html = "";
  for (const p of patterns) {
    let count = 0;
    for (const f of files) count += [...f.text.matchAll(new RegExp(p[3].source, p[3].flags))].length;
    score += count * weight[p[2]];
    total += count;
    if (count) html += `<p class="snippet">${p[1]} · ${count} · ${sev[p[2]]}</p>`;
  }
  const g = grade(score);
  $("#results").innerHTML = `<div class="result"><div class="grade">${g}</div><p class="quiet">Индекс ${score}. Буква описывает этот набор файлов, не человека.</p>${html}</div>`;
  $("#matchStat").textContent = `${total} совпадений`;
  note(`Сводка: оценка ${g}.`);
}
$("#fileInput")?.addEventListener("change", (e) => { ingest(e.target.files); e.target.value = ""; });
$("#pick")?.addEventListener("click", () => $("#fileInput").click());
$("#sample")?.addEventListener("click", () => addText("пример-faktasin.txt", SAMPLE));
$("#q")?.addEventListener("input", () => { active = null; document.querySelectorAll("[data-pattern]").forEach((b) => b.dataset.on = "false"); search(); });
document.querySelectorAll("[data-mode]").forEach((b) => b.onclick = () => {
  mode = b.dataset.mode;
  document.querySelectorAll("[data-mode]").forEach((x) => x.dataset.on = String(x === b));
  search();
});
document.querySelectorAll("[data-pattern]").forEach((b) => b.onclick = () => {
  active = active === b.dataset.pattern ? null : b.dataset.pattern;
  document.querySelectorAll("[data-pattern]").forEach((x) => x.dataset.on = String(x.dataset.pattern === active));
  search();
});
$("#scan")?.addEventListener("click", scan);
$("#clear")?.addEventListener("click", () => { files = []; active = null; renderFiles(); $("#results").innerHTML = ""; $("#q").value = ""; note("Индекс очищен."); });
const dz = $("#drop");
dz?.addEventListener("dragover", (e) => e.preventDefault());
dz?.addEventListener("drop", (e) => { e.preventDefault(); ingest(e.dataTransfer.files); });
renderFiles();

const TR = {а:"a",б:"b",в:"v",г:"g",д:"d",е:"e",ё:"e",ж:"zh",з:"z",и:"i",й:"y",к:"k",л:"l",м:"m",н:"n",о:"o",п:"p",р:"r",с:"s",т:"t",у:"u",ф:"f",х:"kh",ц:"ts",ч:"ch",ш:"sh",щ:"shch",ъ:"",ы:"y",ь:"",э:"e",ю:"yu",я:"ya"};
const translit = (s) => [...s.toLowerCase()].map((c) => TR[c] ?? c).join("").replace(/[^a-z0-9]+/g, "");
$("#demoForm")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const basis = $("#basis").value.trim();
  const name = $("#name").value.trim();
  const user = $("#user").value.trim();
  const email = $("#email").value.trim();
  if (basis.length < 8 || (!name && !user && !email)) return;
  const parts = name.split(/\s+/).map(translit).filter(Boolean);
  const nicks = [...new Set([user, (email.split("@")[0] || ""), parts.length > 1 ? `${parts[0]}.${parts[1]}` : parts[0]].filter(Boolean))];
  const lines = [
    "Сеть не используется. Это порядок аудита, не запросы к площадкам.",
    `Основание принято: «${basis}».`,
    nicks.length ? `Варианты ника: ${nicks.join(", ")}.` : "Ник не задан.",
    "Калибровка контрольным ником отсекает площадки с ложными совпадениями.",
    "Учебная оценка не измеряет реальный след.",
  ];
  const log = $("#log");
  log.textContent = "";
  for (const line of lines) {
    await new Promise((r) => setTimeout(r, 200));
    log.textContent += line + "\n";
  }
  $("#demoGrade").textContent = nicks.length > 2 ? "B" : "A";
});
