'use strict';
/* GT Flota 1.0.0 · núcleo, login y app del chofer */

const VERSION = (window.GT_CONFIG && GT_CONFIG.version) || '1.0.0';
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n, d = 0) => Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
const money = n => '$ ' + nf(n, 2);
const pad = n => String(n).padStart(2, '0');
const fFecha = d => { const x = new Date(d); return pad(x.getDate()) + '/' + pad(x.getMonth() + 1); };
const fFechaL = d => { const x = new Date(d); return pad(x.getDate()) + '/' + pad(x.getMonth() + 1) + '/' + x.getFullYear(); };
const fHora = d => { if (!d) return ''; const x = new Date(d); return pad(x.getHours()) + ':' + pad(x.getMinutes()); };
const diaKey = d => { const x = new Date(d); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
const PLATE = (p, big) => `<span class="plate${big ? ' big' : ''}">${esc(p)}</span>`;
const ODO = n => `<span class="odo">${nf(n)}</span>`;
const CORTO = { celulosa: 'Viaje corto celulosa', piray: 'Viaje corto Piray', gestion: 'Gestión planta celulosa' };
const CHECK_ITEMS = [['exterior', 'Verificación exterior'], ['limpia', 'Limpiaparabrisas y escobillas (delantera y trasera)'], ['espejos', 'Espejos retrovisores'], ['neumaticos', 'Estado de neumáticos'], ['luces', 'Funcionamiento de luces'], ['rastreo', 'Sistema de rastreo satelital (GPS/GPRS)'], ['extintor', 'Extintor ABC (operativo, fecha vigente)'], ['triangulo', 'Triángulo de seguridad (balizas portátiles)'], ['cinturones', 'Cinturones de seguridad'], ['apoyacabezas', 'Apoyacabezas en plazas habilitadas'], ['chaleco', 'Chaleco reflectante / EPP'], ['botiquin', 'Botiquín de primeros auxilios (elementos y vencimiento)'], ['kit', 'Kit de ruedas (auxilio, criquet, llave)']];
const NOV_TIPOS = [['pinchadura', 'Pinchadura de neumático'], ['rayon', 'Rayón o golpe en la carrocería'], ['choque', 'Choque o accidente'], ['falla', 'Falla mecánica'], ['pasajero', 'Problema con un pasajero'], ['control', 'Control policial o multa'], ['salud', 'Problema de salud'], ['otro', 'Otra novedad']];
const novTipo = k => (NOV_TIPOS.find(t => t[0] === k) || [k, 'Novedad'])[1];
const telEmergencia = () => String((A.cat && A.cat.config && A.cat.config.telefono_emergencia) || '').replace(/[^\d+]/g, '');
const USO_MOTIVOS = [['taller', 'Llevar al taller o al service'], ['lavado', 'Lavado'], ['combustible', 'Cargar combustible'], ['traslado', 'Traslado a la base o a casa'], ['tramite', 'Trámite o gestión'], ['auxilio', 'Auxilio a otra unidad'], ['otro', 'Otro motivo']];
const usoMotivo = k => (USO_MOTIVOS.find(t => t[0] === k) || [k, 'Uso fuera de turno'])[1];
// Último odómetro conocido: cierre de turno o fin de un uso fuera de turno
// Kilometrajes viejos de 7 números (error de tipeo) no cuentan como "último registrado"
function ultimoReg(E) { const ok = x => x && Number(x.odo_fin) <= 999999 ? x : null, c = ok(E.cierre), u = ok(E.ultimoUso); if (u && (!c || u.odo_fin >= c.odo_fin)) return { odo: u.odo_fin, hora: u.fin, txt: 'fin del uso fuera de turno' }; return c ? { odo: c.odo_fin, hora: c.fin, txt: 'último cierre de turno' } : null; }
// ---- Charlas de seguridad ----
const CH_TIPOS = { charla: 'Charla de seguridad', capacitacion: 'Capacitación', simulacro: 'Simulacro', evento: 'Evento' };
// abierta: se puede registrar (desde 1 h antes hasta 6 h después de terminar) · proxima · cerrada · asistio
function estadoCharla(c) {
  const a = ((A.mc && A.mc.asistencias) || []).find(x => x.charla_id === c.id); if (a) return { e: 'asistio', a };
  const ini = new Date(c.fecha).getTime(), ah = Date.now();
  if (ah < ini - 36e5) return { e: 'proxima' };
  if (ah > ini + c.duracion_min * 6e4 + 6 * 36e5) return { e: 'cerrada' };
  return { e: 'abierta' };
}
const cuandoCharla = c => `${diaKey(c.fecha) === diaKey(new Date()) ? 'Hoy' : fFechaL(c.fecha)} · ${fHora(c.fecha)} hs · ${c.duracion_min} min`;
function tarjetaCharla(c, conBoton) {
  const st = estadoCharla(c);
  const tag = st.e === 'asistio' ? `<span class="tag ok">Asististe · ${fHora(st.a.hora)}</span>` : st.e === 'abierta' ? '<span class="tag w">Registrá tu asistencia</span>' : st.e === 'proxima' ? '<span class="tag b">Próxima</span>' : '<span class="tag">Sin registro</span>';
  return `<div class="vcard charla ${st.e}"><div class="small muted">${esc(CH_TIPOS[c.tipo] || 'Charla')} N° ${c.numero} ${tag}</div><strong style="font-size:18px">${esc(c.tema)}</strong>
    <div class="small">${cuandoCharla(c)}${c.lugar ? ' · ' + esc(c.lugar) : ''}</div>${c.disertante ? `<div class="small muted">A cargo de ${esc(c.disertante)}</div>` : ''}${c.descripcion ? `<div class="small" style="margin-top:4px">${esc(c.descripcion)}</div>` : ''}
    ${conBoton && st.e === 'abierta' ? `<button class="big-btn" data-ch="asis" data-cid="${c.id}" style="margin-top:10px">Registrar mi asistencia</button>` : ''}</div>`;
}
const TURNOS_LAB = ['05 a 13 hs', '13 a 21 hs', '14 a 22 hs', '07:30 a 16:30 hs', '05 a 09 hs y 17 a 21 hs (turno cortado)', 'Otro (aclarar en observaciones)'];
const recNombre = r => !r ? '' : r.tipo === 'km' ? `${r.origen} → ${r.destino}` : (CORTO[r.tipo] || r.origen + ' ' + r.destino);
const hace = d => { const s = (Date.now() - new Date(d)) / 1000; if (s < 60) return 'hace ' + Math.max(1, Math.round(s)) + ' s'; if (s < 3600) return 'hace ' + Math.round(s / 60) + ' min'; if (s < 86400) return 'hace ' + Math.round(s / 3600) + ' h'; return fFecha(d) + ' ' + fHora(d); };

const A = { db: null, perfil: null, cat: null, tmp: {}, pant: 'home', busy: false };
const V = id => A.cat.vehiculos.find(v => v.id === id) || { patente: '¿?', modelo: '', chofer_nombre: '', tipo: 'auto', combustible: 'nafta', consumo_ref: 13 };
const R = id => A.cat.recorridos.find(r => r.id === id);
const SV = id => A.cat.servicios.find(s => s.id === id);

function toast(t, ms = 3600) { const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, ms); }
function cargando(on, txt) { $('#loading').hidden = !on; if (txt) $('#loadingTxt').textContent = txt; }
function modal(html) { $('#mbody').innerHTML = html; $('#modal').hidden = false; }
function cerrarModal() { $('#modal').hidden = true; $('#mbody').innerHTML = ''; }
async function ocupado(fn, txt) {
  if (A.busy) return; A.busy = true; cargando(true, txt || 'Guardando…');
  try { return await fn(); } catch (e) { toast(traducirError(e), 5000); console.error(e); } finally { A.busy = false; cargando(false); }
}

/* Tablas apiladas en el celular: cada celda muestra el título de su columna. */
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; const t = c.closest('table'); c.dataset.l = (t.tHead && t.tHead.rows[0].cells[i] ? t.tHead.rows[0].cells[i].textContent : ''); } }).observe(document.documentElement, { childList: true, subtree: true });

/* ---------- configuración del servidor ---------- */
function leerConfig() {
  const c = window.GT_CONFIG || {};
  let l = {}; try { l = JSON.parse(localStorage.getItem('gtflota-config') || '{}'); } catch (e) { }
  return { url: c.supabaseUrl || l.url || '', key: c.supabaseAnonKey || l.key || '' };
}
const esDemo = () => location.hash === '#demo' || localStorage.getItem('gtflota-modo') === 'demo';

async function boot() {
  const cfg = leerConfig();
  try {
    if (esDemo()) A.db = new DemoDB();
    else if (cfg.url && cfg.key) A.db = new SupaDB(cfg.url, cfg.key);
    else return pantallaConfig();
    const s = await A.db.sesion();
    if (!s) return pantallaLogin();
    await entrar();
  } catch (e) { console.error(e); toast(traducirError(e), 6000); pantallaLogin(); }
}

function pantallaConfig() {
  $('#app').innerHTML = `<div class="login"><form class="login-card" id="fcfg">
    <div class="brand">${GT_LOGO}</div>
    <h2 style="font-size:22px">Conectar con el servidor</h2>
    <p class="small muted">Datos de Supabase: Project Settings → API. Se cargan una sola vez en este equipo.</p>
    <label class="field"><span>Project URL</span><input id="curl" placeholder="https://xxxx.supabase.co" autocomplete="off" required></label>
    <label class="field"><span>Clave pública (anon public)</span><input id="ckey" autocomplete="off" required></label>
    <button class="big-btn" type="submit">Guardar y continuar</button>
    <p class="err" id="cerr"></p>
    <div class="login-foot"><a href="#demo" id="lnkDemo">Probar en modo demo</a> · versión ${VERSION}</div></form></div>`;
  $('#fcfg').onsubmit = e => {
    e.preventDefault();
    const url = $('#curl').value.trim().replace(/\/+$/, ''), key = $('#ckey').value.trim();
    if (!/^https:\/\/.+/.test(url)) { $('#cerr').textContent = 'La URL tiene que empezar con https://'; return; }
    localStorage.setItem('gtflota-config', JSON.stringify({ url, key })); localStorage.removeItem('gtflota-modo'); boot();
  };
  $('#lnkDemo').onclick = e => { e.preventDefault(); localStorage.setItem('gtflota-modo', 'demo'); boot(); };
}

