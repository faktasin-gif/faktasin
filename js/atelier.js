import { marbleUrl } from "./marble-data.js";

document.querySelectorAll(".mark").forEach((node) => {
  node.textContent = "<" + "/>";
});

document.documentElement.style.setProperty("--marble", `url("${marbleUrl}")`);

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
let hoverId = null;
let scanCounts = null;
let scanGrade = null;
let lastTotal = 0;
let stoneApi = null;

const $ = (s) => document.querySelector(s);
const note = (t) => { const n = $("#note"); if (n) n.textContent = t; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function nameOf(id) {
  return patterns.find((p) => p[0] === id)?.[1] ?? "";
}

function paintPlinth() {
  const shown = hoverId || active;
  const kicker = $("#ribKicker");
  const label = $("#ribLabel");
  const hint = $("#ribHint");
  const gradeEl = $("#plinthGrade");
  if (kicker) kicker.textContent = shown ? "След" : scanGrade ? "Сводка" : "Камень";
  if (label) label.textContent = shown ? nameOf(shown) : "Чёрный мрамор";
  if (gradeEl) gradeEl.textContent = scanGrade || "—";
  if (!hint) return;
  if (hoverId && hoverId !== active) hint.textContent = `Нажмите грань «${nameOf(hoverId)}».`;
  else if (!files.length) hint.textContent = "Сначала файл или пример. Потом грань считает.";
  else if (active) hint.textContent = lastTotal ? `${lastTotal} в этой грани. Камень можно повернуть.` : "В этой грани пусто.";
  else if (scanGrade) hint.textContent = "Свет прожилок — сколько следа нашлось.";
  else hint.textContent = "Поверните камень. Нажмите грань — включится след.";
}

function heatMap() {
  if (active) {
    const map = Object.fromEntries(patterns.map((p) => [p[0], 0]));
    map[active] = lastTotal;
    return map;
  }
  if ($("#q")?.value.trim()) return null;
  return scanCounts;
}

function paintStone() {
  stoneApi?.apply({ counts: heatMap(), active, hoverId });
  paintPlinth();
}

function renderFiles() {
  const box = $("#fileList");
  if (!box) return;
  box.innerHTML = files.map((f, i) => `<div class="file-row"><span class="file-name">${escapeHtml(f.name)}</span><button class="icon-btn" data-i="${i}" type="button" aria-label="Убрать">×</button></div>`).join("");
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
  if (!files.length) {
    out.innerHTML = "";
    $("#matchStat").textContent = "0 совпадений";
    lastTotal = 0;
    paintStone();
    return;
  }
  const found = active ? patterns.find((p) => p[0] === active) : null;
  let src = found ? found[3].source : q;
  if (!found) {
    if (!q) {
      out.innerHTML = "";
      $("#matchStat").textContent = "0 совпадений";
      lastTotal = 0;
      paintStone();
      return;
    }
    const lit = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    src = mode === "regex" ? q : mode === "word" ? `\\b${lit}\\b` : lit;
  }
  let rx;
  try { rx = new RegExp(src, found ? found[3].flags : "gi"); }
  catch { out.textContent = "Выражение не собирается."; paintStone(); return; }
  let total = 0;
  let html = "";
  for (const f of files) {
    const hits = [...f.text.matchAll(rx)];
    if (!hits.length) continue;
    total += hits.length;
    html += `<article class="result"><div class="result-head"><strong>${escapeHtml(f.name)}</strong><span class="quiet">${hits.length}${found ? " · " + sev[found[2]] : ""}</span></div>`;
    hits.slice(0, 4).forEach((m) => {
      const s = m.index ?? 0;
      const line = f.text.slice(0, s).split("\n").length;
      const before = f.text.slice(Math.max(0, s - 48), s).replace(/\s+/g, " ");
      const after = f.text.slice(s + m[0].length, s + m[0].length + 48).replace(/\s+/g, " ");
      html += `<p class="snippet">${line} · ${escapeHtml(before)} <mark>${escapeHtml(m[0])}</mark> ${escapeHtml(after)}</p>`;
    });
    html += "</article>";
  }
  out.innerHTML = html || `<p class="quiet">Совпадений нет.</p>`;
  lastTotal = total;
  $("#matchStat").textContent = `${total} совпадений`;
  paintStone();
}

function escapeHtml(s) {
  return s.replace(/[&<>]/g, (c) => (c === "&" ? "&" + "amp;" : c === "<" ? "&" + "lt;" : "&" + "gt;"));
}

function grade(score) { return score > 200 ? "D" : score > 80 ? "C" : score > 20 ? "B" : "A"; }

function syncChips() {
  document.querySelectorAll("[data-pattern]").forEach((x) => {
    const on = x.dataset.pattern === active;
    x.dataset.on = String(on);
    x.setAttribute("aria-pressed", String(on));
  });
}

function selectPattern(id) {
  active = active === id ? null : id;
  if (active) scanCounts = null;
  syncChips();
  search();
  if (active && matchMedia("(max-width: 959px)").matches) {
    $("#drop")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function scan() {
  if (!files.length) return note("Сначала положите файлы в индекс.");
  let score = 0;
  let total = 0;
  let html = "";
  const counts = {};
  for (const p of patterns) {
    let count = 0;
    for (const f of files) count += [...f.text.matchAll(new RegExp(p[3].source, p[3].flags))].length;
    counts[p[0]] = count;
    score += count * weight[p[2]];
    total += count;
    if (count) html += `<p class="snippet">${p[1]} · ${count} · ${sev[p[2]]}</p>`;
  }
  const g = grade(score);
  scanCounts = counts;
  scanGrade = g;
  active = null;
  lastTotal = total;
  syncChips();
  $("#results").innerHTML = `<div class="result"><p class="quiet">Индекс ${score}. Буква на камне описывает этот набор, не человека.</p>${html}</div>`;
  $("#matchStat").textContent = `${total} совпадений`;
  note(`Сводка: оценка ${g}.`);
  paintStone();
}

$("#fileInput")?.addEventListener("change", (e) => { ingest(e.target.files); e.target.value = ""; });
$("#pick")?.addEventListener("click", () => $("#fileInput").click());
$("#sample")?.addEventListener("click", () => addText("пример-faktasin.txt", SAMPLE));
$("#q")?.addEventListener("input", () => {
  active = null;
  syncChips();
  search();
});
document.querySelectorAll("[data-mode]").forEach((b) => b.onclick = () => {
  mode = b.dataset.mode;
  document.querySelectorAll("[data-mode]").forEach((x) => x.dataset.on = String(x === b));
  search();
});
document.querySelectorAll("[data-pattern]").forEach((b) => b.onclick = () => selectPattern(b.dataset.pattern));
$("#scan")?.addEventListener("click", scan);
$("#clear")?.addEventListener("click", () => {
  files = [];
  active = null;
  scanCounts = null;
  scanGrade = null;
  lastTotal = 0;
  syncChips();
  renderFiles();
  $("#results").innerHTML = "";
  $("#q").value = "";
  $("#matchStat").textContent = "0 совпадений";
  note("Индекс очищен.");
  paintStone();
});
const dz = $("#drop");
dz?.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag"); });
dz?.addEventListener("dragleave", () => dz.classList.remove("drag"));
dz?.addEventListener("drop", (e) => { e.preventDefault(); dz.classList.remove("drag"); ingest(e.dataTransfer.files); });
syncChips();
renderFiles();
paintPlinth();

addEventListener("keydown", (e) => {
  if (/INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
  const n = Number(e.key);
  if (n >= 1 && n <= patterns.length) selectPattern(patterns[n - 1][0]);
});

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

function shapeOf(src) {
  const dir = src.clone().normalize();
  const p = dir.clone();
  const flow = p.y * 3.15 + Math.sin(p.x * 2.25 + p.z * 1.05) * 0.42 + Math.cos(p.z * 2.5) * 0.14;
  const fold =
    1 +
    Math.sin(p.x * 2.15 + 0.55) * Math.cos(p.y * 1.35) * 0.22 +
    Math.cos(p.z * 2.35 - 0.25) * Math.sin(p.x * 1.15 + p.y) * 0.16 +
    Math.sin(p.y * 2.7 + p.z * 1.65) * 0.11 +
    Math.cos(p.x * 3.1 + p.z * 1.9) * 0.05;
  const rib = Math.sin(flow * 16);
  p.multiplyScalar(fold + rib * 0.05);
  p.x *= 1.18;
  p.y *= 0.74;
  p.z *= 1.02;
  let wedge = -1;
  if (Math.abs(dir.y) <= 0.84) {
    const az = Math.atan2(dir.z, dir.x);
    wedge = Math.floor(((az + Math.PI) / (Math.PI * 2)) * patterns.length) % patterns.length;
  }
  return { p, wedge };
}

function uvOf(p) {
  const ax = Math.abs(p.x);
  const ay = Math.abs(p.y);
  const az = Math.abs(p.z);
  let u;
  let v;
  if (ax >= ay && ax >= az) { u = p.z * 0.38 + 0.5; v = p.y * 0.5 + 0.5; }
  else if (ay >= az) { u = p.x * 0.38 + 0.5; v = p.z * 0.38 + 0.5; }
  else { u = p.x * 0.38 + 0.5; v = p.y * 0.5 + 0.5; }
  return [clamp(u, 0.02, 0.98), clamp(v, 0.02, 0.98)];
}

async function bootStone() {
  const stage = document.querySelector("[data-stage]");
  if (!stage) return;
  let THREE;
  let RoomEnvironment;
  try {
    THREE = await import("three");
    ({ RoomEnvironment } = await import("three/addons/environments/RoomEnvironment.js"));
  } catch {
    const hint = $("#ribHint");
    if (hint) hint.textContent = "Камень не собрался. Поиск рядом работает как прежде.";
    return;
  }

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  stage.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  camera.position.set(0, 0.16, 4.85);
  scene.add(new THREE.AmbientLight(0xfff6ec, 0.22));
  const key = new THREE.DirectionalLight(0xfff4e8, 2.05);
  key.position.set(2.6, 3.6, 2.4);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xe7e0d4, 0.55);
  fill.position.set(-2.2, 0.4, 3.2);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xc5ccd6, 0.85);
  rim.position.set(-3.2, 1.4, -2.2);
  scene.add(rim);

  const img = new Image();
  img.src = marbleUrl;
  await img.decode();
  const tex = new THREE.Texture(img);
  tex.needsUpdate = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const src = new THREE.SphereGeometry(1, 112, 156);
  const pos = src.attributes.position;
  const index = src.index;
  const positions = [];
  const uvs = [];
  const wedgeVals = [];
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const vc = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    const A = shapeOf(va.fromBufferAttribute(pos, index.getX(i)));
    const B = shapeOf(vb.fromBufferAttribute(pos, index.getX(i + 1)));
    const C = shapeOf(vc.fromBufferAttribute(pos, index.getX(i + 2)));
    for (const t of [A, B, C]) {
      positions.push(t.p.x, t.p.y, t.p.z);
      uvs.push(...uvOf(t.p));
      wedgeVals.push(t.wedge);
    }
  }
  src.dispose();

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("aWedge", new THREE.Float32BufferAttribute(wedgeVals, 1));
  const colors = new Float32Array((positions.length / 3) * 3);
  colors.fill(1);
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex,
    vertexColors: true,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    sheen: 0.36,
    sheenColor: new THREE.Color("#f3efe6"),
    sheenRoughness: 0.48,
    envMapIntensity: 1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const group = new THREE.Group();
  group.add(mesh);

  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = shadowCanvas.height = 256;
  const sg = shadowCanvas.getContext("2d");
  const grd = sg.createRadialGradient(128, 128, 16, 128, 128, 118);
  grd.addColorStop(0, "rgba(0,0,0,0.55)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  sg.fillStyle = grd;
  sg.fillRect(0, 0, 256, 256);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 2.1),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.02;
  group.add(shadow);
  scene.add(group);
  group.rotation.set(0.3, -0.62, 0.03);

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let fitScale = 1;
  let targetX = 0.3;
  let velY = 0;
  let drag = null;
  let frame = 0;

  const facetOf = (face) => {
    const attr = geo.attributes.aWedge;
    const a = attr.getX(face.a);
    const b = attr.getX(face.b);
    const c = attr.getX(face.c);
    const w = a === b || a === c ? a : b === c ? b : a;
    if (w < 0) return null;
    return patterns[w]?.[0] ?? null;
  };

  const pick = (e) => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(mesh, false)[0];
    return hit?.face ? facetOf(hit.face) : null;
  };

  const paintFacets = () => {
    const counts = heatMap() || {};
    const attr = geo.attributes.aWedge;
    const color = geo.attributes.color;
    for (let i = 0; i < attr.count; i++) {
      const w = attr.getX(i);
      let lift = 1;
      if (w >= 0) {
        const id = patterns[w][0];
        const heat = Math.min(1, (counts[id] || 0) / 6);
        if (id === active) lift += 0.55 + heat * 0.9;
        else if (id === hoverId) lift += 0.28;
        else lift += heat * 0.85;
      }
      color.setXYZ(i, lift, lift, lift * 0.97);
    }
    color.needsUpdate = true;
  };

  stoneApi = { apply: paintFacets };
  paintFacets();
  paintPlinth();

  const setHover = (id) => {
    if (hoverId === id) return;
    hoverId = id;
    intensities();
    paintPlinth();
  };

  const canvas = renderer.domElement;
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId, type: e.pointerType, scroll: false };
    velY = 0;
    stage.focus({ preventScroll: true });
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) {
      if (!drag && e.pointerType !== "touch") setHover(pick(e));
      return;
    }
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (!drag.scroll && drag.type === "touch" && Math.abs(dy) > Math.abs(dx) * 1.35 && drag.moved < 22) drag.scroll = true;
    if (drag.scroll || drag.moved < 4) return;
    group.rotation.y += dx * 0.007;
    targetX = clamp(targetX + dy * 0.0045, -0.35, 0.55);
    group.rotation.x = targetX;
    velY = dx * 0.007;
    drag.x = e.clientX;
    drag.y = e.clientY;
    canvas.style.cursor = "grabbing";
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved;
    drag = null;
    canvas.style.cursor = "grab";
    if (moved < 8) {
      const id = pick(e);
      if (id) selectPattern(id);
    }
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", () => { if (!drag) setHover(null); });
  canvas.style.cursor = "grab";

  stage.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") { group.rotation.y -= 0.14; velY = 0; e.preventDefault(); }
    if (e.key === "ArrowRight") { group.rotation.y += 0.14; velY = 0; e.preventDefault(); }
    if (e.key === "ArrowUp") { targetX = clamp(targetX - 0.08, -0.35, 0.55); e.preventDefault(); }
    if (e.key === "ArrowDown") { targetX = clamp(targetX + 0.08, -0.35, 0.55); e.preventDefault(); }
  });

  const fit = () => {
    const r = stage.getBoundingClientRect();
    renderer.setSize(Math.max(r.width, 1), Math.max(r.height, 1), false);
    camera.aspect = r.width / Math.max(r.height, 1);
    camera.updateProjectionMatrix();
    fitScale = r.height < 460 ? 0.86 : 0.98;
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(stage);

  let live = false;
  const loop = () => {
    if (document.hidden) { live = false; return; }
    live = true;
    frame = requestAnimationFrame(loop);
    if (!reduced) {
      if (!drag) {
        group.rotation.y += velY;
        velY *= 0.92;
        group.rotation.x += (targetX - group.rotation.x) * 0.12;
      }
      const breathe = 1 + Math.sin(performance.now() * 0.0006) * 0.012;
      group.scale.setScalar(fitScale * breathe);
    } else {
      group.rotation.x = targetX;
      group.scale.setScalar(fitScale);
    }
    renderer.render(scene, camera);
  };
  loop();

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !live) loop();
  });
}

bootStone();

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}

console.info("%cFaktasin%c камень считает локально. Файлы не уходят из вкладки.", "color:#f3efe6;font-weight:600", "color:#a39e94");
