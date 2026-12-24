// Carrete: estante, cámara, cuarto oscuro y copias. GPL-2.0.
{
const $ = id => document.getElementById(id);
const film = k => FILMS.find(f => f.k === k) || FILMS[0];
const nombre = f => f.b + ' ' + f.n;
const espera = ms => new Promise(r => setTimeout(r, ms));
let notaT;
const nota = t => { $('nota').textContent = t; $('nota').classList.add('si'); clearTimeout(notaT); notaT = setTimeout(() => $('nota').classList.remove('si'), 3200); };

// ---------- guardado en el teléfono (IndexedDB; en memoria si el navegador no lo permite)
const Caja = (() => {
  const mem = new Map(); let persistente = true;
  const db = new Promise(ok => { try {
    const r = indexedDB.open('carrete', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('c');
    r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => { persistente = false; ok(null); };
  } catch { persistente = false; ok(null); } });
  const op = async (modo, f) => { const d = await db; if (!d) return null; return new Promise((ok, mal) => { const t = d.transaction('c', modo), q = f(t.objectStore('c')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => mal(t.error || new Error('Sin espacio')); }); };
  return {
    async lee(k) { if (mem.has(k)) return mem.get(k); return (await op('readonly', s => s.get(k))) ?? undefined; },
    async pon(k, v) { if (!(await db)) { mem.set(k, v); return; } await op('readwrite', s => s.put(v, k)); },
    async borra(k) { mem.delete(k); await op('readwrite', s => s.delete(k)); },
    listo: () => db.then(() => persistente)
  };
})();
// Las fotos se guardan como bytes: Safari los conserva mejor que los Blob
const ponFoto = async (k, blob) => Caja.pon(k, await blob.arrayBuffer());
const leeFoto = async k => { const b = await Caja.lee(k); return b && new Blob([b], { type: 'image/jpeg' }); };

let E = { sel: 'portra400', repisa: 'neg', favs: [], rec: [], rollos: [], modo: 'basico', exp: 36, visor: 'clasico', tam: 'L', fecha: 'no', lab: 'auto' };
let cola = Promise.resolve();
const guarda = () => (cola = cola.then(() => Caja.pon('estado', JSON.parse(JSON.stringify(E)))).catch(() => nota('No queda espacio para guardar. Elimina algún rollo.')));
const actual = () => E.rollos.find(r => r.e === 'abierto' || r.e === 'lleno');
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- imágenes
const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const suelta = c => { if (c && c.tagName === 'CANVAS') c.width = c.height = 0; }; // Safari limita la memoria de los canvas
function abre(blob) {
  return new Promise((ok, mal) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { ok(i); setTimeout(() => URL.revokeObjectURL(u), 4000); }; i.onerror = () => { URL.revokeObjectURL(u); mal(new Error('formato')); }; i.src = u; });
}
function copia(src, sw, sh, max) {
  const e = Math.min(1, max / Math.max(sw, sh), Math.sqrt(16e6 / (sw * sh))), c = lienzo(Math.max(1, Math.round(sw * e)), Math.max(1, Math.round(sh * e))), x = c.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c;
}
const jpeg = (c, q = .94) => new Promise((ok, mal) => c.toBlob(b => b ? ok(b) : mal(new Error('memoria')), 'image/jpeg', q));
async function original(f, max) { const b = await leeFoto(f.id); if (!b) throw new Error('Falta la foto original'); const i = await abre(b); return copia(i, i.naturalWidth, i.naturalHeight, max); }
const clave = c => E.lab === 'auto' ? Motor.medir(c) : 0;
const TAM = { S: 1080, M: 2048, L: 4096 };

// siete segmentos, para el visor y la fecha
const SEG = { 0: 63, 1: 6, 2: 91, 3: 79, 4: 102, 5: 109, 6: 125, 7: 7, 8: 127, 9: 111, '-': 64, S: 109, E: 121, ' ': 0 };
function segmentos(x, t, px, py, h, col) {
  const w = h * .54, g = h * .11, sk = .1; x.fillStyle = col; x.save(); x.translate(px, py); x.transform(1, 0, -sk, 1, h * sk, 0); let X = 0;
  const H = (a, b) => { x.beginPath(); x.moveTo(a + g * .6, b); x.lineTo(a + g, b - g / 2); x.lineTo(a + w - g, b - g / 2); x.lineTo(a + w - g * .6, b); x.lineTo(a + w - g, b + g / 2); x.lineTo(a + g, b + g / 2); x.fill(); };
  const V = (a, b) => { const l = h / 2; x.beginPath(); x.moveTo(a, b + g * .6); x.lineTo(a + g / 2, b + g); x.lineTo(a + g / 2, b + l - g); x.lineTo(a, b + l - g * .6); x.lineTo(a - g / 2, b + l - g); x.lineTo(a - g / 2, b + g); x.fill(); };
  for (const c of String(t)) {
    if (c === '.') { x.fillRect(X - g * 1.2, h - g / 2, g, g); continue; }
    if (c === "'") { x.fillRect(X, 0, g, h * .28); X += g * 2.4; continue; }
    const m = SEG[c] ?? 0;
    if (m & 1) H(X, 0); if (m & 2) V(X + w, 0); if (m & 4) V(X + w, h / 2); if (m & 8) H(X, h); if (m & 16) V(X, h / 2); if (m & 32) V(X, 0); if (m & 64) H(X, h / 2);
    X += c === ' ' ? w * .7 : w + h * .24;
  }
  x.restore(); return X;
}
function fecha(c, t, mono) {
  const x = c.getContext('2d'), d = new Date(t), p = n => String(n).padStart(2, '0'), s = `'${p(d.getFullYear() % 100)} ${p(d.getMonth() + 1)} ${p(d.getDate())}`;
  const h = Math.max(c.width, c.height) * .021, an = segmentos(x, s, -9999, 0, h, '#000');
  x.save(); x.shadowColor = mono ? 'rgba(255,255,255,.7)' : 'rgba(255,70,10,.9)'; x.shadowBlur = h * .35;
  segmentos(x, s, c.width - an - h * 1.6, c.height - h * 2.6, h, mono ? '#f6f4f0' : '#ff9a3c'); x.restore();
}
const semilla = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h) % 9973 + 1; };
const peliculaDe = (r, f) => film(f.film || r.film);
async function hazCopia(r, f, max) {
  const o = await original(f, max), p = peliculaDe(r, f);
  const g = await Motor.revelar(o, o.width, o.height, p, f.aj, clave(o), semilla(f.id));
  const c = lienzo(o.width, o.height); c.getContext('2d').drawImage(g, 0, 0); suelta(o);
  if (E.fecha === 'si') fecha(c, f.t, p.m); return c;
}
async function hazMini(r, f) { const c = await hazCopia(r, f, 480), b = await jpeg(c, .85); await ponFoto('t' + f.id, b); minis.delete(f.id); suelta(c); }
const minis = new Map();
async function mini(f) { if (!minis.has(f.id)) { const b = await leeFoto('t' + f.id); if (!b) return ''; minis.set(f.id, URL.createObjectURL(b)); } return minis.get(f.id); }
const ponMini = (img, f) => mini(f).then(u => { if (u) img.src = u; });