/* ---------- login ---------- */
function pantallaLogin(modo) {
  modo = modo || localStorage.getItem('gtflota-ultimo-modo') || 'chofer';
  const pat = localStorage.getItem('gtflota-patente') || '';
  $('#app').innerHTML = `<div class="login"><form class="login-card" id="flog" novalidate>
    <div class="brand">${GT_LOGO}</div>
    <div class="seg" role="tablist"><button type="button" data-m="chofer" aria-pressed="${modo === 'chofer'}">Chofer</button><button type="button" data-m="admin" aria-pressed="${modo === 'admin'}">Administración</button></div>
    ${modo === 'chofer' ? `
      <label class="field"><span>Patente</span><input id="lpat" autocomplete="username" autocapitalize="characters" value="${esc(pat)}" placeholder="AF 214 KD"></label>
      <label class="field"><span>PIN</span><input id="lpin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="current-password" maxlength="8"></label>`
    : `
      <label class="field"><span>Correo</span><input id="lmail" type="email" autocomplete="username"></label>
      <label class="field"><span>Contraseña</span><input id="lpass" type="password" autocomplete="current-password"></label>`}
    <button class="big-btn" type="submit">Ingresar</button>
    <p class="err" id="lerr"></p>
    <div class="login-foot">${A.db && A.db.demo ? 'Modo demo: PIN 1234 · <a href="#" id="salirDemo">salir del modo demo</a>' : 'GT Flota ' + VERSION}${window.GTAct ? GTAct.enlace() : ''}</div></form></div>`;
  document.querySelectorAll('.seg button').forEach(b => b.onclick = () => pantallaLogin(b.dataset.m));
  const sd = $('#salirDemo'); if (sd) sd.onclick = e => { e.preventDefault(); localStorage.removeItem('gtflota-modo'); if (location.hash === '#demo') history.replaceState(null, '', location.pathname); boot(); };
  $('#flog').onsubmit = async e => {
    e.preventDefault(); $('#lerr').textContent = '';
    try {
      cargando(true, 'Ingresando…');
      if (modo === 'chofer') {
        const p = $('#lpat').value.trim().toUpperCase(), pin = $('#lpin').value.trim();
        if (!p || !/^\d{4,8}$/.test(pin)) throw new Error('Completá la patente y un PIN de 4 a 8 números.');
        await A.db.loginChofer(p, pin); localStorage.setItem('gtflota-patente', p);
        localStorage.removeItem('gtflota-token');
      } else {
        await A.db.loginAdmin($('#lmail').value.trim(), $('#lpass').value);
      }
      localStorage.setItem('gtflota-ultimo-modo', modo);
      await entrar();
    } catch (err) { $('#lerr').textContent = traducirError(err); } finally { cargando(false); }
  };
}

async function entrar() {
  A.perfil = await A.db.perfil();
  if (!A.perfil) { await A.db.logout(); pantallaLogin(); toast('Tu usuario no tiene un perfil asignado. Pedile a administración que lo configure.', 6000); return; }
  A.cat = await A.db.catalogos(A.perfil.rol); A.catHora = Date.now();
  if (A.perfil.rol === 'admin') return iniciarPanel();
  if (!A.perfil.vehiculo_id) { await A.db.logout(); pantallaLogin(); toast('Tu acceso no tiene un vehículo asignado.', 6000); return; }
  iniciarChofer();
}
async function salir() {
  detenerUbicacion(); GTRadio.detener();
  try { await A.db.logout(); } catch (e) { }
  location.hash = ''; A.perfil = null; pantallaLogin();
}

/* ---------- fotos ---------- */
function leerFoto(file) {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, 1024 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); const url = cv.toDataURL('image/jpeg', .7); cv.toBlob(b => res({ blob: b, url }), 'image/jpeg', .7); }; im.onerror = () => rej(new Error('No se pudo leer la imagen.')); im.src = fr.result; };
    fr.onerror = () => rej(new Error('No se pudo leer la imagen.')); fr.readAsDataURL(file);
  });
}
async function subirTmpFoto(tipo, key, vid) { const f = A.tmp[key || 'foto']; if (!f) return null; return A.db.subirFoto(vid || A.perfil.vehiculo_id, f.blob, tipo); }
async function verFoto(path, titulo) {
  if (!path) { toast('No hay foto.'); return; }
  cargando(true, 'Abriendo foto…');
  try { const u = await A.db.fotoURL(path); modal(`<img src="${esc(u)}" alt="${esc(titulo || 'Foto')}"><p>${esc(titulo || '')}</p><button class="btn p" data-cerrar style="width:100%">Cerrar</button>`); }
  catch (e) { toast(traducirError(e)); } finally { cargando(false); }
}

/* ---------- ubicación ---------- */
async function ubicAhora() {
  if (window.GT && GT.ubicacion) { try { const j = JSON.parse(GT.ubicacion() || 'null'); if (j && j.lat) return j; } catch (e) { } }
  return new Promise(res => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lng: p.coords.longitude }), () => res(null), { timeout: 6000, maximumAge: 60000, enableHighAccuracy: true });
  });
}
// El token del GPS es del vehículo con el que se trabaja; al empezar un turno o un uso se vuelve a registrar
// (así, si otro chofer usó este vehículo con otro celular, la ubicación vuelve a salir de este)
async function tokenDispositivo(nuevo) {
  let t = null; try { const g = JSON.parse(localStorage.getItem('gtflota-token2') || 'null'); if (g && g.vid === A.vid) t = g.token; } catch (e) { }
  if (!t || nuevo) { t = await A.db.registrarDispositivo(); localStorage.setItem('gtflota-token2', JSON.stringify({ vid: A.vid, token: t })); }
  return t;
}
async function iniciarUbicacion(nuevo) {
  if (A.db.demo) { A.gpsOn = true; return; }
  try {
    const token = await tokenDispositivo(nuevo), cfg = leerConfig();
    if (window.GT && GT.iniciarUbicacion) { GT.iniciarUbicacion(JSON.stringify({ url: cfg.url, key: cfg.key, token, patente: V(A.perfil.vehiculo_id).patente })); A.gpsOn = true; return; }
    if (!navigator.geolocation || A.watch != null) return;
    let ultimo = 0;
    A.watch = navigator.geolocation.watchPosition(p => {
      A.gpsOn = true; if (Date.now() - ultimo < 25000) return; ultimo = Date.now();
      A.db.reportarUbicacion(token, p.coords.latitude, p.coords.longitude, p.coords.speed != null ? p.coords.speed * 3.6 : null, p.coords.accuracy).catch(e => console.warn(e));
    }, () => { A.gpsOn = false; }, { enableHighAccuracy: true, maximumAge: 15000 });
  } catch (e) { console.warn(e); toast('No se pudo activar la ubicación: ' + traducirError(e)); }
}
function detenerUbicacion() {
  A.gpsOn = false;
  if (window.GT && GT.detenerUbicacion) { try { GT.detenerUbicacion(); } catch (e) { } }
  if (A.watch != null && navigator.geolocation) { navigator.geolocation.clearWatch(A.watch); A.watch = null; }
}

/* =====================================================================
   App del chofer
   ===================================================================== */
async function iniciarChofer() {
  A.vid = A.perfil.vehiculo_id; A.pant = 'home'; A.tmp = {};
  GTRadio.onAbrir = () => irA('radio'); GTRadio.iniciar();
  const v = V(A.vid);
  $('#app').innerHTML = `<div class="ch"><div class="ptop"><div class="pb">${GT_MINI}<span>${esc(v.patente)}</span>${A.perfil.cambio ? '<em class="pb-cambio">cambio</em>' : ''}</div><div class="ptop-acts"><button id="btnRefrescar" aria-label="Actualizar" title="Actualizar recorridos, servicios y charlas">⟳ Actualizar</button><button id="btnSalir">Salir</button></div></div><div class="pbody" id="pbody"></div></div>`;
  $('#btnRefrescar').onclick = () => refrescarChofer(true);
  $('#btnSalir').onclick = () => { if (A.est && (A.est.turno || A.est.uso)) { modal(`<h3>¿Salir con el ${A.est.turno ? 'turno abierto' : 'uso fuera de turno en curso'}?</h3><p>${A.est.turno ? 'El turno' : 'El uso fuera de turno'} sigue abierto y se deja de enviar la ubicación. Podés volver a entrar después para cerrarlo.</p><div class="rowacts"><button class="btn" data-cerrar>Cancelar</button><button class="btn p" id="okSalir">Salir</button></div>`); $('#okSalir').onclick = () => { cerrarModal(); salir(); }; } else salir(); };
  await recargarChofer();
  if (A.est.turno || A.est.uso) iniciarUbicacion();
  clearInterval(A.chTimer); A.chTimer = setInterval(() => { if (A.pant === 'home' && $('#pbody')) renderChofer(); }, 30000);
}
// Vuelve a traer recorridos, servicios y charlas (lo que carga administración) sin reiniciar la app
async function refrescarCatalogo() { A.cat = await A.db.catalogos('chofer'); A.catHora = Date.now(); }
async function refrescarChofer(manual) {
  const b = $('#btnRefrescar'); if (b) { b.disabled = true; b.classList.add('girando'); }
  try { guardarCampos(); await refrescarCatalogo(); await recargarChofer(); if (manual) toast('Actualizado: recorridos, servicios y charlas al día.'); }
  catch (e) { if (manual) toast(traducirError(e)); }
  finally { const b2 = $('#btnRefrescar'); if (b2) { b2.disabled = false; b2.classList.remove('girando'); } }
}
async function recargarChofer() {
  A.db.misCharlas(A.vid).then(m => { A.mc = m; if (['home', 'charlas'].includes(A.pant)) renderChofer(); }).catch(e => console.warn(e));
  cargarEstrellas();
  try { A.est = await A.db.miEstado(A.vid); setTimeout(avisarRespuestas, 300); } catch (e) { toast(traducirError(e), 5000); A.est = A.est || { turno: null, cierre: null, vale: null, hoy: { vales: [], cargas: [], marcas: [], novedades: [], usos: [], adicionales: [] } }; }
  renderChofer();
}
function campoFoto(label, req, key, cam, actual) {
  key = key || 'foto'; const f = A.tmp[key];
  const vista = f ? `<img src="${f.url}" alt="Foto cargada">` : actual ? `<img data-path="${esc(actual)}" alt="Foto guardada"><em class="cambiar">Tocá para cambiarla</em>` : 'Tocá para sacar o elegir una foto';
  return `<div class="field"><span>${label}</span><label class="photo-drop">${vista}<input type="file" accept="image/*" capture="${cam || 'environment'}" id="${key}" data-key="${key}"></label></div>`;
}
// Completa las <img data-path> con la dirección firmada de la foto (sin parpadeo si ya está en caché)
function fotosRemotas(root) {
  if (!root || !A.db) return;
  root.querySelectorAll('img[data-path]').forEach(im => {
    const p = im.dataset.path, c = A.db.urls && A.db.urls[p];
    if (c && c.exp > Date.now()) { im.src = c.url; return; }
    A.db.fotoURL(p).then(u => { if (u) im.src = u; }).catch(() => { });
  });
}
// Documentos que carga el chofer: carnet (suyo), VTV y seguro (del vehículo). Cada uno con fotos y vencimiento.
const DOCS = [
  { k: 'carnet', nombre: 'Carnet de conducir', corto: 'Carnet', art: 'Tu carnet de conducir', fem: false, vence: 'carnet_vence', act: 'carnet_actualizado', iv: 'pvence',
    fotos: [['carnet_frente', 'Frente del carnet', 'pfrente', 'frente'], ['carnet_dorso', 'Dorso del carnet', 'pdorso', 'dorso']] },
  { k: 'vtv', nombre: 'VTV (Verificación Técnica Vehicular)', corto: 'VTV', art: 'La VTV del vehículo', fem: true, vence: 'vtv_vence', act: 'vtv_actualizado', iv: 'pvtvv',
    fotos: [['vtv_foto', 'Certificado de la VTV (u oblea)', 'pvtv', 'vtv_foto']] },
  { k: 'seguro', nombre: 'Seguro del vehículo', corto: 'Seguro', art: 'El seguro del vehículo', fem: false, vence: 'seguro_vence', act: 'seguro_actualizado', iv: 'psegv',
    fotos: [['seguro_foto', 'Póliza o certificado de cobertura', 'pseg', 'seguro_foto']] },
];
// Días que faltan para un vencimiento (negativo = vencido); pronto = 30 días o menos
function estadoVence(f) {
  if (!f) return null;
  const d = Math.floor((new Date(f + 'T23:59') - Date.now()) / 864e5);
  return { d, vencido: d < 0, pronto: d >= 0 && d <= 30 };
}
const estadoCarnet = v => estadoVence(v && v.carnet_vence);
// Relevos: motivos y lista de choferes de la flota (para elegir rápido)
// Cambio de vehículo: el vehículo propio del chofer (el de su patente y PIN) y los motivos
const VP = () => V((A.perfil && A.perfil.vehiculo_propio) || A.vid);
const CV_MOTIVOS = ['El titular está de franco', 'Mi vehículo está en el taller', 'Mi vehículo no sirve para este servicio', 'Pedido de administración', 'Otro'];
// Después de cambiar de vehículo (o de volver al propio), la app vuelve a cargarse con el vehículo nuevo
async function reentrarChofer(msg) {
  detenerUbicacion();
  A.perfil = await A.db.perfil(); A.cat = await A.db.catalogos('chofer'); A.catHora = Date.now();
  await iniciarChofer(); toast(msg, 6000);
}
// Respuesta de administración a una novedad: [texto, color de etiqueta]
const RESOL = { ok: ['Revisada · todo OK', 'ok'], autorizado: ['Autorizado', 'ok'], no_autorizado: ['No autorizado', 'w'], consultar: ['Pasá por la oficina o llamá', 'a'], '': ['Revisada', 'ok'] };
const resolTxt = n => (RESOL[n.resolucion || ''] || RESOL[''])[0];
// Empresa para la que se hace un tramo escrito a mano: de la lista que carga administración, u "Otra"
const EMP_OTRA = '__otra';
function campoEmpresa(id) {
  const l = (A.cat.empresas || []).filter(e => e.activo !== false), v = A.tmp[id] || '';
  return `<label class="field full"><span>¿Para qué empresa es?</span><select id="${id}"><option value="">Elegí la empresa…</option>${l.map(e => `<option value="${esc(e.nombre)}"${v === e.nombre ? ' selected' : ''}>${esc(e.nombre)}</option>`).join('')}<option value="${EMP_OTRA}"${v === EMP_OTRA ? ' selected' : ''}>Otra empresa (escribir)</option></select></label>${v === EMP_OTRA ? `<label class="field full"><span>Nombre de la empresa</span><input id="${id}o" maxlength="80" value="${tv(id + 'o')}" placeholder="Escribí el nombre"></label>` : ''}`;
}
function empresaElegida(id) { const v = A.tmp[id] || '', e = (v === EMP_OTRA ? A.tmp[id + 'o'] || '' : v).trim().replace(/\s+/g, ' '); if (!e) throw new Error('Elegí para qué empresa es el tramo.'); return (v === EMP_OTRA ? e.toUpperCase() : e).slice(0, 80); }
// Km de un tramo escrito a mano: obligatorio, entre 1 y 2.000
function kmTramo(v) { const k = parseInt(v, 10); if (!(k >= 1 && k <= 2000)) throw new Error('Cargá cuántos km tiene el tramo (entre 1 y 2.000).'); return k; }
// Texto de cada aviso de administración: respuesta a una novedad, o recorrido / servicio asignado
function avisoInfo(n) {
  if (n.clase === 'vale') return { cab: 'Administración asignó el recorrido de tu viaje', tit: 'Recorrido asignado', c: 'ok', det: `${n.titulo || ''}${n.km ? ' · ' + nf(n.km) + ' km' : ''} · viaje del ${fFecha(n.hora)} a las ${fHora(n.hora)}`, corto: `${n.titulo || 'Recorrido'}${n.km ? ' (' + nf(n.km) + ' km)' : ''}` };
  if (n.clase === 'marca') return { cab: 'Administración asignó el servicio', tit: 'Servicio asignado', c: 'ok', det: `${n.titulo || ''}${n.tramo && n.tramo !== n.titulo ? ' · ' + n.tramo : ''} · ${fFecha(n.hora)} a las ${fHora(n.hora)}`, corto: n.titulo || 'Servicio' };
  const [t, c] = RESOL[n.resolucion || ''] || RESOL['']; return { cab: 'Administración revisó tu novedad', tit: t, c, det: `${novTipo(n.tipo)} del ${fFecha(n.hora)} a las ${fHora(n.hora)}`, corto: `${t} (${novTipo(n.tipo)})` };
}
const avisoVer = n => A.db.avisoVisto(n.clase, n.id).then(() => { n.respuesta_vista = new Date().toISOString(); });
// Avisa (sonido, vibración, mensaje y notificación de Android) cuando llega una respuesta nueva
function avisarRespuestas() {
  const nuevas = ((A.est && A.est.respuestas) || []).filter(n => !n.respuesta_vista);
  let vistas = []; try { vistas = JSON.parse(localStorage.getItem('gtflota-resp-avisadas') || '[]'); } catch (e) { }
  const clave = n => (n.clase || 'novedad') + ':' + n.id + '|' + n.revisada + '|' + n.resolucion + '|' + n.nota_admin, sin = nuevas.filter(n => !vistas.includes(clave(n)));
  if (!sin.length) return;
  localStorage.setItem('gtflota-resp-avisadas', JSON.stringify([...vistas, ...sin.map(clave)].slice(-100)));
  const n = sin[0], I = avisoInfo(n), txt = `${I.corto}${n.nota_admin ? ' · "' + n.nota_admin + '"' : ''}${sin.length > 1 ? ` (y ${sin.length - 1} más)` : ''}`;
  try { navigator.vibrate && navigator.vibrate([80, 60, 80]); } catch (e) { }
  try { const c = new (window.AudioContext || window.webkitAudioContext)(); [[784, 0], [1047, .12]].forEach(([f, t]) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; g.gain.setValueAtTime(.15, c.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + t + .25); o.connect(g).connect(c.destination); o.start(c.currentTime + t); o.stop(c.currentTime + t + .3); }); } catch (e) { }
  toast('📩 ' + I.cab + ': ' + txt, 7000);
  if (window.GT && typeof window.GT.notificar === 'function') try { window.GT.notificar(I.cab, txt); } catch (e) { }
}
const REL_MOTIVOS = ['Enfermedad', 'Franco', 'Vacaciones', 'Trámite personal', 'Licencia', 'Otro'];
function choferesFlota(prim) { prim = prim || A.vid; return A.cat.vehiculos.filter(x => x.activo !== false && (x.chofer_nombre || '').trim()).map(x => ({ nombre: x.chofer_nombre.trim(), vid: x.id })).sort((a, b) => (b.vid === prim) - (a.vid === prim) || (b.vid === A.vid) - (a.vid === A.vid) || a.nombre.localeCompare(b.nombre)); }
const relevoElegido = () => { const l = (A.est && A.est.relevos) || []; return l.find(r => String(r.id) === String(A.tmp.rid)) || l[0] || null; };
const docCargado = (v, D) => D.fotos.some(([c]) => v[c]);
const enDias = d => d === 0 ? 'hoy' : d === 1 ? 'mañana' : 'en ' + d + ' días';
const ICO_CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.4"/></svg>';
function avatarChofer(v, nombre) {
  const ini = String(nombre || v.chofer_nombre || '?').split(/\s+/).filter(Boolean).map(x => x[0]).slice(0, 2).join('').toUpperCase();
  return `<span class="avatar">${v.chofer_foto ? `<img data-path="${esc(v.chofer_foto)}" alt="">` : `<b>${esc(ini)}</b>`}</span>`;
}
function guardarCampos() { document.querySelectorAll('#pbody input:not([type=file]),#pbody textarea,#pbody select').forEach(el => { if (el.id) A.tmp[el.id] = el.value; }); }
const tv = id => esc(A.tmp[id] ?? '');
function irA(p) { if (A.pant !== p) A.tmp = {}; A.pant = p; renderChofer(); window.scrollTo(0, 0); }

function renderChofer() {
  const v = V(A.vid), auto = v.tipo === 'auto', E = A.est, tu = E.turno, cu = E.vale, p = A.pant;
  const back = '<button class="link" data-ch="home">← Volver</button>';
  let h = '';
  if (p === 'home') {
    const it = [...E.hoy.vales.map(x => [x.inicio, `${fHora(x.inicio)} ${esc(x.descripcion)}`, x.fin ? (x.foto ? '<span class="tag ok">Con foto</span>' : '<span class="tag w">Sin foto</span>') : '<span class="tag p">En curso</span>']),
      ...E.hoy.marcas.map(x => [x.hora, `${fHora(x.hora)} ${esc(x.tipo)}${SV(x.servicio_id) ? ' · ' + esc(SV(x.servicio_id).empresa) : x.tramo ? ' · ' + esc(x.tramo) : ''}`, '<span class="tag ok">Registrado</span>']),
      ...E.hoy.cargas.map(x => [x.hora, `${fHora(x.hora)} Combustible ${nf(x.litros, 1)} L`, x.foto ? '<span class="tag ok">Con ticket</span>' : '<span class="tag w">Sin ticket</span>']),
      ...(E.hoy.adicionales || []).map(x => [x.inicio, `${fHora(x.inicio)} Viaje adicional N° ${x.numero}: ${esc(x.cliente)}`, x.fin ? `<span class="tag ok">${nf(x.odo_fin - x.odo_ini)} km</span>` : '<span class="tag p">En curso</span>']),
      ...(((A.mc && A.mc.asistencias) || []).filter(a => diaKey(a.hora) === diaKey(new Date())).map(a => { const c = ((A.mc && A.mc.charlas) || []).find(x => x.id === a.charla_id); return [a.hora, `${fHora(a.hora)} Charla: ${esc(c ? c.tema : '')}`, '<span class="tag ok">Asistencia registrada</span>']; })),
      ...(E.hoy.relevos || []).map(x => [x.inicio, `${fHora(x.inicio)} Relevo: ${esc(x.relevante_nombre)} por ${esc(x.relevado_nombre)}`, x.fin ? `<span class="tag ok">Hasta las ${fHora(x.fin)}</span>` : '<span class="tag p">En curso</span>']),
      ...(E.hoy.usos || []).map(x => [x.inicio, `${fHora(x.inicio)} Fuera de turno: ${esc(usoMotivo(x.motivo))}`, x.fin ? `<span class="tag ok">${nf(x.odo_fin - x.odo_ini)} km</span>` : '<span class="tag p">En curso</span>']),
      ...(E.hoy.novedades || []).map(x => [x.hora, `${fHora(x.hora)} ${esc(novTipo(x.tipo))}`, x.revisada ? `<span class="tag ${(RESOL[x.resolucion || ''] || RESOL[''])[1]}">${esc(resolTxt(x))}</span>` : x.emergencia ? '<span class="tag w">Emergencia enviada</span>' : '<span class="tag b">Enviada</span>'])].sort((a, b) => a[0].localeCompare(b[0]));
    const vp = VP(), rv = E.relevo, nom = (rv ? rv.relevante_nombre : vp.chofer_nombre) || A.perfil.nombre || '', faltan = DOCS.filter(D => !docCargado(vp, D)).map(D => D.corto);
    const sub = !vp.chofer_foto ? 'Agregá tu foto y tus documentos' : faltan.length ? 'Falta cargar: ' + faltan.join(', ') : 'Mis datos y documentos';
    h = `<button class="yo" data-ch="perfil">${avatarChofer(vp, nom)}<i class="yo-cam">${ICO_CAM}</i><span class="yo-t"><span class="yo-hola">Hola, <strong>${esc(nom.split(' ')[0] || 'chofer')}</strong></span><span class="small yo-sub">${sub} ›</span></span></button>
    <div class="vcard" style="display:flex;gap:14px;align-items:center">${PLATE(v.patente, true)}<div><strong>${esc(v.modelo)}</strong><div class="small muted">${v.tipo} · ${v.combustible}</div></div></div>`;
    h += estrellasCard();
    (E.relevos || []).forEach(r => { const mio = r.vehiculo_id === A.vid, pat = r.patente || V(r.vehiculo_id).patente; h += `<div class="vcard on live relevo"><div class="small muted">Relevo en curso desde las ${fHora(r.inicio)}${diaKey(r.inicio) !== diaKey(new Date()) ? ' del ' + fFecha(r.inicio) : ''}</div><div style="display:flex;gap:10px;align-items:center;margin:4px 0">${PLATE(pat)}<span class="small">${esc(r.vehiculo_modelo || V(r.vehiculo_id).modelo || '')}</span></div><strong style="font-size:18px">${esc(r.relevante_nombre)}</strong><div class="small">reemplaza a <strong>${esc(r.relevado_nombre)}</strong>${r.motivo ? ' · ' + esc(r.motivo) : ''}</div><div class="small muted">${mio ? 'Todo lo que se registre ahora en este vehículo' : 'Lo que se registre en ' + esc(pat)} queda a nombre de ${esc(r.relevante_nombre.split(' ')[0])}.</div><button class="big-btn" data-ch="rFin" data-id="${r.id}">Terminar relevo</button></div>`; });
    const mc = A.perfil.cambio, ajeno = (E.cambios || []).find(c => c.vehiculo_id === vp.id && c.usuario_id !== A.perfil.id);
    if (mc) h += `<div class="vcard on cambio-card"><div class="small muted">Cambio de vehículo desde el ${fFecha(mc.inicio)} a las ${fHora(mc.inicio)}${mc.hasta_previsto ? ' · hasta ' + (diaKey(mc.hasta_previsto) === diaKey(new Date()) ? 'hoy' : fFecha(mc.hasta_previsto)) + ' ' + fHora(mc.hasta_previsto) + ' (previsto)' : ''}</div><strong>Estás usando ${esc(v.patente)}${mc.titular_nombre ? ', el vehículo de ' + esc(mc.titular_nombre) : ''}</strong><div class="small">Lo que cargues queda en este vehículo y a tu nombre.${mc.motivo ? ' Motivo: ' + esc(mc.motivo) + '.' : ''}</div><div class="small muted">Tu vehículo: ${esc(vp.patente)} · ${esc(vp.modelo)}</div><button class="big-btn alt" data-ch="cvFin">Volver a mi vehículo (${esc(vp.patente)})</button></div>`;
    if (ajeno) h += `<div class="vcard cambio-card ajeno"><strong>${esc(ajeno.chofer_nombre || 'Otro chofer')} está usando tu vehículo</strong><div class="small">Desde el ${fFecha(ajeno.inicio)} a las ${fHora(ajeno.inicio)}${ajeno.hasta_previsto ? ', hasta el ' + fFecha(ajeno.hasta_previsto) + ' (previsto)' : ''}${ajeno.motivo ? ' · ' + esc(ajeno.motivo) : ''}. Lo que cargue queda a su nombre.</div></div>`;
    const resps = E.respuestas || [], sinLeer = resps.filter(n => !n.respuesta_vista);
    sinLeer.slice(0, 3).forEach(n => { const I = avisoInfo(n); h += `<div class="vcard resp-card t-${I.c}"><div class="small muted">📩 ${I.cab} · ${fFecha(n.revisada)} ${fHora(n.revisada)}</div><strong class="resp-tit">${esc(I.tit)}</strong><div class="small">${esc(I.det)}</div>${n.nota_admin ? `<p class="resp-nota">"${esc(n.nota_admin)}"</p>` : ''}<button class="btn" data-ch="respOk" data-clase="${n.clase || 'novedad'}" data-id="${n.id}">Entendido</button></div>`; });
    if (sinLeer.length > 3 || (resps.length && !sinLeer.length)) h += `<button class="link resp-link" data-ch="resp">📩 Avisos de administración${sinLeer.length > 3 ? ` (${sinLeer.length} sin leer)` : ''} ›</button>`;
    DOCS.forEach(D => { const dv = D.k === 'carnet' ? vp : v, e = estadoVence(dv[D.vence]); if (e && (e.vencido || e.pronto)) h += `<button class="vcard carnet-aviso${e.vencido ? ' mal' : ''}" data-ch="perfil"><strong>${D.art}${dv !== vp && D.k !== 'carnet' ? ' (' + esc(dv.patente) + ')' : ''} ${e.vencido ? `está vencid${D.fem ? 'a' : 'o'}` : 'vence ' + enDias(e.d)}</strong><span class="small">${e.vencido ? 'Venció' : 'Vence'} el ${fFecha(dv[D.vence] + 'T12:00')}. Cuando l${D.fem ? 'a' : 'o'} renueves, cargá la foto nueva acá.</span></button>`; });
    const chs = (A.mc && A.mc.charlas) || [], abierta = chs.find(c => estadoCharla(c).e === 'abierta'), prox = chs.find(c => estadoCharla(c).e === 'proxima');
    if (abierta) h += tarjetaCharla(abierta, true);
    else if (prox && new Date(prox.fecha) - Date.now() < 15 * 864e5) h += `<div class="vcard charla-aviso small"><strong>Próxima ${esc((CH_TIPOS[prox.tipo] || 'charla').toLowerCase())}:</strong> ${esc(prox.tema)}<br>${cuandoCharla(prox)}${prox.lugar ? ' · ' + esc(prox.lugar) : ''}</div>`;
    if (!tu) {
      const us = E.uso;
      h += us ? `<div class="vcard on live fuera"><div class="small muted">Uso fuera de turno desde las ${fHora(us.inicio)}${diaKey(us.inicio) !== diaKey(new Date()) ? ' del ' + fFecha(us.inicio) : ''}</div><strong style="font-size:19px">${esc(usoMotivo(us.motivo))}</strong>${us.detalle ? `<div class="small">${esc(us.detalle)}</div>` : ''}<div>Odómetro al empezar ${ODO(us.odo_ini)}</div><div class="gps"><i class="${A.gpsOn || A.db.demo ? 'on' : ''}"></i>${A.gpsOn || A.db.demo ? 'Compartiendo ubicación' : 'Ubicación sin activar'}</div><button class="big-btn" data-ch="uFin">Terminar uso fuera de turno</button></div>
        <button class="big-btn alt" disabled>Iniciar turno</button><p class="small muted">Para iniciar el turno, primero terminá el uso fuera de turno.</p>`
        : `<div class="vcard small muted">No tenés un turno abierto.</div><button class="big-btn" data-ch="check">Iniciar turno</button><button class="big-btn alt fuera" data-ch="uIni">Uso fuera de turno</button><p class="small muted" style="margin-top:-4px">Si movés el vehículo sin turno (taller, lavado, traslado), registralo acá.</p>`;
      h += `<button class="big-btn alt" data-ch="comb">Cargar combustible</button><button class="big-btn radio-home" data-ch="radio"><span class="rh-ico">📻</span> Radio GT Flota</button><button class="big-btn nov" data-ch="nov">Registrar novedad o emergencia</button>${(E.relevos || []).length ? '' : '<button class="big-btn alt relevo-btn" data-ch="rIni">Iniciar relevo</button>'}${A.perfil.cambio ? '' : '<button class="big-btn alt cambio-btn" data-ch="cvIni">Usar otro vehículo</button>'}${botonCharlas()}`;
    } else {
      const nv = E.hoy.vales.filter(x => x.turno_id === tu.id).length;
      h += `<div class="vcard on"><div class="small muted">Turno abierto ${diaKey(tu.inicio) !== diaKey(new Date()) ? 'el ' + fFecha(tu.inicio) + ' ' : ''}desde las ${fHora(tu.inicio)}</div><div>Odómetro al iniciar ${ODO(tu.odo_ini)}</div>${auto ? `<div class="small">${nv} viaje${nv === 1 ? '' : 's'} cargado${nv === 1 ? '' : 's'} hoy</div>` : ''}<div class="gps"><i class="${A.gpsOn || A.db.demo ? 'on' : ''}"></i>${A.gpsOn || A.db.demo ? 'Compartiendo ubicación' : 'Ubicación sin activar'}</div></div>`;
      const ad = E.adicional;
      if (ad) h += `<div class="vcard on live adic"><div class="small muted">Viaje adicional N° ${ad.numero} desde las ${fHora(ad.inicio)}</div><strong style="font-size:19px">${esc(ad.cliente)}</strong><div class="small">${esc(ad.origen)} → ${esc(ad.destino)}</div><div class="small">${ad.pasajeros.length} pasajero${ad.pasajeros.length === 1 ? '' : 's'} · odómetro al salir ${nf(ad.odo_ini)}</div><button class="big-btn" data-ch="aFin">Finalizar viaje adicional</button></div>`;
      // Con un viaje adicional en curso no se inicia un vale ni se marca un servicio
      if (!ad && auto) h += cu ? `<div class="vcard on live"><div class="small muted">Viaje en curso desde las ${fHora(cu.inicio)}</div><strong style="font-size:19px">${esc(cu.descripcion)}</strong><div class="small">${cu.pasajeros.length} pasajero${cu.pasajeros.length === 1 ? '' : 's'} · ${nf(cu.km)} km</div><button class="big-btn" data-ch="fin">Finalizar viaje</button></div>` : `<button class="big-btn" data-ch="nuevo">Iniciar viaje</button>`;
      else if (!ad) h += `<button class="big-btn" data-ch="marca">Marcar servicio</button>`;
      if (!ad) h += `<button class="big-btn alt adic" data-ch="aIni" ${cu ? 'disabled' : ''}>Viaje adicional</button><p class="small muted" style="margin-top:-4px">${cu ? 'Para empezar un viaje adicional, primero finalizá el viaje en curso.' : 'Viaje para otro cliente (no Arauco): empresa, escuela, hotel o particular.'}</p>`;
      h += `<button class="big-btn alt" data-ch="comb">Cargar combustible</button><button class="big-btn alt" data-ch="tFin" ${cu || ad ? 'disabled' : ''}>Cerrar turno</button>${cu || ad ? `<p class="small muted">Para cerrar el turno, primero finalizá el ${ad ? 'viaje adicional' : 'viaje'} en curso.</p>` : ''}<button class="big-btn radio-home" data-ch="radio"><span class="rh-ico">📻</span> Radio GT Flota</button><button class="big-btn nov" data-ch="nov">Registrar novedad o emergencia</button>${(E.relevos || []).length ? '' : '<button class="big-btn alt relevo-btn" data-ch="rIni">Iniciar relevo</button>'}${A.perfil.cambio ? '' : '<button class="big-btn alt cambio-btn" data-ch="cvIni">Usar otro vehículo</button>'}${botonCharlas()}`;
    }
    h += `<h3 style="margin-top:18px">Hoy</h3>${it.map(i => `<div class="opt"><span>${i[1]}</span>${i[2]}</div>`).join('') || '<p class="muted small">Todavía no registraste nada hoy.</p>'}
      <p class="small muted" style="margin-top:24px">${esc(v.chofer_nombre)} · GT Flota ${VERSION}${A.db.demo ? ' · modo demo' : ''}${window.GTAct ? GTAct.enlace() : ''}</p>`;
  } else if (p === 'check') {
    const it = A.tmp.items || (A.tmp.items = {}), uc = E.ultimoCheck, u = E.cierre;
    const vencido = A.tmp.kps && u && Number(u.odo_fin) >= Number(A.tmp.kps);
    h = `${back}<h3>Check pre-uso</h3><p class="small muted" style="margin-top:-4px">${esc(v.patente)} · Revisá cada punto antes de salir. Es obligatorio para iniciar el turno.</p>
    <label class="field"><span>Turno laboral</span><select id="tlab">${TURNOS_LAB.map(x => `<option${A.tmp.tlab === x ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
    <div class="cklist">${CHECK_ITEMS.map(([k, l]) => `<div class="ckrow"><span>${l}</span><div class="ckbtn"><button data-ck="${k}" data-v="1" aria-pressed="${it[k] === true}">Cumple</button><button class="no" data-ck="${k}" data-v="0" aria-pressed="${it[k] === false}">No cumple</button></div></div>`).join('')}</div>
    <div class="form-grid" style="margin-top:8px"><label class="field"><span>Km del último service</span><input id="ksv" type="number" inputmode="numeric" data-odo max="999999" value="${tv('ksv')}"></label><label class="field"><span>Próximo service (km)</span><input id="kps" type="number" inputmode="numeric" data-odo max="999999" value="${tv('kps')}"></label></div>
    ${vencido ? `<div class="vcard" style="border-color:#d9480f"><strong style="color:var(--warn)">Service vencido:</strong> el último cierre fue con ${nf(u.odo_fin)} km. Avisale a administración.</div>` : ''}
    <label class="field"><span>Observaciones (obligatorio si algo no cumple)</span><textarea id="obs" rows="3" placeholder="Ej.: ruido en el tren delantero, luz trasera izquierda quemada">${tv('obs')}</textarea></label>
    ${campoFoto('Foto de lo observado (opcional)', 0, 'fotoCheck')}
    <button class="big-btn" data-ch="checkOk">Continuar</button>`;
  } else if (p === 'tIni') {
    const u = ultimoReg(E), it = A.tmp.items || {}, nNo = Object.values(it).filter(x => x === false).length;
    h = `<button class="link" data-ch="volverCheck">← Volver al check</button><h3>Iniciar turno</h3>
    <div class="vcard ${nNo ? '' : 'on'}"><strong>Check pre-uso:</strong> ${CHECK_ITEMS.length - nNo} cumple${nNo ? ` · <span style="color:var(--warn);font-weight:700">${nNo} no cumple</span>` : ' · todo en orden'}</div>
    <label class="field"><span>Kilometraje del tablero</span><input class="odoin" id="odo" type="number" inputmode="numeric" data-odo max="999999" placeholder="${u ? u.odo : ''}" value="${tv('odo')}"></label>
    ${u ? `<p class="small muted" style="margin-top:-6px">${u.txt[0].toUpperCase() + u.txt.slice(1)}: ${nf(u.odo)} km (${fFecha(u.hora)} ${fHora(u.hora)})</p>` : ''}${campoFoto('Foto del tablero (recomendada)')}
    <button class="big-btn" data-ch="abrirTurno">Iniciar turno</button><p class="small muted">Se guarda la hora y, durante el turno, la app comparte la ubicación del vehículo.</p>`;
  } else if (p === 'tFin' && tu) {
    h = `${back}<h3>Cerrar turno</h3><div class="vcard small">Inicio ${fHora(tu.inicio)} · odómetro ${ODO(tu.odo_ini)}</div>
    <label class="field"><span>Kilometraje del tablero ahora</span><input class="odoin" id="odo" type="number" inputmode="numeric" data-odo max="999999" value="${tv('odo')}"></label><div id="kmprev" class="small muted"></div>
    ${campoFoto('Foto del tablero (recomendada)')}<button class="big-btn" data-ch="cerrarTurno">Cerrar turno</button>`;
  } else if (p === 'nuevo' && auto && tu) {
    const op = r => `<button class="opt" data-rec="${r.id}" aria-pressed="${A.tmp.rec === r.id}"><span>${esc(recNombre(r))}${r.empresa ? `<small class="opt-emp">${esc(r.empresa)}</small>` : ''}</span><span class="muted nw">${nf(r.km)} km</span></button>`;
    const act = A.cat.recorridos.filter(r => r.activo), km = act.filter(r => r.tipo === 'km'), otros = act.filter(r => r.tipo !== 'km');
    const K = x => String(x || '').trim().toUpperCase(), q = (A.tmp.rbus || '').trim().toUpperCase();
    const frec = (A.frec || []).map(id => act.find(r => r.id === id)).filter(Boolean).slice(0, 4);
    const origenes = [...new Set(km.map(r => K(r.origen)))].sort((a, b) => a.localeCompare(b));
    const sel = R(A.tmp.rec);
    h = `${back}<h3>Nuevo viaje</h3>`;
    if (A.tmp.libre) {
      h += `<div class="vcard"><strong>Tramo que no está en la lista</strong><p class="small muted" style="margin:4px 0 8px">Escribí desde dónde salís, a dónde vas y cuántos km tiene más o menos. Administración lo revisa y te avisa.</p>
      <div class="form-grid"><label class="field"><span>Desde</span><input id="lori" maxlength="80" list="lugares" value="${tv('lori')}" placeholder="Ej.: Eldorado"></label><label class="field"><span>Hasta</span><input id="ldes" maxlength="80" list="lugares" value="${tv('ldes')}" placeholder="Ej.: Colonia Victoria"></label><label class="field full"><span>¿Cuántos km tiene el tramo?</span><input id="lkm" type="number" inputmode="numeric" data-kmtramo min="1" max="2000" value="${tv('lkm')}" placeholder="Ej.: 35"></label>${campoEmpresa('lemp')}</div>
      <datalist id="lugares">${[...new Set(km.flatMap(r => [K(r.origen), K(r.destino)]))].sort().map(x => `<option>${esc(x)}</option>`).join('')}</datalist>
      <button class="link" data-ch="lista">← Volver a la lista de recorridos</button></div>`;
    } else {
      if (sel) h += `<div class="vcard sel-rec"><div class="small muted">Elegiste</div><strong style="font-size:19px">${esc(recNombre(sel))}</strong><div class="small muted">${nf(sel.km)} km${sel.empresa ? ` · para <strong>${esc(sel.empresa)}</strong>` : ""}</div><button class="link" data-ch="cambiarRec">Cambiar</button></div>`;
      else {
        if (frec.length && !q && !A.tmp.ro) h += `<p class="small muted" style="margin:0">Tus viajes de siempre</p>${frec.map(op).join('')}`;
        h += `<label class="field" style="margin-top:10px"><span>Buscar recorrido</span><input id="rbus" type="search" autocomplete="off" value="${tv('rbus')}" placeholder="Ej.: Wanda, MDF, aeropuerto"></label>`;
        if (q) { const m = act.filter(r => recNombre(r).toUpperCase().includes(q)); h += m.map(op).join('') || '<p class="small muted">No hay recorridos con ese nombre.</p>'; }
        else {
          h += `<p class="small muted" style="margin:10px 0 4px">¿Desde dónde salís?</p><div class="chips">${origenes.map(o => `<button class="chip-o" data-ro="${esc(o)}" aria-pressed="${A.tmp.ro === o}">${esc(o)}</button>`).join('')}</div>`;
          if (A.tmp.ro) h += `<p class="small muted" style="margin:12px 0 0">¿A dónde vas?</p>${km.filter(r => K(r.origen) === A.tmp.ro).map(op).join('')}`;
          if (otros.length) h += `<p class="small muted" style="margin:12px 0 0">Viajes cortos y gestiones</p>${otros.map(op).join('')}`;
        }
        h += `<button class="big-btn alt libre" data-ch="libre">Mi viaje no está en la lista</button>`;
      }
    }
    h += `<label class="field"><span>Pasajeros (uno por línea)</span><textarea id="pas" rows="3" placeholder="Nombre y apellido">${tv('pas')}</textarea></label>
    <button class="big-btn" data-ch="iniciarVale" ${A.tmp.rec || A.tmp.libre ? '' : 'disabled'}>Iniciar ahora</button>`;
  } else if (p === 'fin' && cu) {
    h = `${back}<h3>Finalizar viaje</h3><div class="vcard"><strong>${esc(cu.descripcion)}</strong><div class="small muted">Inició ${fHora(cu.inicio)} · ${nf(cu.km)} km</div><div class="small">${cu.pasajeros.map(esc).join(', ') || 'Sin pasajeros cargados'}</div></div>
    ${campoFoto('Foto del vale firmado')}<button class="big-btn" data-ch="finalizarVale" ${A.tmp.foto ? '' : 'disabled'}>Guardar vale</button><button class="link" data-ch="finalizarVale" data-sin="1">Guardar sin foto (queda pendiente)</button>`;
  } else if (p === 'marca' && tu) {
    const ss = misServicios(), hoyM = E.hoy.marcas || [];
    h = `${back}<h3>Marcar servicio</h3>${ss.length ? `<p class="small muted" style="margin-top:-4px">Elegí el servicio que estás haciendo y marcá el ingreso, la salida o una salida extra.</p>
    ${A.tmp.mlibre ? '' : ''}${ss.map(sv => { const mm = hoyM.filter(m => m.servicio_id === sv.id); return `<div class="vcard srv"><strong>${esc(sv.empresa)}</strong>${mm.length ? `<div class="small" style="margin-top:4px">Hoy: ${mm.map(m => `${esc(m.tipo)} ${fHora(m.hora)}`).join(' · ')}</div>` : ''}<div class="srv-btns">${['Ingreso', 'Salida', 'Extra'].map(x => `<button class="btn" data-marca="${x}" data-srv="${sv.id}">${x}</button>`).join('')}</div></div>`; }).join('')}` : '<p>Este vehículo no tiene un servicio fijo asignado.</p>'}
    <div class="vcard srv libre"><strong>Otro servicio o tramo</strong><div class="small muted">Si el que estás haciendo no está en la lista, escribí el tramo y sus km. Administración lo revisa y te avisa.</div>
    <div class="form-grid" style="margin-top:8px"><label class="field"><span>Desde</span><input id="mori" maxlength="80" value="${tv('mori')}" placeholder="Ej.: Esperanza"></label><label class="field"><span>Hasta</span><input id="mdes" maxlength="80" value="${tv('mdes')}" placeholder="Ej.: Montecarlo"></label><label class="field full"><span>¿Cuántos km tiene el tramo?</span><input id="mkm" type="number" inputmode="numeric" data-kmtramo min="1" max="2000" value="${tv('mkm')}" placeholder="Ej.: 35"></label>${campoEmpresa('memp')}</div>
    ${hoyM.filter(m => !m.servicio_id).length ? `<div class="small">Hoy: ${hoyM.filter(m => !m.servicio_id).map(m => `${esc(m.tipo)} ${esc(m.tramo || '')} ${fHora(m.hora)}`).join(' · ')}</div>` : ''}
    <div class="srv-btns">${['Ingreso', 'Salida', 'Extra'].map(x => `<button class="btn" data-marca="${x}" data-srv="libre">${x}</button>`).join('')}</div></div>`;
  } else if (p === 'comb') {
    h = `${back}<h3>Carga de combustible</h3><div class="vcard small">Vehículo ${PLATE(v.patente)} · ${v.combustible}</div>
    <label class="field"><span>Estación</span><input id="cest" value="${tv('cest')}" list="estaciones" placeholder="Ej.: YPF Ruta 12"><datalist id="estaciones"><option>YPF</option><option>Axion</option><option>Shell</option></datalist></label>
    <label class="field"><span>Litros</span><input id="clt" type="number" inputmode="decimal" step="0.01" min="0" value="${tv('clt')}"></label>
    <label class="field"><span>Precio por litro ($)</span><input id="cpl" type="number" inputmode="decimal" step="0.01" min="0" placeholder="Ej.: 2695" value="${tv('cpl')}"></label>
    <div id="ctot" class="stamp" ${totalComb() ? '' : 'hidden'}>${totalComb()}</div>
    <label class="field"><span>Kilometraje del tablero</span><input id="codo" type="number" inputmode="numeric" data-odo max="999999" min="0" value="${tv('codo')}"></label>
    ${campoFoto('Foto del ticket (obligatoria)')}<button class="big-btn" data-ch="guardarComb" ${A.tmp.foto ? '' : 'disabled'}>Guardar carga</button>`;
  } else if (p === 'charlas') {
    const chs = (A.mc && A.mc.charlas) || [], act = chs.filter(c => ['abierta', 'proxima'].includes(estadoCharla(c).e)), pas = chs.filter(c => !['abierta', 'proxima'].includes(estadoCharla(c).e)).reverse();
    h = `${back}<h3>Charlas de seguridad</h3><p class="small muted" style="margin-top:-4px">Cronograma de charlas y capacitaciones. El día de la charla registrá tu asistencia con una foto.</p>
    ${!A.mc ? '<p class="small muted">Cargando…</p>' : ''}${act.map(c => tarjetaCharla(c, true)).join('') || (A.mc ? '<div class="vcard small muted">No hay charlas programadas por ahora.</div>' : '')}
    ${pas.length ? `<h4 style="margin:18px 0 6px">Anteriores</h4>${pas.map(c => tarjetaCharla(c, false)).join('')}` : ''}`;
  } else if (p === 'asis' && A.mc) {
    const c = A.mc.charlas.find(x => x.id === A.tmp.cid);
    h = c ? `${back}<h3>Registrar asistencia</h3>${tarjetaCharla(c, false)}
    ${campoFoto('Foto en la charla (obligatoria): una selfie en el lugar o una foto de la charla', 1, 'fas')}
    <button class="big-btn" data-ch="asistir" ${A.tmp.fas ? '' : 'disabled'}>Registrar asistencia</button><p class="small muted">Se guardan la hora y la ubicación. Queda como registro de capacitación.</p>` : `${back}<p>La charla ya no está disponible.</p>`;
  } else if (p === 'aIni' && tu && !E.adicional && !cu) {
    const ult = Math.max(tu.odo_ini, ...(E.hoy.adicionales || []).filter(x => x.turno_id === tu.id && x.odo_fin != null).map(x => x.odo_fin));
    h = `${back}<h3>Viaje adicional</h3><p class="small muted" style="margin-top:-4px">Viaje para otro cliente, fuera de Arauco. Los km salen del odómetro al salir y al llegar.</p>
    <label class="field"><span>Cliente (empresa, escuela, hotel o particular)</span><input id="acli" maxlength="120" list="aclis" value="${tv('acli')}" placeholder="Ej.: Escuela Técnica N° 3"><datalist id="aclis">${(A.clientesAd || []).map(c => `<option>${esc(c)}</option>`).join('')}</datalist></label>
    <div class="form-grid"><label class="field"><span>Origen</span><input id="aori" maxlength="200" value="${tv('aori')}"></label><label class="field"><span>Destino</span><input id="ades" maxlength="200" value="${tv('ades')}"></label></div>
    <label class="field"><span>Pasajeros (uno por línea, opcional)</span><textarea id="apas" rows="3" placeholder="Nombre y apellido">${tv('apas')}</textarea></label>
    <label class="field"><span>Kilometraje del tablero al salir</span><input class="odoin" id="aodo" type="number" inputmode="numeric" data-odo max="999999" placeholder="${ult}" value="${tv('aodo')}"></label>
    <button class="big-btn" data-ch="iniciarAdicional">Iniciar viaje adicional</button><p class="small muted">Se guarda la hora y la ubicación.</p>`;
  } else if (p === 'aFin' && E.adicional) {
    const ad = E.adicional;
    h = `${back}<h3>Finalizar viaje adicional</h3><div class="vcard"><strong>${esc(ad.cliente)}</strong><div class="small">${esc(ad.origen)} → ${esc(ad.destino)}</div><div class="small muted">N° ${ad.numero} · salió ${fHora(ad.inicio)} · odómetro ${nf(ad.odo_ini)}</div></div>
    <label class="field"><span>Kilometraje del tablero al llegar</span><input class="odoin" id="aodo" type="number" inputmode="numeric" data-odo max="999999" value="${tv('aodo')}"></label><div id="akm" class="small muted"></div>
    <label class="field"><span>Observaciones (opcional)</span><textarea id="aobs" rows="2" maxlength="1000">${tv('aobs')}</textarea></label>
    ${campoFoto('Foto del comprobante o remito firmado (opcional)', 0, 'fad')}
    <button class="big-btn" data-ch="finalizarAdicional">Finalizar viaje adicional</button>`;
  } else if (p === 'cvIni' && !A.perfil.cambio) {
    const vp = VP(), bloqueo = tu ? 'Primero cerrá tu turno.' : E.uso ? 'Primero terminá el uso fuera de turno.' : '';
    const enUso = id => (A.mc && A.mc.enUso && A.mc.enUso[id]) || null, sel = A.tmp.cvveh || '';
    const vehs = A.cat.vehiculos.filter(x => x.activo !== false && x.id !== vp.id).sort((a, b) => a.patente.localeCompare(b.patente));
    const elegido = sel ? V(sel) : null;
    h = `${back}<h3>Usar otro vehículo</h3><p class="small muted" style="margin-top:-4px">Para cuando usás por un tiempo un vehículo que no es el tuyo (por ejemplo, el titular está de franco o tu vehículo está en el taller). No reemplazás a nadie: si además cubrís el trabajo de otro chofer, usá "Iniciar relevo".</p>
    ${bloqueo ? `<p class="aviso-rel">${bloqueo} Después vas a poder cambiar de vehículo.</p>` : ''}
    <label class="field"><span>Vehículo que vas a usar</span><select id="cvveh"><option value="">Elegí el vehículo…</option>${vehs.map(x => `<option value="${x.id}"${x.id === sel ? ' selected' : ''}>${esc(x.patente)} · ${esc(x.modelo)}${x.chofer_nombre ? ' (' + esc(x.chofer_nombre) + ')' : ''}</option>`).join('')}</select></label>
    ${elegido ? `<div class="vcard" style="display:flex;gap:14px;align-items:center;margin-top:-4px">${PLATE(elegido.patente)}<div><strong>${esc(elegido.modelo)}</strong><div class="small muted">${elegido.tipo} · ${elegido.combustible}${elegido.chofer_nombre ? ' · titular: ' + esc(elegido.chofer_nombre) : ''}</div></div></div>` : ''}
    <p class="small muted" style="margin:14px 0 6px">Motivo</p><div class="chips">${CV_MOTIVOS.map(m => `<button class="chip-o" data-cvm="${m}" aria-pressed="${A.tmp.cvmot === m}">${m}</button>`).join('')}</div>
    <p class="small muted" style="margin:14px 0 6px">¿Hasta cuándo, más o menos?</p><div class="chips">${[['hoy', 'Hasta hoy'], ['manana', 'Hasta mañana'], ['', 'No sé']].map(([k, t]) => `<button class="chip-o" data-cvh="${k}" aria-pressed="${(A.tmp.cvhasta || '') === k}">${t}</button>`).join('')}</div>
    <label class="field"><span>Observaciones (opcional)</span><input id="cvobs" maxlength="300" value="${tv('cvobs')}" placeholder="Ej.: autorizado por Beatriz"></label>
    <button class="big-btn" data-ch="iniciarCambio"${bloqueo ? ' disabled' : ''}>Cambiar de vehículo</button>
    <p class="small muted">Desde ese momento la app trabaja con el vehículo elegido: el turno, los kilómetros, el combustible y los viajes quedan en ese vehículo, a tu nombre. Al terminar, tocá "Volver a mi vehículo" en el inicio.</p>`;
  } else if (p === 'cvFin' && A.perfil.cambio) {
    const mc = A.perfil.cambio, vp = VP(), bloqueo = tu ? 'Primero cerrá el turno de este vehículo.' : E.uso ? 'Primero terminá el uso fuera de turno.' : '';
    h = `${back}<h3>Volver a mi vehículo</h3>
    <div class="vcard"><div class="small muted">Desde el ${fFecha(mc.inicio)} a las ${fHora(mc.inicio)}</div><strong>Usaste ${esc(v.patente)}${mc.titular_nombre ? ' (de ' + esc(mc.titular_nombre) + ')' : ''}</strong>${mc.motivo ? `<div class="small">${esc(mc.motivo)}</div>` : ''}</div>
    ${bloqueo ? `<p class="aviso-rel">${bloqueo}</p>` : ''}
    <div class="vcard" style="display:flex;gap:14px;align-items:center">${PLATE(vp.patente)}<div><div class="small muted">Tu vehículo</div><strong>${esc(vp.modelo)}</strong></div></div>
    <button class="big-btn" data-ch="terminarCambio"${bloqueo ? ' disabled' : ''}>Volver a mi vehículo</button>`;
  } else if (p === 'estr') {
    h = estrellasPantalla(back);
  } else if (p === 'resp') {
    const l = E.respuestas || [];
    h = `${back}<h3>Avisos de administración</h3><p class="small muted" style="margin-top:-4px">Respuestas a tus novedades y recorridos o servicios asignados, de los últimos 30 días.</p>
    ${l.map(n => { const I = avisoInfo(n); return `<div class="vcard resp-card t-${I.c}${n.respuesta_vista ? ' leida' : ''}"><div class="small muted">${fFecha(n.revisada)} ${fHora(n.revisada)}${n.respuesta_vista ? '' : ' · <strong>nuevo</strong>'}</div><strong class="resp-tit">${esc(I.tit)}</strong><div class="small">${esc(I.det)}${n.descripcion ? ': ' + esc(String(n.descripcion).slice(0, 80)) : ''}</div>${n.nota_admin ? `<p class="resp-nota">"${esc(n.nota_admin)}"</p>` : ''}</div>`; }).join('') || '<p class="muted">Todavía no hay avisos.</p>'}`;
    setTimeout(() => l.filter(n => !n.respuesta_vista).forEach(n => avisoVer(n).catch(() => { })), 1500);
  } else if (p === 'radio') {
    h = `${back}<h3>Radio</h3>${GTRadio.html()}`;
  } else if (p === 'rIni' && !(E.relevos || []).length) {
    const rvid = A.tmp.rveh || A.vid, rvv = V(rvid), flota = choferesFlota(rvid), chip = (campo, x) => `<button class="chip-o" data-rp="${campo}" data-n="${esc(x.nombre)}" data-v="${x.vid}" aria-pressed="${normNom(A.tmp[campo]) === normNom(x.nombre)}">${esc(x.nombre)}${x.vid === rvid ? ' (titular)' : ''}</button>`;
    const vehs = A.cat.vehiculos.filter(x => x.activo !== false).sort((a, b) => (b.id === A.vid) - (a.id === A.vid) || a.patente.localeCompare(b.patente));
    h = `${back}<h3>Iniciar relevo</h3><p class="small muted" style="margin-top:-4px">Cuando un chofer reemplaza a otro. Mientras dure el relevo, todo lo que se registre en el vehículo elegido queda a nombre de quien maneja.</p>
    <label class="field"><span>Vehículo que se usa</span><select id="rveh">${vehs.map(x => `<option value="${x.id}"${x.id === rvid ? ' selected' : ''}>${esc(x.patente)} · ${esc(x.modelo)}${x.chofer_nombre ? ' (' + esc(x.chofer_nombre) + ')' : ''}${x.id === A.vid ? ' · este vehículo' : ''}</option>`).join('')}</select></label>
    <div class="vcard" style="display:flex;gap:14px;align-items:center;margin-top:-4px">${PLATE(rvv.patente)}<div><strong>${esc(rvv.modelo)}</strong><div class="small muted">${rvv.tipo} · ${rvv.combustible}${rvv.chofer_nombre ? ' · titular: ' + esc(rvv.chofer_nombre) : ''}</div></div></div>
    ${rvid !== A.vid ? `<p class="small aviso-rel">El relevo queda registrado en ${esc(rvv.patente)}. Lo que cargues en esta app sigue yendo a ${esc(v.patente)}: para cargar viajes de ${esc(rvv.patente)}, entrá a la app con su patente y PIN.</p>` : ''}
    <h3 style="margin-top:16px">¿Quién maneja ahora?</h3><p class="small muted" style="margin-top:-6px">El chofer que hace el relevo.</p>
    <div class="chips">${flota.map(x => chip('rlte', x)).join('')}</div>
    <label class="field"><span>Nombre y apellido</span><input id="rlte" maxlength="80" autocomplete="off" placeholder="Ej.: Juan Pérez" value="${tv('rlte')}"></label>
    <h3 style="margin-top:16px">¿A quién reemplaza?</h3><p class="small muted" style="margin-top:-6px">El chofer que está siendo relevado.</p>
    <div class="chips">${flota.map(x => chip('rldo', x)).join('')}</div>
    <label class="field"><span>Nombre y apellido</span><input id="rldo" maxlength="80" autocomplete="off" placeholder="Ej.: Ramón Benítez" value="${tv('rldo')}"></label>
    <p class="small muted" style="margin:14px 0 6px">Motivo</p><div class="chips">${REL_MOTIVOS.map(m => `<button class="chip-o" data-rm="${m}" aria-pressed="${A.tmp.rmot === m}">${m}</button>`).join('')}</div>
    <label class="field"><span>Kilometraje del tablero ahora (opcional)</span><input id="rodo" type="number" inputmode="numeric" data-odo max="999999" min="0" value="${tv('rodo')}"></label>
    <label class="field"><span>Observaciones (opcional)</span><input id="robs" maxlength="300" value="${tv('robs')}" placeholder="Ej.: cubre los servicios de la mañana"></label>
    <button class="big-btn" data-ch="iniciarRelevo">Iniciar relevo</button><p class="small muted">Se guarda la hora de inicio. Al terminar, tocá "Terminar relevo" en el inicio.</p>`;
  } else if (p === 'rFin' && relevoElegido()) {
    const rv = relevoElegido(), rvv = V(rv.vehiculo_id);
    h = `${back}<h3>Terminar relevo</h3>
    <div class="vcard"><div class="small muted">${esc(rv.patente || rvv.patente)} · desde el ${fFecha(rv.inicio)} a las ${fHora(rv.inicio)}</div><strong>${esc(rv.relevante_nombre)}</strong><div class="small">reemplazó a <strong>${esc(rv.relevado_nombre)}</strong>${rv.motivo ? ' · ' + esc(rv.motivo) : ''}</div>${rv.odo_ini != null ? `<div class="small muted">Odómetro al iniciar ${nf(rv.odo_ini)}</div>` : ''}</div>
    <label class="field"><span>Kilometraje del tablero ahora (opcional)</span><input id="rodof" type="number" inputmode="numeric" data-odo max="999999" min="0" value="${tv('rodof')}"></label>
    <label class="field"><span>Observaciones (opcional)</span><input id="robsf" maxlength="300" value="${A.tmp.robsf != null ? tv('robsf') : esc(rv.observaciones || '')}"></label>
    <button class="big-btn" data-ch="terminarRelevo">Terminar relevo</button><p class="small muted">Desde ese momento, lo que se registre en ${esc(rv.patente || rvv.patente)} vuelve a quedar a nombre de ${esc(rvv.chofer_nombre || 'el titular')}.</p>`;
  } else if (p === 'uIni' && !tu && !E.uso) {
    const u = ultimoReg(E);
    h = `${back}<h3>Uso fuera de turno</h3><p class="small muted" style="margin-top:-4px">Registrá cuando usás el vehículo sin turno abierto. Así esos km quedan justificados.</p>
    <p class="small muted" style="margin:10px 0 0">¿Para qué lo usás?</p>${USO_MOTIVOS.map(([k, l]) => `<button class="opt" data-um="${k}" aria-pressed="${A.tmp.um === k}"><span>${l}</span></button>`).join('')}
    <label class="field"><span>Detalle ${A.tmp.um === 'otro' ? '(obligatorio)' : '(opcional)'}</span><input id="udet" maxlength="300" value="${tv('udet')}" placeholder="Ej.: cambio de aceite en Lubricentro Centro"></label>
    <label class="field"><span>Kilometraje del tablero ahora</span><input class="odoin" id="uodo" type="number" inputmode="numeric" data-odo max="999999" placeholder="${u ? u.odo : ''}" value="${tv('uodo')}"></label>
    ${u ? `<p class="small muted" style="margin-top:-6px">${u.txt[0].toUpperCase() + u.txt.slice(1)}: ${nf(u.odo)} km (${fFecha(u.hora)} ${fHora(u.hora)})</p>` : ''}
    ${campoFoto('Foto del tablero (recomendada)', 0, 'fuso')}
    <button class="big-btn" data-ch="iniciarUso" ${A.tmp.um ? '' : 'disabled'}>Empezar</button><p class="small muted">Se guarda la hora y la app comparte la ubicación hasta que lo termines.</p>`;
  } else if (p === 'uFin' && E.uso) {
    const us = E.uso;
    h = `${back}<h3>Terminar uso fuera de turno</h3><div class="vcard small">${esc(usoMotivo(us.motivo))} · desde las ${fHora(us.inicio)} · odómetro ${ODO(us.odo_ini)}</div>
    <label class="field"><span>Kilometraje del tablero ahora</span><input class="odoin" id="uodo" type="number" inputmode="numeric" data-odo max="999999" value="${tv('uodo')}"></label><div id="ukm" class="small muted"></div>
    ${campoFoto('Foto del tablero (recomendada)', 0, 'fuso')}<button class="big-btn" data-ch="terminarUso">Terminar</button>`;
  } else if (p === 'nov') {
    const em = A.tmp.emer === true, tel = telEmergencia(), fts = ['fn1', 'fn2', 'fn3'], nf_ = fts.findIndex(k => !A.tmp[k]);
    h = `${back}<h3>Novedad o emergencia</h3><p class="small muted" style="margin-top:-4px">Dejá registrado cualquier percance de la jornada. Queda como antecedente y le llega a administración.</p>
    <p class="small muted" style="margin:10px 0 0">¿Qué pasó?</p>${NOV_TIPOS.map(([k, l]) => `<button class="opt" data-nt="${k}" aria-pressed="${A.tmp.nt === k}"><span>${l}</span></button>`).join('')}
    <div class="ckrow" style="margin-top:10px"><span><strong>¿Es una emergencia?</strong><br><span class="small muted">Necesitás ayuda o el vehículo no puede seguir.</span></span><div class="ckbtn"><button data-ne="0" aria-pressed="${A.tmp.emer === false}">No</button><button class="no" data-ne="1" aria-pressed="${em}">Sí, es urgente</button></div></div>
    ${em ? `<div class="vcard nov-em"><strong>Si hay heridos o peligro, llamá primero al 911.</strong><a class="big-btn sos" href="tel:911">Llamar al 911</a>${tel ? `<a class="big-btn alt" href="tel:${esc(tel)}">Llamar a administración</a>` : ''}</div>` : ''}
    <label class="field"><span>Contá qué pasó</span><textarea id="ndesc" rows="4" maxlength="2000" placeholder="Ej.: pinché la rueda delantera izquierda en Ruta 12, km 1.580. Cambié por el auxilio.">${tv('ndesc')}</textarea></label>
    <label class="field"><span>Kilometraje del tablero (opcional)</span><input id="nodo" type="number" inputmode="numeric" data-odo max="999999" min="0" value="${tv('nodo')}"></label>
    <div class="fotos-nov">${fts.filter((k, i) => A.tmp[k] || i === nf_).map((k, i) => campoFoto(i ? 'Otra foto (opcional)' : 'Foto del daño o de lo que pasó (opcional)', 0, k)).join('')}</div>
    <button class="big-btn${em ? ' sos' : ''}" data-ch="guardarNov" ${A.tmp.nt && typeof A.tmp.emer === 'boolean' ? '' : 'disabled'}>${em ? 'Enviar emergencia' : 'Guardar novedad'}</button>
    <p class="small muted">Se guarda la hora y la ubicación del momento.</p>`;
  } else if (p === 'perfil') {
    const v = VP();
    const val = (id, actual) => A.tmp[id] != null ? tv(id) : esc(actual || '');
    h = `${back}<div class="perfil-top">${avatarChofer(v)}<div><h3 style="margin:0">Mis datos y documentos</h3><div class="small muted">${esc(v.chofer_nombre)} · ${esc(v.patente)}</div></div></div>
    <p class="small muted">Tu foto, tu carnet, la VTV y el seguro quedan guardados para administración. Podés cargar todo junto o de a uno.</p>
    ${campoFoto('Mi foto: una selfie con la cara bien visible', 0, 'pfoto', 'user', v.chofer_foto)}
    ${DOCS.map(D => { const e = estadoVence(v[D.vence]); return `<div class="doc-sec"><h3>${D.nombre}</h3>
      ${D.fotos.map(([c, lab, key]) => campoFoto(lab, 0, key, 'environment', v[c])).join('')}
      ${D.k === 'seguro' ? `<label class="field"><span>Compañía de seguros</span><input id="pcia" maxlength="80" placeholder="Ej.: Sancor, La Segunda, Federación Patronal" value="${val('pcia', v.seguro_compania)}"></label>` : ''}
      <label class="field"><span>Fecha de vencimiento</span><input id="${D.iv}" type="date" value="${val(D.iv, v[D.vence])}"></label>
      ${e ? `<p class="small ${e.vencido ? 'carnet-mal' : e.pronto ? 'carnet-pronto' : 'muted'}" style="margin-top:-6px">${e.vencido ? 'Vencido' : 'Vence ' + enDias(e.d)}${v[D.act] ? ` · cargado el ${fFecha(v[D.act])}` : ''}</p>` : ''}</div>`; }).join('')}
    <button class="big-btn" data-ch="guardarPerfil">Guardar</button>`;
  } else if (p === 'ok') {
    h = `<div style="text-align:center;padding-top:50px"><div style="font-size:54px;color:var(--ok)">✓</div><h3>${esc(A.tmp.msg)}</h3><div class="stamp">${esc(A.tmp.det)}</div><button class="big-btn" data-ch="home">Listo</button></div>`;
  } else { A.pant = 'home'; return renderChofer(); }
  $('#pbody').innerHTML = h;
  decorarBotones();
  fotosRemotas($('#pbody'));
  if (p === 'radio') GTRadio.montar(); else GTRadio.pintar();
  if (p === 'tFin') prevKm();
}
function totalComb() { const lt = parseFloat(A.tmp.clt), pl = parseFloat(A.tmp.cpl); return lt > 0 && pl >= 100 && pl < 10000 ? `Total: ${nf(lt, 2)} L × $ ${nf(pl, 2)} = $ ${nf(lt * pl, 2)}` : ''; }
// Servicios fijos del vehículo, ordenados por el horario que figura en el nombre (ej. "05 hs", "7.30 hs")
const horaSrv = n => { const m = String(n).match(/(\d{1,2})(?:[.:](\d{2}))?\s*hs/i); return m ? +m[1] * 60 + (+m[2] || 0) : 9999; };
function misServicios() { return A.cat.servicios.filter(s => s.vehiculo_id === A.vid && s.activo).sort((a, b) => horaSrv(a.empresa) - horaSrv(b.empresa) || a.empresa.localeCompare(b.empresa)); }
// Botones del chofer con color propio, borde marcado e ícono estilo iPhone (íconos en web/ico)
const BOTON_ICO = { check: ['turno', 'verde'], tFin: ['cerrar', 'grafito'], uIni: ['fuera', 'violeta'], uFin: ['fuera', 'violeta'], comb: ['combustible', 'ambar'], radio: ['radio', 'celeste'], nov: ['novedad', 'rojo'],
  rIni: ['relevo', 'indigo'], rFin: ['relevo', 'indigo'], cvIni: ['cambio', 'azul'], cvFin: ['cambio', 'azul'], nuevo: ['viaje', 'naranja'], fin: ['viaje', 'naranja'], marca: ['servicio', 'naranja'], aIni: ['adicional', 'rosa'], aFin: ['adicional', 'rosa'], charlas: ['charlas', 'lila'] };
