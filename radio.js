/* GT Flota · Radio (estilo HandyRadio)
   Un solo canal, "GT Flota", para los choferes (con su patente y PIN) y administración.
   - Se toca el botón una vez para hablar (verde, graba) y otra vez para enviar (vuelve a rojo).
   - Habla uno por vez: mientras alguien graba, a los demás les aparece OCUPADO con su nombre.
   - Cada mensaje dura como máximo 60 s. Los mensajes que llegan se escuchan solos (se puede apagar).
   - Una barra chiquita abajo avisa en cualquier pantalla quién está hablando o qué se está escuchando. */
const GTRadio = (() => {
  const MAX = 60, R = { db: null, canal: null, mensajes: [], vistos: new Set(), grabando: null, enviando: false, cola: [], reproduciendo: false, sonando: null, conectado: false, tick: null, onAbrir: null, auto: true };
  try { R.auto = localStorage.getItem('gtflota-radio-auto') !== '0'; } catch (e) { }
  const yo = () => (A.perfil && A.perfil.id) || '';
  // Los choferes ven solo los 2 últimos mensajes (lo controla también el servidor); administración ve el historial
  const esAdmin = () => !!(A.perfil && A.perfil.rol === 'admin'), LIM = () => esAdmin() ? 50 : 2;
  const E = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const aviso = (t, ms) => { if (typeof toast === 'function') toast(t, ms || 4000); };
  const ocupado = () => { const c = R.canal; return !!(c && c.hablando_id && c.hablando_id !== yo() && Date.now() - new Date(c.desde) < 75000); };

  function mimeElegido() {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return '';
    for (const m of ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm']) if (MediaRecorder.isTypeSupported(m)) return m;
    return '';
  }
  const aBase64 = blob => new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => mal(new Error('No se pudo leer el audio.')); r.readAsDataURL(blob); });
  function vibrar(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } }

  // Pitidos tipo handy: al empezar a hablar, al enviar y al recibir
  let ctx = null;
  function pitido(tipo) {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const notas = { tx: [[880, 0, .07], [1320, .08, .09]], fin: [[1320, 0, .06], [880, .07, .09]], rx: [[660, 0, .05], [990, .06, .07]] }[tipo] || [];
      notas.forEach(([f, t, d]) => { const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + t; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(.18, t0 + .01); g.gain.linearRampToValueAtTime(0, t0 + d); o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + d + .02); });
    } catch (e) { }
  }

  /* ---------- conexión ---------- */
  async function iniciar() {
    if (!A.db || !A.perfil || R.db === A.db) return;
    R.db = A.db;
    try { const e = await A.db.radioEstado(); R.canal = e.canal; R.mensajes = (e.mensajes || []).slice(0, LIM()); (e.mensajes || []).forEach(m => R.vistos.add(m.id)); } catch (e) { console.warn('radio', e); }
    A.db.radioSuscribir(evento);
    clearInterval(R.tick); R.tick = setInterval(() => { barra(); if (R.grabando || ocupado()) pintarBoton(); }, 500);
    pintar(); barra();
  }
  function detener() {
    if (R.grabando) cancelar();
    pararAudio(); R.cola = [];
    try { R.db && R.db.radioDetener(); } catch (e) { }
    R.db = null; R.canal = null; R.mensajes = []; R.vistos.clear(); clearInterval(R.tick); barra();
  }
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !R.db) return;
    try { const e = await R.db.radioEstado(); R.canal = e.canal; (e.mensajes || []).forEach(m => R.vistos.add(m.id)); R.mensajes = (e.mensajes || []).slice(0, LIM()); pintar(); barra(); } catch (x) { }
  });
  function evento(tipo, x) {
    if (tipo === 'conexion') { R.conectado = x === 'SUBSCRIBED'; pintarEstado(); return; }
    if (tipo === 'canal') { const antes = R.canal && R.canal.hablando_id; R.canal = x; if (x.hablando_id && x.hablando_id !== yo() && x.hablando_id !== antes) vibrar(30); pintarBoton(); barra(); return; }
    if (tipo === 'mensaje') {
      if (!x || R.vistos.has(x.id)) return;
      R.vistos.add(x.id); R.mensajes.unshift(x); R.mensajes = R.mensajes.slice(0, LIM()); pintarLista();
      if (x.autor_id !== yo()) { vibrar([60, 40, 60]); if (R.auto) encolar(x); else aviso(`📻 Mensaje de ${x.autor_nombre}. Abrí la radio para escucharlo.`); }
    }
  }

  /* ---------- escuchar ---------- */
  function pararAudio() { if (R.sonando) { try { R.sonando.au.pause(); } catch (e) { } R.sonando = null; } barra(); pintarLista(); }
  async function reproducir(m) {
    const d = await R.db.radioAudio(m.id);
    if (!d) throw new Error('Ese mensaje ya no está disponible.');
    const au = new Audio(`data:${String(m.mime).split(';')[0]};base64,${d}`);
    R.sonando = { m, au }; barra(); pintarLista();
    try {
      await new Promise((ok, mal) => { au.onended = ok; au.onpause = ok; au.onerror = () => mal(new Error('No se pudo reproducir el mensaje.')); au.play().catch(mal); });
    } finally { if (R.sonando && R.sonando.au === au) R.sonando = null; barra(); pintarLista(); }
  }
  function encolar(m) { R.cola.push(m); if (!R.reproduciendo) siguiente(); }
  async function siguiente() {
    R.reproduciendo = true;
    while (R.cola.length) {
      const m = R.cola.shift(); if (R.grabando) continue;
      try { pitido('rx'); await reproducir(m); }
      catch (e) { aviso(e && e.name === 'NotAllowedError' ? 'Tocá la pantalla una vez para activar el sonido de la radio.' : (e.message || 'No se pudo reproducir.')); }
    }
    R.reproduciendo = false;
  }

  /* ---------- hablar ---------- */
  async function tocar() {
    if (R.enviando) return;
    if (R.grabando) return enviar();
    if (!R.db) return aviso('La radio no está conectada.');
    if (ocupado()) return aviso(`Está hablando ${R.canal.hablando_nombre}. Esperá a que termine.`);
    if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return aviso('Este dispositivo no permite grabar audio.', 5000);
    let st, c;
    try { st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { return aviso('Sin permiso del micrófono. Activalo para poder hablar por la radio.', 6000); }
    try { c = await R.db.radioTomar(); } catch (e) { st.getTracks().forEach(t => t.stop()); return aviso(typeof traducirError === 'function' ? traducirError(e) : e.message, 5000); }
    R.canal = c;
    if (!c || c.hablando_id !== yo()) { st.getTracks().forEach(t => t.stop()); pintarBoton(); barra(); return aviso(`Está hablando ${c ? c.hablando_nombre : 'otra persona'}.`); }
    pararAudio();
    const mime = mimeElegido();
    let rec;
    try { rec = new MediaRecorder(st, mime ? { mimeType: mime, audioBitsPerSecond: 24000 } : { audioBitsPerSecond: 24000 }); }
    catch (e) { st.getTracks().forEach(t => t.stop()); try { await R.db.radioSoltar(); } catch (x) { } return aviso('No se pudo empezar a grabar.'); }
    const g = R.grabando = { rec, st, partes: [], t0: Date.now(), mime: rec.mimeType || mime || 'audio/webm' };
    rec.ondataavailable = e => { if (e.data && e.data.size) g.partes.push(e.data); };
    rec.start(250); pitido('tx'); vibrar(40);
    g.tope = setTimeout(() => { if (R.grabando === g) enviar(); }, MAX * 1000);
    pintarBoton(); barra();
  }
  function cortar(g) {
    clearTimeout(g.tope);
    return new Promise(ok => {
      const fin = () => { g.st.getTracks().forEach(t => t.stop()); ok(new Blob(g.partes, { type: g.mime })); };
      if (g.rec.state === 'inactive') return fin();
      g.rec.onstop = fin; try { g.rec.stop(); } catch (e) { fin(); }
    });
  }
  async function enviar() {
    const g = R.grabando; if (!g) return;
    R.grabando = null; R.enviando = true; pintarBoton(); barra();
    const dur = Math.min(MAX, (Date.now() - g.t0) / 1000);
    try {
      const blob = await cortar(g);
      if (dur < .6 || !blob.size) { await R.db.radioSoltar(); aviso('El mensaje fue muy corto y no se envió.'); return; }
      await R.db.radioEnviar(await aBase64(blob), g.mime, Math.round(dur * 10) / 10);
      pitido('fin'); vibrar(30);
    } catch (e) {
      try { await R.db.radioSoltar(); } catch (x) { }
      aviso('No se pudo enviar el mensaje: ' + (typeof traducirError === 'function' ? traducirError(e) : e.message), 6000);
    } finally { R.enviando = false; pintarBoton(); barra(); }
  }
  async function cancelar() {
    const g = R.grabando; if (!g) return;
    R.grabando = null; await cortar(g);
    try { await R.db.radioSoltar(); } catch (e) { }
    pintarBoton(); barra(); aviso('Mensaje cancelado.');
  }

  /* ---------- pantalla ---------- */
  const MIC = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
  function html() {
    return `<div class="radio" id="rdBox">
      <div class="radio-top"><div><div class="small muted">Canal</div><strong class="radio-canal">GT Flota</strong></div><span class="radio-con" id="rdCon"></span></div>
      <button class="radio-btn" id="rdBtn" type="button"></button>
      <div class="radio-sub" id="rdSub"></div>
      <label class="radio-auto"><input type="checkbox" id="rdAuto"${R.auto ? ' checked' : ''}> Escuchar los mensajes automáticamente</label>
      <h3 style="margin:18px 0 8px">${esAdmin() ? 'Historial de mensajes' : 'Últimos 2 mensajes'}</h3><div id="rdLista" class="radio-lista${esAdmin() ? ' admin' : ''}"></div>
      <p class="small muted">Tocá el botón para hablar y tocalo otra vez para enviar. Habla uno por vez; cada mensaje dura hasta 60 segundos. Para escuchar la radio, dejá la app abierta.</p>
    </div>`;
  }
  function montar() {
    const b = document.getElementById('rdBtn'); if (!b) return;
    b.onclick = () => { if (ctx && ctx.state === 'suspended') ctx.resume(); tocar(); };
    document.getElementById('rdAuto').onchange = e => { R.auto = e.target.checked; try { localStorage.setItem('gtflota-radio-auto', R.auto ? '1' : '0'); } catch (x) { } };
    document.getElementById('rdLista').onclick = e => {
      const p = e.target.closest('[data-rplay]'); if (!p) return;
      const m = R.mensajes.find(x => String(x.id) === p.dataset.rplay); if (!m) return;
      if (R.sonando && R.sonando.m.id === m.id) return pararAudio();
      pararAudio(); reproducir(m).catch(x => aviso(x.message || 'No se pudo reproducir.'));
    };
    const c = document.getElementById('rdCancelar'); if (c) c.onclick = cancelar;
    iniciar(); pintar();
  }
  function pintar() { pintarEstado(); pintarBoton(); pintarLista(); }
  function pintarEstado() { const e = document.getElementById('rdCon'); if (e) { e.className = 'radio-con' + (R.conectado ? ' on' : ''); e.textContent = R.conectado ? 'Conectada' : 'Conectando…'; } }
  function pintarBoton() {
    const b = document.getElementById('rdBtn'), s = document.getElementById('rdSub'); if (!b) return;
    let cls, txt, sub;
    if (R.enviando) { cls = 'env'; txt = 'Enviando…'; sub = ''; }
    else if (R.grabando) { const t = (Date.now() - R.grabando.t0) / 1000; cls = 'tx'; txt = 'Hablando ' + mmss(t); sub = `Tocá para enviar · quedan ${mmss(MAX - t)} · <a href="#" id="rdCancelar">cancelar</a>`; }
    else if (ocupado()) { cls = 'ocu'; txt = 'OCUPADO'; sub = `Está hablando <strong>${E(R.canal.hablando_nombre)}</strong>${R.canal.hablando_patente ? ' · ' + E(R.canal.hablando_patente) : ''}`; }
    else { cls = 'libre'; txt = 'Tocá para hablar'; sub = 'Canal libre'; }
    b.className = 'radio-btn ' + cls; b.disabled = R.enviando || cls === 'ocu';
    b.innerHTML = `${MIC}<span>${txt}</span>`;
    if (s && s.dataset.v !== sub) { s.dataset.v = sub; s.innerHTML = sub; const c = document.getElementById('rdCancelar'); if (c) c.onclick = ev => { ev.preventDefault(); cancelar(); }; }
  }
  function pintarLista() {
    const l = document.getElementById('rdLista'); if (!l) return;
    const hoy = new Date().toDateString();
    l.innerHTML = R.mensajes.slice(0, LIM()).map(m => { const son = R.sonando && R.sonando.m.id === m.id, d = new Date(m.creado);
      return `<div class="radio-msg${son ? ' son' : ''}${m.autor_id === yo() ? ' mio' : ''}"><button class="radio-play" data-rplay="${E(m.id)}" aria-label="${son ? 'Detener' : 'Escuchar'}">${son ? '■' : '▶'}</button><div><strong>${E(m.autor_id === yo() ? 'Vos' : m.autor_nombre)}</strong>${m.patente ? ` <span class="small muted">${E(m.patente)}</span>` : ''}<div class="small muted">${d.toDateString() === hoy ? '' : (typeof fFecha === 'function' ? fFecha(d) : d.toLocaleDateString('es-AR')) + ' '}${typeof fHora === 'function' ? fHora(d) : String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')} · ${mmss(m.duracion)}</div></div></div>`; }).join('') || '<p class="small muted">Todavía no hay mensajes en el canal.</p>';
  }
  // Barra chiquita, visible en cualquier pantalla
  function barra() {
    let b = document.getElementById('radioBar');
    let html = '', cls = '';
    if (R.db) {
      if (R.grabando) { cls = 'tx'; html = `<b>●</b> Hablando por la radio · ${mmss((Date.now() - R.grabando.t0) / 1000)} <button data-rb="enviar">Enviar</button>`; }
      else if (R.enviando) { cls = 'tx'; html = 'Enviando mensaje…'; }
      else if (R.sonando) { cls = 'rx'; html = `📻 <b>${E(R.sonando.m.autor_nombre)}</b>${R.sonando.m.patente ? ' · ' + E(R.sonando.m.patente) : ''} <button data-rb="parar">■</button>`; }
      else if (ocupado()) { cls = 'ocu'; html = `📻 Hablando: <b>${E(R.canal.hablando_nombre)}</b>${R.canal.hablando_patente ? ' · ' + E(R.canal.hablando_patente) : ''}`; }
    }
    if (!html || document.getElementById('rdBox')) { if (b) b.remove(); return; }
    if (!b) {
      b = document.createElement('div'); b.id = 'radioBar'; document.body.appendChild(b);
      b.onclick = e => { const x = e.target.closest('[data-rb]'); if (x) { e.stopPropagation(); x.dataset.rb === 'enviar' ? enviar() : pararAudio(); return; } if (R.onAbrir) R.onAbrir(); };
    }
    b.className = cls; if (b.dataset.v !== html) { b.dataset.v = html; b.innerHTML = html; }
  }

  return { iniciar, detener, html, montar, pintar, set onAbrir(f) { R.onAbrir = f; }, get estado() { return R; } };
})();