// ---------- ventanas
function hoja(titulo, cuerpo, botones) {
  return new Promise(ok => {
    const d = $('hoja'); d.innerHTML = `<h2>${titulo}</h2>${cuerpo}<div class="bot"></div>`;
    const fin = v => { d.onclose = null; d.close(); ok(v); };
    for (const [t, v, claro] of botones) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (claro ? ' claro' : ''); b.textContent = t; b.onclick = () => fin(v); d.lastChild.append(b); }
    d.onclose = () => ok(null); if (!d.open) d.showModal();
  });
}

// ---------- navegación
let vista = 'estante';
function ir(v) {
  if (vista === 'camara' && v !== 'camara') apaga();
  vista = v; document.body.dataset.v = v;
  for (const s of document.querySelectorAll('main>section')) s.hidden = s.id !== v;
  for (const b of document.querySelectorAll('nav button')) b.toggleAttribute('aria-current', b.dataset.ir === (v === 'rollo' ? 'cuarto' : v));
  document.querySelector('meta[name=theme-color]').content = v === 'camara' ? '#0b0a0a' : v === 'cuarto' || v === 'rollo' ? '#520709' : '#ffffff';
  if (v === 'camara') pintaCamara(); if (v === 'cuarto') pintaCuarto(); if (v === 'ajustes') pintaAjustes(); if (v === 'estante') centra(false);
}
for (const b of document.querySelectorAll('nav button')) b.onclick = () => ir(b.dataset.ir);

// ---------- estante
const REPISAS = [['fav', 'Favoritas'], ['rec', 'Recientes'], ['neg', 'Negativo color'], ['slide', 'Diapositiva'], ['bw', 'Blanco y negro'], ['cine', 'Cine']];
let fotoPortada = null, clavePortada = 0, verOriginal = false, turno = 0;
const enRepisa = () => E.repisa === 'fav' ? E.favs.map(film) : E.repisa === 'rec' ? E.rec.map(film) : FILMS.filter(f => f.g === E.repisa);
$('repisas').innerHTML = REPISAS.map(([k, t]) => `<button type="button" role="tab" data-k="${k}">${t}</button>`).join('');
for (const b of $('repisas').children) b.onclick = () => { E.repisa = b.dataset.k; const l = enRepisa(); if (l.length && !l.some(f => f.k === E.sel)) E.sel = l[0].k; pintaRiel(); pintaFicha(); guarda(); };

function pintaRiel() {
  for (const b of $('repisas').children) { const s = b.dataset.k === E.repisa; b.setAttribute('aria-selected', s); if (s) $('repisas').scrollTo({ left: b.offsetLeft - 60, behavior: 'smooth' }); }
  const l = enRepisa();
  $('riel').innerHTML = l.length ? l.map(f => `<button class="lata" type="button" data-k="${f.k}" aria-label="${nombre(f)}"><i></i><b></b><span><small>${f.b}</small><strong>${f.n}</strong><em>${f.iso}</em><u>${f.sw.map(c => `<s style="background:${c}"></s>`).join('')}</u></span><b></b></button>`).join('')
    : `<p>${E.repisa === 'fav' ? 'Marca una película con la estrella y aparecerá aquí.' : 'Aquí aparecen los últimos rollos que cargues.'}</p>`;
  for (const b of $('riel').querySelectorAll('.lata')) b.onclick = () => b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  centra(false);
}
function centra(suave = true) { const b = $('riel').querySelector(`[data-k="${E.sel}"]`); if (b) $('riel').scrollTo({ left: b.offsetLeft - ($('riel').clientWidth - b.offsetWidth) / 2, behavior: suave ? 'smooth' : 'instant' }); marca(); }
const marca = () => { for (const b of $('riel').children) b.toggleAttribute('aria-current', b.dataset.k === E.sel); };
let rielT;
$('riel').addEventListener('scroll', () => {
  if (vista !== 'estante') return;
  const m = $('riel').scrollLeft + $('riel').clientWidth / 2; let mejor = null, d = 1e9;
  for (const b of $('riel').querySelectorAll('.lata')) { const x = Math.abs(b.offsetLeft + b.offsetWidth / 2 - m); if (x < d) { d = x; mejor = b; } }
  if (mejor && mejor.dataset.k !== E.sel) { E.sel = mejor.dataset.k; marca(); pintaFicha(); clearTimeout(rielT); rielT = setTimeout(guarda, 500); }
}, { passive: true });
function mueve(n) { const l = enRepisa(), i = l.findIndex(f => f.k === E.sel) + n; if (l[i]) $('riel').querySelector(`[data-k="${l[i].k}"]`).scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
$('antes').onclick = () => mueve(-1); $('despues').onclick = () => mueve(1);
$('riel').onkeydown = e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); mueve(e.key === 'ArrowLeft' ? -1 : 1); } };