function decorarBotones() {
  document.querySelectorAll('#pbody .big-btn[data-ch]').forEach(b => {
    const d = BOTON_ICO[b.dataset.ch]; if (!d || b.classList.contains('ib')) return;
    const r = b.querySelector('.rh-ico'); if (r) r.remove();
    b.classList.add('ib', 'ib-' + d[1]);
    b.insertAdjacentHTML('afterbegin', `<span class="app-ico"><img src="ico/${d[0]}.png" alt=""></span>`);
    b.innerHTML = b.innerHTML.replace(/(<\/span>)([^<]+)/, '$1<span class="ib-t">$2</span>');
  });
}
function botonCharlas() { const n = ((A.mc && A.mc.charlas) || []).filter(c => ['proxima', 'abierta'].includes(estadoCharla(c).e)).length; return `<button class="big-btn alt charlas-btn" data-ch="charlas">Charlas de seguridad${n ? ` <span class="cnt">${n}</span>` : ''}</button>`; }
function catalogoFresco() { if (Date.now() - (A.catHora || 0) < 60e3) return; const p = A.pant; refrescarCatalogo().then(() => { if (A.pant === p) { guardarCampos(); renderChofer(); } }).catch(e => console.warn(e)); }
function prevKm() { const el = $('#kmprev'), tu = A.est.turno; if (!el || !tu) return; const k = parseInt($('#odo').value, 10) - tu.odo_ini; el.textContent = k >= 0 ? `Recorriste ${nf(k)} km en este turno.` : ''; }
function okChofer(msg, det) { A.tmp = { msg, det: det || 'Hora ' + fHora(new Date()) }; A.pant = 'ok'; recargarChofer(); }