function pintaFicha() {
  const f = film(E.sel); $('fNombre').textContent = nombre(f); $('fDatos').textContent = `ISO ${f.iso} · ${f.p} · ${f.d}`;
  $('fav').setAttribute('aria-pressed', E.favs.includes(f.k)); pintaPortada();
}
async function pintaPortada() {
  if (!fotoPortada) return; const n = ++turno, f = film(E.sel), c = $('portada');
  try {
    const t = await Motor.tabla(f); if (n !== turno) return;
    if (c.width !== fotoPortada.width || c.height !== fotoPortada.height) { c.width = fotoPortada.width; c.height = fotoPortada.height; }
    const x = c.getContext('2d');
    x.drawImage(verOriginal ? fotoPortada : Motor.revelarCon(t, fotoPortada, c.width, c.height, f, {}, E.lab === 'auto' ? clavePortada : 0), 0, 0);
  } catch { nota('No se pudo cargar la película. Revisa la conexión.'); }
}
const mantener = (b, f) => { b.onpointerdown = e => { b.setPointerCapture(e.pointerId); f(true); }; b.onpointerup = b.onpointercancel = () => f(false); b.oncontextmenu = e => e.preventDefault(); b.onkeydown = e => { if (e.key === ' ' && !e.repeat) f(true); }; b.onkeyup = e => { if (e.key === ' ') f(false); }; };
mantener($('comparar'), v => { verOriginal = v; pintaPortada(); });
$('fav').onclick = () => { E.favs = E.favs.includes(E.sel) ? E.favs.filter(k => k !== E.sel) : [E.sel, ...E.favs]; guarda(); pintaFicha(); if (E.repisa === 'fav') pintaRiel(); };
$('probar').onchange = async e => { const a = e.target.files[0]; e.target.value = ''; if (!a) return; try { const i = await abre(a); suelta(fotoPortada); fotoPortada = copia(i, i.naturalWidth, i.naturalHeight, 1620); clavePortada = Motor.medir(fotoPortada); pintaPortada(); } catch { nota('No se pudo abrir esa imagen. Prueba con JPEG o HEIC.'); } };

$('cargar').onclick = async () => {
  const f = film(E.sel), a = actual();
  if (a && a.f.length) { const v = await hoja('Ya hay un rollo en la cámara', `<p>${nombre(film(a.film))}, ${a.f.length} de ${a.n} fotos. Termínalo para cargar otro; lo encontrarás en el cuarto oscuro.</p>`, [['Terminar y cargar', 1], ['Cancelar', 0, 1]]); if (!v) return; a.e = 'listo'; }
  else if (a) E.rollos = E.rollos.filter(r => r !== a);
  E.rollos.unshift({ id: id(), film: f.k, n: E.exp, f: [], e: 'abierto', t: Date.now() });
  E.rec = [f.k, ...E.rec.filter(k => k !== f.k)].slice(0, 12); guarda(); ir('camara');
};

// importa archivos y devuelve los fotogramas
async function importa(archivos, max = 999) {
  const l = [...archivos].slice(0, max), r = []; let mal = 0;
  for (const [i, a] of l.entries()) {
    if (l.length > 1) nota(`Cargando ${i + 1} de ${l.length}`);
    try { const im = await abre(a), c = copia(im, im.naturalWidth, im.naturalHeight, 4096), f = { id: id(), t: a.lastModified || Date.now() }; await ponFoto(f.id, await jpeg(c, .95)); suelta(c); r.push(f); }
    catch { mal++; }
  }
  if (mal) nota(mal === 1 ? 'No se pudo abrir una imagen.' : `No se pudieron abrir ${mal} imágenes.`);
  return r;
}
$('directo').onchange = async e => {
  const a = [...e.target.files]; e.target.value = ''; if (!a.length) return; const f = await importa(a, 72); if (!f.length) return;
  const r = { id: id(), film: E.sel, n: f.length, f, e: 'listo', t: Date.now() }; E.rollos.unshift(r); guarda(); revela(r);
};