const accChofer = {
  home: () => { irA('home'); recargarChofer(); },
  perfil: () => irA('perfil'),
  resp: () => irA('resp'),
  estr: () => { irA('estr'); cargarEstrellas(true); },
  respOk: d => { const n = (A.est.respuestas || []).find(x => String(x.id) === String(d.id) && (x.clase || 'novedad') === (d.clase || 'novedad')); if (!n) return; avisoVer(n).catch(e => toast(traducirError(e), 5000)); n.respuesta_vista = new Date().toISOString(); renderChofer(); },
  cvIni: () => irA('cvIni'), cvFin: () => irA('cvFin'),
  iniciarCambio: () => ocupado(async () => {
    guardarCampos(); const vid = A.tmp.cvveh;
    if (!vid) { $('#cvveh') && $('#cvveh').focus(); throw new Error('Elegí el vehículo que vas a usar.'); }
    if (!A.tmp.cvmot) throw new Error('Elegí el motivo.');
    let hasta = null; if (A.tmp.cvhasta) { const d = new Date(); if (A.tmp.cvhasta === 'manana') d.setDate(d.getDate() + 1); d.setHours(23, 59, 0, 0); hasta = d.toISOString(); }
    const c = await A.db.iniciarCambio({ vehiculo_id: vid, usuario_id: A.perfil.id, vehiculo_propio_id: VP().id, motivo: A.tmp.cvmot, hasta_previsto: hasta, observaciones: (A.tmp.cvobs || '').trim() });
    await reentrarChofer(`Ahora estás usando ${c.patente}${c.titular_nombre ? ', el vehículo de ' + c.titular_nombre : ''}.`);
  }, 'Cambiando de vehículo…'),
  terminarCambio: () => ocupado(async () => {
    const mc = A.perfil.cambio; if (!mc) throw new Error('No estás usando otro vehículo.');
    await A.db.terminarCambio(mc.id, {});
    await reentrarChofer(`Volviste a tu vehículo ${VP().patente}.`);
  }, 'Volviendo a tu vehículo…'),
  radio: () => irA('radio'),
  guardarPerfil: () => {
    guardarCampos(); const v = VP(), cia = (A.tmp.pcia || '').trim(), cambiaCia = cia && cia !== (v.seguro_compania || '');
    const cambios = DOCS.map(D => { const f = A.tmp[D.iv] || null; return { D, fotos: D.fotos.filter(([, , key]) => A.tmp[key]), vence: f, cambiaVence: !!f && f !== (v[D.vence] || null) }; });
    if (!A.tmp.pfoto && !cambiaCia && !cambios.some(c => c.fotos.length || c.cambiaVence)) { toast('No cambiaste nada.'); return; }
    const sinFecha = cambios.find(c => c.fotos.length && !c.vence);
    if (sinFecha) { toast(`Poné la fecha de vencimiento: ${sinFecha.D.corto}.`); const el = $('#' + sinFecha.D.iv); if (el) el.focus(); return; }
    ocupado(async () => {
      const o = { vehiculo_id: v.id, foto: await subirTmpFoto('chofer', 'pfoto', v.id), seguro_compania: cambiaCia ? cia : null }, hechos = o.foto ? ['foto'] : [];
      for (const c of cambios) {
        for (const [col, , key, campo] of c.fotos) o[campo] = await subirTmpFoto(col.replace('_', '-'), key, v.id);
        o[{ carnet: 'vence', vtv: 'vtv_vence', seguro: 'seguro_vence' }[c.D.k]] = c.cambiaVence ? c.vence : null;
        if (c.fotos.length || c.cambiaVence) hechos.push(c.D.corto.toLowerCase());
      }
      if (cambiaCia && !hechos.includes('seguro')) hechos.push('seguro');
      await A.db.actualizarMisDatos(o);
      await refrescarCatalogo();
      okChofer('Datos guardados', 'Se guardó: ' + hechos.join(', ') + '.');
    }, 'Guardando…');
  },
  check: () => { irA('check'); const uc = A.est.ultimoCheck; A.tmp.items = {}; if (uc) { A.tmp.ksv = uc.km_service ?? ''; A.tmp.kps = uc.km_proximo_service ?? ''; A.tmp.tlab = uc.turno_laboral || ''; } renderChofer(); },
  volverCheck: () => { guardarCampos(); A.pant = 'check'; renderChofer(); window.scrollTo(0, 0); },
  checkOk: () => {
    guardarCampos(); const it = A.tmp.items || {}, falta = CHECK_ITEMS.filter(([k]) => typeof it[k] !== 'boolean'), obs = (A.tmp.obs || '').trim();
    if (falta.length) { toast(`Falta${falta.length > 1 ? 'n' : ''} ${falta.length} punto${falta.length > 1 ? 's' : ''} por revisar: ${falta[0][1]}${falta.length > 1 ? '…' : ''}`, 5000); const b = document.querySelector(`[data-ck="${falta[0][0]}"]`); if (b) b.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
    if (Object.values(it).some(x => x === false) && !obs) { toast('Contá en observaciones qué es lo que no cumple.', 5000); $('#obs') && $('#obs').focus(); return; }
    if (/^Otro/.test(A.tmp.tlab || '') && !obs) { toast('Aclará el turno laboral en observaciones.', 5000); $('#obs') && $('#obs').focus(); return; }
    A.pant = 'tIni'; renderChofer(); window.scrollTo(0, 0);
  },
  nov: () => irA('nov'),
  marca: () => { irA('marca'); catalogoFresco(); },
  nuevo: () => { irA('nuevo'); catalogoFresco(); A.db.frecuentes(A.vid).then(f => { A.frec = f; if (A.pant === 'nuevo' && !A.tmp.rbus) { guardarCampos(); renderChofer(); } }).catch(e => console.warn(e)); },
  uIni: () => irA('uIni'), uFin: () => irA('uFin'),
  rIni: () => { irA('rIni'); A.tmp.rveh = A.vid; A.tmp.rldo = V(A.vid).chofer_nombre || ''; renderChofer(); },
  rFin: d => { irA('rFin'); A.tmp.rid = d.id; renderChofer(); },
  iniciarRelevo: () => ocupado(async () => {
    guardarCampos(); const lte = (A.tmp.rlte || '').trim().replace(/\s+/g, ' '), ldo = (A.tmp.rldo || '').trim().replace(/\s+/g, ' '), odo = A.tmp.rodo === '' || A.tmp.rodo == null ? null : parseInt(A.tmp.rodo, 10);
    if (lte.split(' ').length < 2) { $('#rlte') && $('#rlte').focus(); throw new Error('Escribí nombre y apellido del chofer que maneja.'); }
    if (ldo.split(' ').length < 2) { $('#rldo') && $('#rldo').focus(); throw new Error('Escribí nombre y apellido del chofer relevado.'); }
    if (normNom(lte) === normNom(ldo)) throw new Error('El chofer que maneja y el relevado tienen que ser personas distintas.');
    if (!A.tmp.rmot) throw new Error('Elegí el motivo del relevo.');
    if (odo != null && !(odo >= 0)) throw new Error('Revisá el kilometraje.');
    const g = await ubicAhora(), busca = n => (choferesFlota().find(x => normNom(x.nombre) === normNom(n)) || {}).vid || null, rvid = A.tmp.rveh || A.vid;
    if (!A.cat.vehiculos.some(x => x.id === rvid && x.activo !== false)) throw new Error('Elegí el vehículo que se usa.');
    await A.db.iniciarRelevo({ vehiculo_id: rvid, chofer_id: A.perfil.id, relevante_nombre: lte, relevante_vehiculo_id: busca(lte), relevado_nombre: ldo, relevado_vehiculo_id: busca(ldo), motivo: A.tmp.rmot, observaciones: (A.tmp.robs || '').trim(), odo_ini: odo, lat_ini: g && g.lat, lng_ini: g && g.lng });
    okChofer('Relevo iniciado', `${V(rvid).patente} · ${lte} reemplaza a ${ldo} · ${fHora(new Date())}`);
  }, 'Guardando…'),
  terminarRelevo: () => ocupado(async () => {
    guardarCampos(); const rv = relevoElegido(); if (!rv) throw new Error('No hay un relevo en curso.');
    const odo = A.tmp.rodof === '' || A.tmp.rodof == null ? null : parseInt(A.tmp.rodof, 10);
    if (odo != null && rv.odo_ini != null && odo < rv.odo_ini) throw new Error(`El kilometraje no puede ser menor al del inicio (${nf(rv.odo_ini)}).`);
    const g = await ubicAhora();
    await A.db.terminarRelevo(rv.id, { odo_fin: odo, observaciones: (A.tmp.robsf ?? rv.observaciones ?? '').trim(), lat_fin: g && g.lat, lng_fin: g && g.lng });
    okChofer('Relevo terminado', `${rv.relevante_nombre} · ${fHora(rv.inicio)} a ${fHora(new Date())}`);
  }, 'Guardando…'),
  aIni: async () => { irA('aIni'); try { A.clientesAd = await A.db.clientesAdicionales(); if (A.pant === 'aIni') { guardarCampos(); renderChofer(); } } catch (e) { console.warn(e); } },
  aFin: () => irA('aFin'),
  charlas: () => { irA('charlas'); recargarChofer(); },
  asis: d => { irA('asis'); A.tmp.cid = d.cid; renderChofer(); },
  asistir: () => ocupado(async () => {
    const c = A.mc.charlas.find(x => x.id === A.tmp.cid); if (!c) throw new Error('La charla ya no está disponible.');
    if (!A.tmp.fas) throw new Error('Sacá una foto en la charla para registrar la asistencia.');
    const g = await ubicAhora(), foto = await subirTmpFoto('charla', 'fas');
    await A.db.asistir({ charla_id: c.id, vehiculo_id: A.vid, chofer_id: A.perfil.id, foto, lat: g && g.lat, lng: g && g.lng });
    A.mc = await A.db.misCharlas(A.vid);
    okChofer('Asistencia registrada', c.tema + ' · ' + fHora(new Date()));
  }, 'Registrando…'),
  iniciarAdicional: () => ocupado(async () => {
    guardarCampos(); const tu = A.est.turno, cli = (A.tmp.acli || '').trim(), ori = (A.tmp.aori || '').trim(), des = (A.tmp.ades || '').trim(), o = parseInt(A.tmp.aodo, 10);
    if (!cli) { $('#acli') && $('#acli').focus(); throw new Error('Escribí para qué cliente es el viaje.'); }
    if (!ori || !des) throw new Error('Completá el origen y el destino.');
    if (!(o >= 0)) { $('#aodo') && $('#aodo').focus(); throw new Error('Ingresá el kilometraje del tablero.'); }
    if (o < tu.odo_ini) throw new Error(`El kilometraje no puede ser menor al del inicio del turno (${nf(tu.odo_ini)}).`);
    const pas = (A.tmp.apas || '').split('\n').map(x => x.trim()).filter(Boolean), g = await ubicAhora();
    const x = await A.db.iniciarAdicional({ vehiculo_id: A.vid, chofer_id: A.perfil.id, cliente: cli, origen: ori, destino: des, pasajeros: pas, odo_ini: o, lat_ini: g && g.lat, lng_ini: g && g.lng });
    A.tmp = {}; A.pant = 'home'; await recargarChofer(); toast(`Viaje adicional N° ${x.numero} iniciado a las ${fHora(new Date())}.`);
  }, 'Iniciando viaje…'),
  finalizarAdicional: () => ocupado(async () => {
    guardarCampos(); const ad = A.est.adicional, o = parseInt(A.tmp.aodo, 10);
    if (!(o >= ad.odo_ini)) throw new Error(`El kilometraje tiene que ser igual o mayor a ${nf(ad.odo_ini)}.`);
    if (o - ad.odo_ini > 1000 && A.tmp.okAdKm !== o) { A.tmp.okAdKm = o; throw new Error(`Son ${nf(o - ad.odo_ini)} km. Revisá el número; si está bien, tocá "Finalizar" otra vez.`); }
    const g = await ubicAhora(), foto = await subirTmpFoto('adicional', 'fad');
    await A.db.finalizarAdicional(ad.id, { fin: new Date().toISOString(), odo_fin: o, observaciones: (A.tmp.aobs || '').trim(), fotos: foto ? [foto] : [], lat_fin: g && g.lat, lng_fin: g && g.lng });
    okChofer('Viaje adicional finalizado', `N° ${ad.numero} · ${ad.cliente} · ${nf(o - ad.odo_ini)} km`);
  }),
  iniciarUso: () => ocupado(async () => {
    guardarCampos(); const o = parseInt(A.tmp.uodo, 10), u = ultimoReg(A.est), det = (A.tmp.udet || '').trim();
    if (!A.tmp.um) throw new Error('Elegí para qué usás el vehículo.');
    if (A.tmp.um === 'otro' && !det) { $('#udet') && $('#udet').focus(); throw new Error('Contá el motivo en el detalle.'); }
    if (!(o >= 0)) { $('#uodo') && $('#uodo').focus(); throw new Error('Ingresá el kilometraje del tablero.'); }
    if (u && o < u.odo && A.tmp.okMenorU !== o) { A.tmp.okMenorU = o; throw new Error(`Es menor al último registrado (${nf(u.odo)}). Si el tablero marca ${nf(o)}, tocá "Empezar" otra vez: se guarda y administración lo revisa.`); }
    if (u && o - u.odo > 300 && A.tmp.okGapU !== o) { A.tmp.okGapU = o; throw new Error(`Son ${nf(o - u.odo)} km más que el último registro (${nf(u.odo)}). Revisá el número; si está bien, tocá "Empezar" otra vez.`); }
    const g = await ubicAhora(), foto = await subirTmpFoto('fuera-inicio', 'fuso');
    await A.db.iniciarUso({ vehiculo_id: A.vid, chofer_id: A.perfil.id, odo_ini: o, motivo: A.tmp.um, detalle: det, fotos: foto ? [foto] : [], lat_ini: g && g.lat, lng_ini: g && g.lng });
    await iniciarUbicacion(true);
    okChofer('Uso fuera de turno iniciado', usoMotivo(A.tmp.um) + ' · ' + fHora(new Date()) + ' · ' + nf(o) + ' km');
  }, 'Guardando…'),
  terminarUso: () => ocupado(async () => {
    const us = A.est.uso, o = parseInt($('#uodo').value, 10);
    if (!(o >= us.odo_ini)) throw new Error(`El kilometraje tiene que ser igual o mayor a ${nf(us.odo_ini)}.`);
    if (o - us.odo_ini > 500 && A.tmp.okUsoKm !== o) { A.tmp.okUsoKm = o; throw new Error(`Son ${nf(o - us.odo_ini)} km. Revisá el número; si está bien, tocá "Terminar" otra vez.`); }
    const g = await ubicAhora(), foto = await subirTmpFoto('fuera-fin', 'fuso');
    await A.db.terminarUso(us.id, { fin: new Date().toISOString(), odo_fin: o, lat_fin: g && g.lat, lng_fin: g && g.lng, fotos: [...(us.fotos || []), ...(foto ? [foto] : [])] });
    detenerUbicacion();
    okChofer('Uso fuera de turno terminado', `${fHora(us.inicio)} a ${fHora(new Date())} · ${nf(o - us.odo_ini)} km`);
  }),
  guardarNov: () => ocupado(async () => {
    guardarCampos(); const desc = (A.tmp.ndesc || '').trim(), odo = parseInt(A.tmp.nodo, 10), em = A.tmp.emer === true;
    if (!A.tmp.nt) throw new Error('Elegí qué pasó.');
    if (typeof A.tmp.emer !== 'boolean') throw new Error('Indicá si es una emergencia.');
    if (desc.length < 5) { $('#ndesc') && $('#ndesc').focus(); throw new Error('Contá brevemente qué pasó.'); }
    const g = await ubicAhora(), fotos = [];
    for (const k of ['fn1', 'fn2', 'fn3']) { const f = await subirTmpFoto('novedad', k); if (f) fotos.push(f); }
    await A.db.novedad({ vehiculo_id: A.vid, chofer_id: A.perfil.id, tipo: A.tmp.nt, emergencia: em, descripcion: desc, odometro: odo >= 0 ? odo : null, fotos, lat: g && g.lat, lng: g && g.lng });
    okChofer(em ? 'Emergencia enviada a administración' : 'Novedad registrada', novTipo(A.tmp.nt) + ' · ' + fHora(new Date()));
  }, 'Enviando…'),
  tIni: () => irA('check'), tFin: () => irA('tFin'), fin: () => irA('fin'), comb: () => irA('comb'),
  abrirTurno: () => ocupado(async () => {
    const o = parseInt($('#odo').value, 10), u = ultimoReg(A.est);
    if (!(o >= 0)) throw new Error('Ingresá el kilometraje del tablero.');
    if (u && o < u.odo && A.tmp.okMenor !== o) { A.tmp.okMenor = o; throw new Error(`Es menor al ${u.txt} (${nf(u.odo)}). Si el tablero marca ${nf(o)}, tocá "Iniciar turno" otra vez: se guarda y administración lo revisa.`); }
    if (u && o - u.odo > 300 && A.tmp.okGap !== o) { A.tmp.okGap = o; throw new Error(`Son ${nf(o - u.odo)} km más que en el ${u.txt} (${nf(u.odo)}). Revisá el número; si está bien, tocá "Iniciar turno" otra vez.`); }
    if (!A.tmp.items || CHECK_ITEMS.some(([k]) => typeof A.tmp.items[k] !== 'boolean')) { A.pant = 'check'; renderChofer(); throw new Error('Primero completá el check pre-uso.'); }
    const g = await ubicAhora(), foto = await subirTmpFoto('tablero-inicio'), fotoCheck = await subirTmpFoto('check', 'fotoCheck');
    const check = { turno_laboral: A.tmp.tlab || '', km_service: A.tmp.ksv || '', km_proximo_service: A.tmp.kps || '', observaciones: (A.tmp.obs || '').trim(), items: A.tmp.items, foto: fotoCheck || '' };
    await A.db.abrirTurno({ vehiculo_id: A.vid, chofer_id: A.perfil.id, odo_ini: o, foto_ini: foto, lat_ini: g && g.lat, lng_ini: g && g.lng, check });
    await iniciarUbicacion(true);
    okChofer('Turno iniciado', 'Hora ' + fHora(new Date()) + ' · odómetro ' + nf(o) + ' km');
  }),
  cerrarTurno: () => ocupado(async () => {
    const tu = A.est.turno, o = parseInt($('#odo').value, 10);
    if (!(o >= tu.odo_ini)) throw new Error(`El kilometraje tiene que ser igual o mayor a ${nf(tu.odo_ini)}.`);
    const maxAd = Math.max(-1, ...(A.est.hoy.adicionales || []).filter(x => x.turno_id === tu.id && x.odo_fin != null).map(x => x.odo_fin));
    if (maxAd >= 0 && o < maxAd) throw new Error(`El kilometraje no puede ser menor al del último viaje adicional (${nf(maxAd)}).`);
    if (o - tu.odo_ini > 1500) throw new Error('Revisá el kilometraje: son más de 1.500 km en un turno.');
    const g = await ubicAhora(), foto = await subirTmpFoto('tablero-cierre');
    await A.db.cerrarTurno(tu.id, { fin: new Date().toISOString(), odo_fin: o, foto_fin: foto, lat_fin: g && g.lat, lng_fin: g && g.lng });
    detenerUbicacion();
    okChofer('Turno cerrado', `${fHora(tu.inicio)} a ${fHora(new Date())} · ${nf(o - tu.odo_ini)} km recorridos`);
  }),
  libre: () => { guardarCampos(); A.tmp.libre = true; A.tmp.rec = null; renderChofer(); },
  lista: () => { guardarCampos(); A.tmp.libre = false; renderChofer(); },
  cambiarRec: () => { guardarCampos(); A.tmp.rec = null; renderChofer(); },
  iniciarVale: () => ocupado(async () => {
    guardarCampos(); const tu = A.est.turno, pas = (A.tmp.pas || '').split('\n').map(s => s.trim()).filter(Boolean);
    let o;
    if (A.tmp.libre) {
      const ori = (A.tmp.lori || '').trim(), des = (A.tmp.ldes || '').trim();
      if (!ori || !des) throw new Error('Escribí desde dónde salís y a dónde vas.');
      const km = kmTramo(A.tmp.lkm), empresa = empresaElegida('lemp');
      o = { recorrido_id: null, descripcion: `${ori.toUpperCase()} → ${des.toUpperCase()}`, tipo: 'km', km, tramo_libre: true, empresa };
    } else { const r = R(A.tmp.rec); if (!r) throw new Error('Elegí un recorrido.'); o = { recorrido_id: r.id, descripcion: recNombre(r), tipo: r.tipo, km: r.km, empresa: r.empresa || '' }; }
    const g = await ubicAhora();
    await A.db.iniciarVale({ turno_id: tu.id, vehiculo_id: A.vid, chofer_id: A.perfil.id, ...o, pasajeros: pas, lat_ini: g && g.lat, lng_ini: g && g.lng });
    A.tmp = {}; A.pant = 'home'; await recargarChofer(); toast('Viaje iniciado a las ' + fHora(new Date()) + '.');
  }, 'Iniciando viaje…'),
  finalizarVale: d => ocupado(async () => {
    const cu = A.est.vale, g = await ubicAhora(), foto = d.sin ? null : await subirTmpFoto('vale');
    await A.db.finalizarVale(cu.id, { fin: new Date().toISOString(), foto, lat_fin: g && g.lat, lng_fin: g && g.lng });
    okChofer(d.sin ? 'Vale guardado sin foto' : 'Vale guardado con foto', 'Vale N° ' + cu.id + ' · ' + fHora(new Date()));
  }),
  guardarComb: () => ocupado(async () => {
    const lt = parseFloat($('#clt').value), pl = parseFloat($('#cpl').value), odo = parseInt($('#codo').value, 10);
    if (!(lt > 0)) throw new Error('Completá los litros cargados.');
    if (!(pl > 0)) throw new Error('Completá el precio por litro.');
    if (pl < 100) throw new Error('Escribí el precio por litro sin puntos. Por ejemplo: 2695.');
    if (pl >= 10000) throw new Error('Eso parece el total del ticket. Escribí el precio por litro que marca el surtidor.');
    if (lt > 400) throw new Error('Revisá los litros: son más de 400.');
    const g = await ubicAhora(), foto = await subirTmpFoto('ticket');
    await A.db.cargar({ vehiculo_id: A.vid, chofer_id: A.perfil.id, estacion: $('#cest').value.trim(), litros: lt, precio_litro: pl, importe: Math.round(lt * pl * 100) / 100, odometro: odo >= 0 ? odo : null, foto, lat: g && g.lat, lng: g && g.lng });
    okChofer('Carga de combustible guardada', `${nf(lt, 2)} L × $ ${nf(pl, 2)} = $ ${nf(lt * pl, 2)}`);
  }),
};

document.addEventListener('click', e => {
  const c = e.target.closest('[data-cerrar]'); if (c) { cerrarModal(); return; }
  const ck = e.target.closest('[data-ck]');
  if (ck && $('#pbody')) { e.preventDefault(); (A.tmp.items = A.tmp.items || {})[ck.dataset.ck] = ck.dataset.v === '1'; ck.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === ck))); return; }
  const ro = e.target.closest('[data-ro]');
  if (ro && A.pant === 'nuevo') { e.preventDefault(); guardarCampos(); A.tmp.ro = A.tmp.ro === ro.dataset.ro ? null : ro.dataset.ro; renderChofer(); return; }
  const cvm = e.target.closest('[data-cvm]'), cvh = e.target.closest('[data-cvh]');
  if ((cvm || cvh) && $('#pbody') && A.pant === 'cvIni') { e.preventDefault(); guardarCampos(); if (cvm) A.tmp.cvmot = cvm.dataset.cvm; else A.tmp.cvhasta = cvh.dataset.cvh; renderChofer(); return; }
  const rp = e.target.closest('[data-rp]');
  if (rp && $('#pbody') && A.pant === 'rIni') { e.preventDefault(); guardarCampos(); A.tmp[rp.dataset.rp] = rp.dataset.n; renderChofer(); return; }
  const rm = e.target.closest('[data-rm]');
  if (rm && $('#pbody') && A.pant === 'rIni') { e.preventDefault(); guardarCampos(); A.tmp.rmot = rm.dataset.rm; renderChofer(); return; }
  const um = e.target.closest('[data-um]');
  if (um && $('#pbody') && A.pant === 'uIni') { e.preventDefault(); guardarCampos(); A.tmp.um = um.dataset.um; renderChofer(); return; }
  const nt = e.target.closest('[data-nt],[data-ne]');
  if (nt && $('#pbody') && A.pant === 'nov') { e.preventDefault(); guardarCampos(); if (nt.dataset.nt) A.tmp.nt = nt.dataset.nt; else A.tmp.emer = nt.dataset.ne === '1'; renderChofer(); return; }
  const b = e.target.closest('[data-ch],[data-rec],[data-marca]');
  if (!b || b.disabled || !$('#pbody')) return;
  e.preventDefault();
  if (b.dataset.rec) { guardarCampos(); A.tmp.rec = b.dataset.rec; renderChofer(); window.scrollTo(0, 0); return; }
  if (b.dataset.marca) {
    if (b.dataset.srv === 'libre') {
      guardarCampos(); const ori = (A.tmp.mori || '').trim(), des = (A.tmp.mdes || '').trim(), tipo = b.dataset.marca;
      if (!ori || !des) { toast('Escribí desde dónde y hasta dónde es el tramo.'); return; }
      let km, empresa; try { km = kmTramo(A.tmp.mkm); empresa = empresaElegida('memp'); } catch (err) { toast(err.message); return; }
      const tramo = `${ori.toUpperCase()} → ${des.toUpperCase()}`;
      ocupado(async () => { const g = await ubicAhora(); await A.db.marcar({ servicio_id: null, tramo, vehiculo_id: A.vid, chofer_id: A.perfil.id, tipo, km, empresa, lat: g && g.lat, lng: g && g.lng }); okChofer(tipo + ' registrado', tramo + ' · ' + fHora(new Date())); });
      return;
    }
    const s = A.cat.servicios.find(x => x.id === b.dataset.srv) || misServicios()[0]; if (!s) return;
    const tipo = b.dataset.marca, prev = (A.est.hoy.marcas || []).filter(m => m.servicio_id === s.id && m.tipo === tipo).pop(), clave = s.id + tipo;
    if (prev && tipo !== 'Extra' && A.tmp.okMarca !== clave) { A.tmp.okMarca = clave; toast(`Ya marcaste ${tipo.toLowerCase()} de "${s.empresa}" a las ${fHora(prev.hora)}. Si es otro, tocá ${tipo} de nuevo.`, 6000); return; }
    ocupado(async () => { const g = await ubicAhora(); await A.db.marcar({ servicio_id: s.id, vehiculo_id: A.vid, chofer_id: A.perfil.id, tipo, km: s.km_por_servicio, lat: g && g.lat, lng: g && g.lng }); okChofer(tipo + ' registrado', s.empresa + ' · ' + fHora(new Date())); });
    return;
  }
  const f = accChofer[b.dataset.ch]; if (f) f({ ...b.dataset });
});
document.addEventListener('input', e => {
  // Odómetro: hasta 6 números (999.999 km). Km de un tramo: hasta 4 números.
  const lim = e.target.hasAttribute && (e.target.hasAttribute('data-odo') ? 6 : e.target.hasAttribute('data-kmtramo') ? 4 : 0);
  if (lim) { const d = String(e.target.value).replace(/\D/g, '').slice(0, lim); if (e.target.value !== d) e.target.value = d; }
  if (e.target.id === 'odo' && A.pant === 'tFin') prevKm();
  if (e.target.id === 'rbus' && A.pant === 'nuevo') { guardarCampos(); renderChofer(); const i = $('#rbus'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
  if ((e.target.id === 'clt' || e.target.id === 'cpl') && A.pant === 'comb') { A.tmp[e.target.id] = e.target.value; const el = $('#ctot'), t = totalComb(); if (el) { el.textContent = t; el.hidden = !t; } }
  if (e.target.id === 'aodo' && A.pant === 'aFin' && A.est.adicional) { const k = parseInt(e.target.value, 10) - A.est.adicional.odo_ini, el = $('#akm'); if (el) el.textContent = k >= 0 ? `Recorriste ${nf(k)} km en este viaje.` : ''; }
  if (e.target.id === 'uodo' && A.pant === 'uFin' && A.est.uso) { const k = parseInt(e.target.value, 10) - A.est.uso.odo_ini, el = $('#ukm'); if (el) el.textContent = k >= 0 ? `Recorriste ${nf(k)} km fuera de turno.` : ''; }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'cvveh' && $('#pbody') && A.pant === 'cvIni') { guardarCampos(); renderChofer(); return; }
  if ((t.id === 'lemp' || t.id === 'memp') && $('#pbody')) { guardarCampos(); renderChofer(); const o = $('#' + t.id + 'o'); if (o) o.focus(); return; }
  if (t.id === 'rveh' && $('#pbody') && A.pant === 'rIni') {
    const antes = V(A.tmp.rveh || A.vid).chofer_nombre || ''; guardarCampos();
    if (!A.tmp.rldo || normNom(A.tmp.rldo) === normNom(antes)) A.tmp.rldo = V(t.value).chofer_nombre || '';
    A.tmp.rveh = t.value; renderChofer(); return;
  }
  if (t.type === 'file' && t.dataset.key && t.files && t.files[0]) {
    guardarCampos();
    try { cargando(true, 'Procesando foto…'); A.tmp[t.dataset.key] = await leerFoto(t.files[0]); } catch (err) { toast(err.message); } finally { cargando(false); }
    if ($('#pbody')) renderChofer();
  }
});
$('#modal') && $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') cerrarModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') cerrarModal(); });
document.addEventListener('visibilitychange', () => { if (document.hidden || !A.perfil || A.perfil.rol !== 'chofer') return; if (Date.now() - (A.catHora || 0) > 60e3) refrescarCatalogo().then(() => { if (['home', 'nuevo', 'marca'].includes(A.pant)) { guardarCampos(); renderChofer(); } }).catch(e => console.warn(e)); if (A.pant === 'home') recargarChofer(); });

/* Botón "atrás" de Android: cierra ventanas o vuelve al inicio antes de salir de la app. */
window.gtAtras = function () {
  if (!$('#modal').hidden) { cerrarModal(); return true; }
  if ($('#pbody') && A.pant === 'tIni') { accChofer.volverCheck(); return true; }
  if ($('#pbody') && A.pant !== 'home') { irA('home'); return true; }
  return false;
};