// ---------- cámara
let flujo = null, lado = 'environment', bucle = 0, claveViva = 0, cuadro = 0, zoom = 1, ocupado = false;
const video = $('video');
function pintaCamara() {
  const r = actual(), listo = r && r.e === 'abierto', av = $('aviso'); av.replaceChildren();
  const pon = (t, p, ...bs) => { const h = document.createElement('h1'), q = document.createElement('p'); h.textContent = t; q.textContent = p; av.append(h, q); for (const [n, f, c] of bs) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (c ? ' claro' : ''); b.textContent = n; b.onclick = f; av.append(b); } };
  if (!r) pon('No hay rollo en la cámara', 'Elige una película en el estante para empezar a disparar.', ['Ir al estante', () => ir('estante')]);
  else if (r.e === 'lleno') pon('Rollo completo', 'Rebobínalo para poder revelarlo.', ['Rebobinar', () => { r.e = 'listo'; guarda(); ir('cuarto'); }]);
  else if (!flujo) pon(nombre(film(r.film)), r.f.length ? `Quedan ${r.n - r.f.length} fotos.` : `Rollo de ${r.n} fotos, listo para disparar.`, ['Encender la cámara', enciende]);
  $('disparo').disabled = $('girar').disabled = !(listo && flujo); $('fin').disabled = !(r && r.f.length && listo);
  for (const i of ['nativa', 'fototeca']) { $(i).disabled = !listo; document.querySelector(`label[for=${i}]`).style.opacity = listo ? 1 : .4; }
  $('vivo').style.visibility = flujo && listo ? 'visible' : 'hidden'; $('barra').style.visibility = r ? 'visible' : 'hidden'; pintaBarra();
}
async function enciende() {
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw { name: 'NotFoundError' };
    flujo = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: lado, width: { ideal: 3840 }, height: { ideal: 2160 } } });
    if (vista !== 'camara') return apaga();
    video.srcObject = flujo; await video.play(); await Motor.tabla(film(actual().film));
    zoom = 1; lentes(); pintaCamara(); cuadro = 0; cancelAnimationFrame(bucle); vivo();
  } catch (e) {
    apaga(); pintaCamara();
    await hoja('El visor en vivo no está disponible', `<p>${window.claude?.use ? 'Dentro de Claude, el visor en vivo depende del permiso de cámara y puede no funcionar en la app del teléfono.' : e?.name === 'NotAllowedError' ? 'El navegador no dio permiso para usar la cámara. Puedes activarlo en los ajustes de Safari para este sitio.' : 'Este navegador no ofrece acceso directo a la cámara.'}</p><p>Mientras tanto, usa “Cámara del iPhone”: abre la cámara normal y la foto entra al rollo.</p>`, [['Entendido', 1]]);
  }
}
function apaga() { cancelAnimationFrame(bucle); flujo?.getTracks().forEach(t => t.stop()); flujo = null; video.srcObject = null; $('lentes').replaceChildren(); }
function lentes() {
  const t = flujo.getVideoTracks()[0], c = t.getCapabilities?.() || {}; $('lentes').replaceChildren(); if (!c.zoom || c.zoom.max <= c.zoom.min) return;
  for (const z of [.5, 1, 2, 3, 5]) if (z >= c.zoom.min && z <= c.zoom.max) { const b = document.createElement('button'); b.type = 'button'; b.textContent = String(z).replace('.', ',') + '×'; b.setAttribute('aria-pressed', z === zoom); b.onclick = () => t.applyConstraints({ advanced: [{ zoom: z }] }).then(() => { zoom = z; lentes(); }).catch(() => { }); $('lentes').append(b); }
}
async function vivo() {
  const r = actual(); if (!flujo || !r || vista !== 'camara') return;
  if (video.videoWidth && !ocupado) {
    const w0 = video.videoWidth, h0 = video.videoHeight, e = Math.min(1, 960 / Math.max(w0, h0)), w = Math.round(w0 * e), h = Math.round(h0 * e), c = $('vivo'), f = film(r.film);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    if (cuadro % 12 === 0) { const k = Motor.medir(video); claveViva = cuadro ? claveViva * .7 + k * .3 : k; pintaBarra(); }
    const t = await Motor.tabla(f), x = c.getContext('2d');
    x.drawImage(Motor.revelarCon(t, video, w, h, f, { ev: +$('evCam').value }, E.lab === 'auto' ? claveViva : 0, cuadro % 97 + 1), 0, 0);
    if (E.visor === 'telemetro') marcoTelemetro(x, w, h);
    cuadro++;
  }
  bucle = requestAnimationFrame(vivo);
}
function marcoTelemetro(x, w, h) {
  const m = Math.min(w, h) * .07, l = Math.min(w, h) * .13; x.strokeStyle = 'rgba(255,250,235,.9)'; x.lineWidth = 4; x.beginPath();
  for (const [a, b, s, t] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) { x.moveTo(a + s * l, b); x.lineTo(a, b); x.lineTo(a, b + t * l); }
  x.stroke(); x.fillStyle = 'rgba(255,225,150,.28)'; x.fillRect(w / 2 - l * .55, h / 2 - l * .36, l * 1.1, l * .72);
}
function pintaBarra() {
  const c = $('barra'), x = c.getContext('2d'), r = actual(); x.clearRect(0, 0, 1200, 150); if (!r) return;
  const f = film(r.film), rojo = '#ff3b28', q = r.n - r.f.length;
  if (E.visor === 'clasico') {
    segmentos(x, f.iso, 40, 38, 60, rojo); segmentos(x, r.f.length ? String(r.f.length).padStart(2, '0') : 'S', 1060, 38, 60, rojo);
    x.fillStyle = x.strokeStyle = '#a9a29b'; x.font = '500 26px Archivo,sans-serif'; x.fillText('ISO', 42, 138); x.textAlign = 'right'; x.fillText('Foto', 1160, 138); x.textAlign = 'center';
    x.lineWidth = 3; x.beginPath(); for (let i = -6; i <= 6; i++) { const X = 600 + i * 42, L = i % 3 ? 14 : 28; x.moveTo(X, 84 - L); x.lineTo(X, 84); } x.stroke();
    x.fillText('−2', 348, 138); x.fillText('0', 600, 138); x.fillText('+2', 852, 138); x.textAlign = 'left';
    if (flujo) { const v = Math.max(-2.2, Math.min(2.2, -claveViva + +$('evCam').value)); x.strokeStyle = rojo; x.lineWidth = 7; x.beginPath(); x.moveTo(600 + v * 126, 36); x.lineTo(600 + v * 126, 98); x.stroke(); }
  } else { x.fillStyle = '#f4f1ed'; x.font = '600 34px Archivo,sans-serif'; x.fillText(nombre(f), 40, 88); x.textAlign = 'right'; x.fillText(q === 1 ? 'Queda 1' : `Quedan ${q}`, 1160, 88); x.textAlign = 'left'; }
}
$('evCam').oninput = () => { const v = +$('evCam').value; $('evCamO').textContent = Math.abs(v) < .05 ? '0' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1).replace('.', ','); pintaBarra(); };
$('girar').onclick = () => { lado = lado === 'environment' ? 'user' : 'environment'; apaga(); enciende(); };
async function agrega(fs) {
  const r = actual(); if (!r || !fs.length) return; r.f.push(...fs);
  if (r.f.length >= r.n) { r.e = E.modo === 'real' ? 'lleno' : 'listo'; apaga(); }
  guarda(); pintaCamara();
  if (r.e === 'listo') { ir('cuarto'); nota('Rollo terminado. Ya puedes revelarlo.'); }
}
$('disparo').onclick = async () => {
  if (ocupado || !flujo) return; ocupado = true; const fl = $('flash'); fl.classList.remove('si'); void fl.offsetWidth; fl.classList.add('si');
  try { const c = copia(video, video.videoWidth, video.videoHeight, 4096), f = { id: id(), t: Date.now(), aj: { ev: +$('evCam').value } }; await ponFoto(f.id, await jpeg(c, .95)); suelta(c); await agrega([f]); }
  catch { nota('No se pudo guardar la foto.'); } finally { ocupado = false; }
};
for (const i of ['nativa', 'fototeca']) $(i).onchange = async e => {
  const a = [...e.target.files], r = actual(); e.target.value = ''; if (!a.length || !r) return; const q = r.n - r.f.length; if (a.length > q) nota(`Solo quedan ${q} fotos en el rollo.`);
  const fs = await importa(a, q); const ev = +$('evCam').value; if (i === 'nativa' && ev) fs.forEach(f => f.aj = { ev }); await agrega(fs); if (vista === 'camara' && fs.length) nota(fs.length === 1 ? 'Foto agregada al rollo.' : `${fs.length} fotos agregadas al rollo.`);
};
$('fin').onclick = async () => { const r = actual(); if (await hoja('¿Terminar el rollo?', `<p>Lleva ${r.f.length} de ${r.n} fotos. Después no podrás agregar más.</p>`, [['Terminar', 1], ['Seguir disparando', 0, 1]])) { r.e = E.modo === 'real' ? 'lleno' : 'listo'; apaga(); guarda(); r.e === 'listo' ? ir('cuarto') : pintaCamara(); } };
document.addEventListener('visibilitychange', () => { if (document.hidden && flujo) { apaga(); pintaCamara(); } });

// ---------- cuarto oscuro
const dia = t => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'long' });
function pintaCuarto() {
  const c = $('rollos'); c.replaceChildren(); const l = E.rollos.filter(r => r.f.length);
  if (!l.length) { c.innerHTML = '<div class="vacio"><p>Todavía no hay rollos. Dispara uno, o elige una película y revela fotos que ya tengas en el iPhone.</p><button class="btn" type="button">Ir al estante</button></div>'; c.querySelector('button').onclick = () => ir('estante'); return; }
  for (const r of l) {
    const d = document.createElement('div'), hecho = r.e === 'hecho'; d.className = 'r';
    const est = { abierto: `En la cámara, ${r.f.length} de ${r.n} fotos`, lleno: 'Falta rebobinar', listo: `${r.f.length} ${r.f.length === 1 ? 'foto' : 'fotos'} por revelar`, hecho: `${r.f.length} ${r.f.length === 1 ? 'copia' : 'copias'}` }[r.e];
    d.innerHTML = `<div class="fila"><button class="ver" type="button"><h2>${nombre(film(r.film))}</h2><p>${est}, ${dia(r.t)}</p></button></div><div class="neg" aria-hidden="true"></div>`;
    for (const f of r.f.slice(0, 12)) { const i = document.createElement(hecho ? 'img' : 'span'); if (hecho) { i.alt = ''; ponMini(i, f); } d.lastChild.append(i); }
    const abrir = () => hecho ? abreRollo(r) : r.e === 'listo' ? revela(r) : ir('camara'); d.querySelector('.ver').onclick = d.lastChild.onclick = abrir;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (r.e === 'listo' ? '' : ' claro'); b.textContent = hecho ? 'Ver' : r.e === 'listo' ? 'Revelar' : 'Cámara'; b.onclick = abrir; d.firstChild.append(b);
    c.append(d);
  }
}
let revelando = false;
async function revela(r) {
  if (revelando) return; revelando = true; ir('rollo'); const c = $('rollo'), f0 = film(r.film);
  c.innerHTML = `<h1>Revelando ${nombre(f0)}</h1><progress max="${r.f.length}" value="0"></progress><div class="hc"></div>`; const h = c.querySelector('.hc'), p = c.querySelector('progress');
  const celdas = r.f.map((f, i) => { const b = document.createElement('button'); b.disabled = true; b.style.opacity = 1; b.innerHTML = `<div></div>${i + 1}`; h.append(b); return b; });
  let mal = 0;
  for (const [i, f] of r.f.entries()) { try { await hazMini(r, f); const im = new Image(); im.alt = ''; im.className = 'rev'; im.src = await mini(f); celdas[i].firstChild.replaceWith(im); } catch { mal++; } p.value = i + 1; await espera(60); }
  revelando = false;
  if (mal === r.f.length) { nota('No se pudo revelar el rollo. Revisa la conexión y prueba de nuevo.'); return ir('cuarto'); }
  r.e = 'hecho'; guarda(); if (mal) nota(`No se pudieron revelar ${mal} fotos.`); await espera(900); if (vista === 'rollo') abreRollo(r);
}
let abierto = null;
function abreRollo(r) {
  abierto = r; ir('rollo'); const c = $('rollo');
  c.innerHTML = `<button class="volver" type="button">‹ Cuarto oscuro</button><h1>${nombre(film(r.film))}</h1><p>${r.f.length} ${r.f.length === 1 ? 'copia' : 'copias'}, ${dia(r.t)}. Toca una para verla, ajustarla o cambiarle la película.</p><div class="hc"></div><div class="bot"></div>`;
  c.querySelector('.volver').onclick = () => ir('cuarto'); const h = c.querySelector('.hc'), bs = c.querySelector('.bot');
  r.f.forEach((f, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', 'Abrir copia ' + (i + 1)); const im = new Image(); im.alt = ''; ponMini(im, f); b.append(im, f.film ? `${i + 1} ${film(f.film).n}` : `${i + 1}`); b.onclick = () => abreCopia(r, i); h.append(b); });
  for (const [t, fn, cl] of [['Guardar todas', () => exporta(r, r.f)], ['Guardar hoja de contacto', () => exportaHoja(r), 1], ['Revelar con otra película', () => otra(r), 1], ['Eliminar rollo', () => borraRollo(r), 1]]) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (cl ? ' claro' : ''); b.textContent = t; b.onclick = fn; bs.append(b); }
}
async function otra(r) {
  const p = hoja('Revelar con otra película', `<p>Los originales no cambian, así que puedes volver a la película anterior.</p><select id="otraP" style="width:100%;height:48px;font:inherit;border-radius:10px;border:1.5px solid #16120f;background:#fff;color:#16120f;padding:0 10px">${REPISAS.slice(2).map(([g, t]) => `<optgroup label="${t}">${FILMS.filter(f => f.g === g).map(f => `<option value="${f.k}"${f.k === r.film ? ' selected' : ''}>${nombre(f)}</option>`).join('')}</optgroup>`).join('')}</select>`, [['Revelar', 1], ['Cancelar', 0, 1]]);
  const s = $('otraP'); if (await p) { r.film = s.value; r.f.forEach(f => delete f.film); guarda(); revela(r); }
}
async function borraRollo(r) {
  if (!await hoja('¿Eliminar este rollo?', `<p>Se borran sus ${r.f.length} fotos de Carrete. Las que ya guardaste en Fotos no cambian. No se puede deshacer.</p>`, [['Eliminar', 1], ['Cancelar', 0, 1]])) return;
  E.rollos = E.rollos.filter(x => x !== r); guarda(); for (const f of r.f) { Caja.borra(f.id); Caja.borra('t' + f.id); } ir('cuarto');
}

// ---------- guardar y compartir
let descargas = null; if (window.claude?.use) window.claude.use('downloads').then(d => descargas = d).catch(() => { });
async function entrega(archivos) {
  if (window.claude?.use) {
    if (!descargas) throw new Error('sin');
    for (const a of archivos) await descargas.save({ filename: a.name, data: a }); return;
  }
  if (navigator.canShare?.({ files: archivos })) return navigator.share({ files: archivos });
  for (const a of archivos) { const l = document.createElement('a'); l.href = URL.createObjectURL(a); l.download = a.name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 60000); await espera(300); }
}
// Primero se preparan los archivos y después se pide un toque: iOS solo comparte justo después de tocar
async function ofrece(archivos) {
  const u = URL.createObjectURL(archivos[0]), varios = archivos.length > 1, tocaUna = window.claude?.use && varios;
  let i = 0;
  while (true) {
    const v = await hoja(varios ? `${archivos.length} copias listas` : 'Copia lista', `<img src="${u}" alt="Copia revelada"><p>${window.claude?.use ? 'También puedes mantener el dedo sobre la imagen y elegir “Guardar en Fotos”.' : 'En el menú que se abre, elige “Guardar imagen” para dejarla en Fotos.'}</p>`, [[tocaUna ? `Guardar ${i + 1} de ${archivos.length}` : 'Guardar o compartir', 1], ['Cerrar', 0, 1]]);
    if (!v) break;
    try { await entrega(tocaUna ? [archivos[i]] : archivos); if (tocaUna && ++i < archivos.length) continue; break; }
    catch (e) { if (e?.name === 'AbortError' || e?.code === 'declined') continue; nota(varios ? 'Aquí no se pueden guardar juntas. Abre cada copia y guárdala por separado.' : 'No se pudo guardar. Mantén el dedo sobre la imagen para guardarla.'); }
  }
  URL.revokeObjectURL(u);
}
async function exporta(r, fs) {
  const d = $('hoja'), arch = []; let cancel = false; d.innerHTML = `<h2>Preparando ${fs.length === 1 ? 'la copia' : fs.length + ' copias'}</h2><progress max="${fs.length}" value="0"></progress>`; d.onclose = () => cancel = true; if (!d.open) d.showModal(); await espera(50);
  try {
    for (const [i, f] of fs.entries()) { if (cancel) return; const c = await hazCopia(r, f, Math.min(TAM[E.tam], Motor.maxLado)), n = r.f.indexOf(f) + 1, b = await jpeg(c, .94); suelta(c); arch.push(new File([b], `${peliculaDe(r, f).k}-${String(n).padStart(2, '0')}.jpg`, { type: 'image/jpeg' })); const p = d.querySelector('progress'); if (p) p.value = i + 1; await espera(20); }
  } catch { d.onclose = null; d.close(); return nota('No alcanzó la memoria. Elige un tamaño menor en Ajustes.'); }
  if (!cancel) await ofrece(arch);
}
async function exportaHoja(r) {
  const col = 6, w = 300, h = 200, g = 16, fi = Math.ceil(r.f.length / col), c = lienzo(col * (w + g) + g, fi * (h + 52) + 100), x = c.getContext('2d');
  await document.fonts?.ready; x.fillStyle = '#0d0c0b'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#f0b06a'; x.font = '600 32px Archivo,sans-serif'; x.fillText(`${nombre(film(r.film))}   ${dia(r.t)}`, g, 58);
  x.font = '500 20px Archivo,sans-serif';
  for (const [i, f] of r.f.entries()) { const b = await leeFoto('t' + f.id); if (!b) continue; const im = await abre(b), X = g + i % col * (w + g), Y = 90 + Math.floor(i / col) * (h + 52), e = Math.min(w / im.naturalWidth, h / im.naturalHeight), a = im.naturalWidth * e, z = im.naturalHeight * e; x.drawImage(im, X + (w - a) / 2, Y + (h - z) / 2, a, z); x.fillText(`${i + 1}`, X, Y + h + 26); }
  const b = await jpeg(c, .92); suelta(c); ofrece([new File([b], `hoja-${film(r.film).k}.jpg`, { type: 'image/jpeg' })]);
}

// ---------- copia
let C = null, cVer = 0;
const DESL = [['ev', 'Exposición', -2, 2, .1, 0], ['cal', 'Calidez', -1, 1, .05, 0], ['tin', 'Tinte', -1, 1, .05, 0], ['grano', 'Grano', 0, 2, .05, 1], ['halo', 'Halo extra', 0, 1, .05, 0], ['mezcla', 'Intensidad', 0, 1, .05, 1]];
$('cAjustes').innerHTML = DESL.map(([k, t, a, b, s]) => `<div><label for="a_${k}">${t}</label><input id="a_${k}" type="range" min="${a}" max="${b}" step="${s}"><output id="o_${k}"></output></div>`).join('');
for (const [k] of DESL) { $('a_' + k).oninput = e => { if (!C) return; C.f.aj = { ...Motor.NEUTRO, ...C.f.aj, [k]: +e.target.value }; C.sucia = true; valores(); pideCopia(); }; $('a_' + k).ondblclick = e => { e.target.value = DESL.find(d => d[0] === k)[5]; e.target.oninput(e); }; }
function valores() { const a = { ...Motor.NEUTRO, ...C.f.aj }; for (const [k, , min] of DESL) { $('a_' + k).value = a[k]; const v = a[k]; $('o_' + k).textContent = k === 'ev' ? (Math.abs(v) < .05 ? '0' : (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1).replace('.', ',')) : (min < 0 && v > 0 ? '+' : v < 0 ? '−' : '') + Math.round(Math.abs(v) * 100); } }
async function abreCopia(r, i) {
  await cierraCambios(); const f = r.f[i], n = ++cVer; $('copia').hidden = false; $('cMarco').classList.remove('z'); $('cZoom').textContent = 'Acercar';
  C = { r, i, f, o: null, mini: null, k: 0, orig: false, sucia: false }; valores(); titulo(); $('cAnt').disabled = i === 0; $('cSig').disabled = i === r.f.length - 1;
  try { const o = await original(f, 1600); if (n !== cVer) return suelta(o); C.o = o; C.k = Motor.medir(o); C.mini = copia(o, o.width, o.height, 252); pideCopia(); tira(); } catch { nota('No se encontró la foto original.'); }
}
const titulo = () => $('cTitulo').textContent = nombre(peliculaDe(C.r, C.f));
let pend = false;
function pideCopia() { if (pend) return; pend = true; requestAnimationFrame(async () => { pend = false; const c = C; if (!c?.o) return; const f = peliculaDe(c.r, c.f), l = $('cLienzo');
  try { const t = await Motor.tabla(f); if (c !== C || !c.o) return; if (l.width !== c.o.width || l.height !== c.o.height) { l.width = c.o.width; l.height = c.o.height; }
    l.getContext('2d').drawImage(c.orig ? c.o : Motor.revelarCon(t, c.o, c.o.width, c.o.height, f, c.f.aj, E.lab === 'auto' ? c.k : 0, semilla(c.f.id)), 0, 0); if (E.fecha === 'si' && !c.orig) fecha(l, c.f.t, f.m); } catch { nota('No se pudo cargar la película.'); } }); }
async function tira() {
  const c = C, t = $('cTira'), sel = peliculaDe(c.r, c.f).k; t.replaceChildren(); const l = [...new Set([sel, ...E.favs, ...FILMS.map(f => f.k)])].map(film), obras = [];
  for (const f of l) { const b = document.createElement('button'), m = lienzo(168, 112); b.type = 'button'; b.dataset.k = f.k; b.append(m, nombre(f)); b.toggleAttribute('aria-current', f.k === sel);
    b.onclick = () => { if (C !== c) return; if (f.k === c.r.film) delete c.f.film; else c.f.film = f.k; c.sucia = true; for (const z of t.children) z.toggleAttribute('aria-current', z === b); titulo(); pideCopia(); }; t.append(b); obras.push([f, m]); }
  t.scrollLeft = 0; const s = c.mini, a = Math.max(168 / s.width, 112 / s.height);
  for (const [f, m] of obras) { try { const g = Motor.revelarCon(await Motor.tabla(f), s, s.width, s.height, f, {}, E.lab === 'auto' ? c.k : 0, 1, true); m.getContext('2d').drawImage(g, (168 - s.width * a) / 2, (112 - s.height * a) / 2, s.width * a, s.height * a); } catch { } if (C !== c) return; await espera(0); }
}
async function cierraCambios() { const c = C; if (!c) return; C = null; suelta(c.o); if (c.sucia) { guarda(); try { await hazMini(c.r, c.f); } catch { } } }
$('cCerrar').onclick = async () => { const r = C?.r; cVer++; $('copia').hidden = true; await cierraCambios(); if (r) abreRollo(r); };
const pasa = n => { if (C && C.r.f[C.i + n]) abreCopia(C.r, C.i + n); };
$('cAnt').onclick = () => pasa(-1); $('cSig').onclick = () => pasa(1);
mantener($('cOrig'), v => { if (C) { C.orig = v; pideCopia(); } });
$('cZoom').onclick = () => { const m = $('cMarco'), z = m.classList.toggle('z'); $('cZoom').textContent = z ? 'Alejar' : 'Acercar'; if (z) { m.scrollLeft = (m.scrollWidth - m.clientWidth) / 2; m.scrollTop = (m.scrollHeight - m.clientHeight) / 2; } };
$('cGuardar').onclick = () => { if (C) { guarda(); exporta(C.r, [C.f]); } };
document.addEventListener('keydown', e => { if ($('copia').hidden || $('hoja').open || e.target.type === 'range') return; if (e.key === 'Escape') $('cCerrar').click(); if (e.key === 'ArrowLeft') pasa(-1); if (e.key === 'ArrowRight') pasa(1); });

// ---------- ajustes
const SEGS = [['sModo', 'modo', [['basico', 'Básico'], ['real', 'Realista']]], ['sExp', 'exp', [[12, '12'], [24, '24'], [36, '36']]], ['sVisor', 'visor', [['clasico', 'Clásico'], ['telemetro', 'Telémetro'], ['limpio', 'Limpio']]], ['sTam', 'tam', [['S', '1080 px'], ['M', '2048 px'], ['L', 'Máximo']]], ['sFecha', 'fecha', [['no', 'No'], ['si', 'Sí']]], ['sLab', 'lab', [['auto', 'Automática'], ['no', 'Desactivada']]]];
async function pintaAjustes() {
  for (const [i, k, ops] of SEGS) { $(i).innerHTML = ops.map(([v, t]) => `<button type="button" aria-pressed="${E[k] === v}">${t}</button>`).join(''); [...$(i).children].forEach((b, n) => b.onclick = () => { E[k] = ops[n][0]; guarda(); pintaAjustes(); if (k === 'lab') pintaPortada(); }); }
  const p = await Caja.listo(), e = p && await navigator.storage?.estimate?.().catch(() => null);
  $('espacio').textContent = p ? `Tus fotos se guardan solo en este dispositivo${e?.usage ? ` y ocupan ${Math.round(e.usage / 1e6)} MB` : ''}. Guarda en Fotos las copias que quieras conservar.` : 'Aquí no se pueden conservar los rollos: se pierden al cerrar. Guarda tus copias antes de salir.';
}

// ---------- inicio
(async () => {
  if (!Motor.ok) { document.querySelector('main').innerHTML = '<section style="padding:32px 20px"><h1>Este navegador no sirve para revelar</h1><p>Carrete necesita WebGL 2. Usa Safari en iOS 15 o posterior.</p></section>'; return; }
  try { const g = await Caja.lee('estado'); if (g) E = { ...E, ...g }; } catch { }
  navigator.storage?.persist?.().catch(() => { });
  pintaRiel(); pintaFicha(); ir('estante');
  try { const r = await fetch('muestra.jpg'), i = await abre(await r.blob()); if (!fotoPortada) { fotoPortada = copia(i, i.naturalWidth, i.naturalHeight, 1620); clavePortada = Motor.medir(fotoPortada); pintaPortada(); } } catch { nota('No se pudo cargar la foto de muestra.'); }
  if (!window.claude?.use && 'serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
Motor.canvas?.addEventListener('webglcontextlost', () => location.reload());
new ResizeObserver(() => { if (vista === 'estante') centra(false); }).observe($('riel'));
}
