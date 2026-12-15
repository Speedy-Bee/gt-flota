/* GT Flota · animación de inicio
   De noche, una combi con el logo de GT cruza la ruta de izquierda a derecha. Sus faros iluminan el logo,
   que queda encendido cuando la combi se va; después aparece "GT FLOTA".
   Dura unos 3,5 s; se saltea tocando la pantalla. En la app se ve en cada inicio; en la web, una vez por sesión.
   Con "reducir movimiento" activado muestra el logo fijo. Para revisar un cuadro: GTIntro.cuadro(1.5) */
(function () {
  const NAR = '#ff6600', GRIS = '#eceef1', OSC = '#2b2c2f';
  const enApp = !!(window.GT && window.GT.version);
  const ov = document.getElementById('intro');
  if (!ov) return;
  let vista = false; try { vista = sessionStorage.getItem('gtflota-intro') === '1'; } catch (e) { }
  const forzar = /[?&#]intro\b/.test(location.href);
  // no se muestra si ya se vio en esta sesión (web) ni en las pruebas automáticas, salvo con ?intro
  if (!forzar && ((!enApp && vista) || navigator.webdriver)) { ov.remove(); return; }
  try { sessionStorage.setItem('gtflota-intro', '1'); } catch (e) { }
  const reducido = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const cv = ov.querySelector('canvas'), cx = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1, t0 = 0, raf = 0, fin = false, pausado = false;
  let logo = null, cam = null, ruta = 0, estrellas = [], postes = [];
  // entra: la combi aparece · sale: termina de cruzar · solido: el logo queda entero
  const T = { entra: .15, sale: 2.35, solido: 2.3, texto: 2.7, salida: 3.45, total: 3.9 };
  const cl = x => Math.max(0, Math.min(1, x));
  const eo = x => 1 - Math.pow(1 - x, 3);
  const lerp = (a, b, u) => a + (b - a) * u;

  // Logo en unidades propias: dos chevrones (46 x 64) y "GT"
  const CHEV = 'M0 0h20l26 32-26 32H0l26-32z';
  const LOGO_W = 206, LOGO_H = 64;
  const FUENTE = "'GT Archivo','Archivo Black','Arial Black',sans-serif";

  // Combi en unidades propias (de costado, mirando a la derecha): 0 = paragolpes trasero, y negativa hacia arriba
  const CAM_L = 72, CAM_H = 31;

  function medir() {
    DPR = Math.min(window.devicePixelRatio || 1, 2.5); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }

  function dibujarLogo(c, alfa, colorGT) {
    c.save(); c.globalAlpha = alfa;
    const p = new Path2D(CHEV);
    c.fillStyle = NAR; c.fill(p); c.translate(30, 0); c.fill(p); c.translate(-30, 0);
    c.fillStyle = colorGT || GRIS; c.font = '64px ' + FUENTE; c.textBaseline = 'alphabetic';
    c.fillText('GT', 84, 58);
    c.restore();
  }

  function armar() {
    const esc = Math.min(W * .78, 640, H * .34 * LOGO_W / LOGO_H) / LOGO_W;
    logo = { esc, w: LOGO_W * esc, h: LOGO_H * esc, x: (W - LOGO_W * esc) / 2, y: H * .36 - LOGO_H * esc / 2 };
    ruta = Math.max(logo.y + logo.h + 110, H * .7);                 // línea de apoyo de las ruedas
    const s = Math.min(W * .5 / CAM_L, H * .14 / CAM_H, 6.2);
    cam = { s, L: CAM_L * s };
    // cielo y postes fijos (pseudoazar estable para que no "salten" al redimensionar)
    let sem = 7; const r = () => (sem = (sem * 16807) % 2147483647) / 2147483647;
    estrellas = Array.from({ length: Math.round(W * H / 9000) }, () => ({ x: r() * W, y: r() * (ruta - 60), a: .15 + r() * .5, z: .6 + r() * 1.2 }));
    const sep = Math.max(110, W / 7); postes = []; for (let x = r() * sep; x < W + sep; x += sep) postes.push(x);
  }

  function fondo(c, t) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#07090c'); g.addColorStop(.55, '#141820'); g.addColorStop(1, '#0a0c0f');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // estrellas que titilan
    c.fillStyle = '#fff';
    estrellas.forEach((e, i) => { c.globalAlpha = e.a * (.75 + .25 * Math.sin(t * 3 + i)); c.fillRect(e.x, e.y, e.z, e.z); });
    c.globalAlpha = 1;
    // resplandor naranja en el horizonte
    const hz = ruta - 18, gh = c.createRadialGradient(W / 2, hz, 0, W / 2, hz, W * .7);
    gh.addColorStop(0, 'rgba(255,102,0,.10)'); gh.addColorStop(1, 'rgba(255,102,0,0)');
    c.fillStyle = gh; c.fillRect(0, 0, W, H);
    // ruta: asfalto, banquinas y línea central
    const rt = ruta - cam.s * 9, rb = ruta + cam.s * 7;
    c.fillStyle = '#16191e'; c.fillRect(0, rt, W, rb - rt);
    c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(0, rt, W, 1.5); c.fillRect(0, rb - 1.5, W, 1.5);
    c.save(); c.strokeStyle = 'rgba(255,214,120,.45)'; c.lineWidth = Math.max(1.5, cam.s * .7); c.setLineDash([cam.s * 9, cam.s * 9]);
    c.beginPath(); c.moveTo(0, (rt + ruta) / 2 + cam.s); c.lineTo(W, (rt + ruta) / 2 + cam.s); c.stroke(); c.restore();
    c.fillStyle = '#0d0f12'; c.fillRect(0, rb, W, H - rb);
    // postes con reflectivo
    postes.forEach(x => {
      c.fillStyle = 'rgba(255,255,255,.10)'; c.fillRect(x, rt - cam.s * 7, Math.max(2, cam.s * .8), cam.s * 7);
      c.fillStyle = 'rgba(255,102,0,.55)'; c.fillRect(x, rt - cam.s * 6.2, Math.max(2, cam.s * .8), cam.s * 1.2);
    });
    return { rt, rb };
  }

  // Haz de los faros: un cono de luz cálida hacia adelante
  function haz(c, fx, fy, alfa) {
    if (alfa <= 0) return;
    const largo = Math.max(W * .55, 260), abre = largo * .42;
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = alfa;
    const g = c.createLinearGradient(fx, 0, fx + largo, 0);
    g.addColorStop(0, 'rgba(255,240,200,.5)'); g.addColorStop(.3, 'rgba(255,230,180,.16)'); g.addColorStop(.7, 'rgba(255,230,180,.04)'); g.addColorStop(1, 'rgba(255,230,180,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(fx, fy - cam.s * 1.2); c.lineTo(fx + largo, fy - abre); c.lineTo(fx + largo, fy + abre * .35); c.lineTo(fx, fy + cam.s * 1.2); c.closePath(); c.fill();
    const r = c.createRadialGradient(fx, fy, 0, fx, fy, cam.s * 9);
    r.addColorStop(0, 'rgba(255,250,225,.9)'); r.addColorStop(1, 'rgba(255,250,225,0)');
    c.fillStyle = r; c.fillRect(fx - cam.s * 9, fy - cam.s * 9, cam.s * 18, cam.s * 18);
    c.restore();
  }

  function rueda(c, x, giro) {
    const R = 4.6;
    c.fillStyle = '#08090b'; c.beginPath(); c.arc(x, -R, R + 1.1, Math.PI, 0); c.fill();     // pasarrueda
    c.fillStyle = '#0b0c0e'; c.beginPath(); c.arc(x, -R, R, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#8d939c'; c.beginPath(); c.arc(x, -R, R * .52, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#3a3e45'; c.lineWidth = .7;
    for (let k = 0; k < 3; k++) { const a = giro + k * Math.PI / 3; c.beginPath(); c.moveTo(x - Math.cos(a) * R * .5, -R - Math.sin(a) * R * .5); c.lineTo(x + Math.cos(a) * R * .5, -R + Math.sin(a) * R * .5); c.stroke(); }
  }

  // Dibuja la combi con el paragolpes trasero en (x, ruta)
  function camion(c, x, t, giro) {
    const s = cam.s, rebote = Math.sin(t * 30) * .22;
    c.save(); c.translate(x, ruta); c.scale(s, s);
    // sombra en el asfalto
    c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.ellipse(CAM_L / 2, .6, CAM_L * .52, 2, 0, 0, Math.PI * 2); c.fill();
    c.save(); c.translate(0, rebote);
    // carrocería
    c.fillStyle = GRIS; c.beginPath();
    c.moveTo(1, -6); c.lineTo(1, -28); c.quadraticCurveTo(1, -30.5, 3.5, -30.5); c.lineTo(51, -30.5);
    c.quadraticCurveTo(53.5, -30.5, 55, -28); c.lineTo(61, -17.5); c.lineTo(68.5, -15.8);
    c.quadraticCurveTo(71.5, -15, 71.5, -12.5); c.lineTo(71.5, -6); c.closePath(); c.fill();
    c.fillStyle = '#d4d7dc'; c.fillRect(1, -8.5, 70.5, 2.5);
    // ventanillas de pasajeros y del chofer
    c.fillStyle = '#1a2230'; c.beginPath(); c.roundRect(5, -27.5, 42, 7.5, 1); c.fill();
    c.fillStyle = GRIS; [17, 29, 39].forEach(k => c.fillRect(k, -27.5, 1.1, 7.5));
    c.fillStyle = '#1a2230'; c.beginPath(); c.moveTo(49.5, -27.5); c.lineTo(53.6, -27.5); c.lineTo(58.6, -19.5); c.lineTo(49.5, -19.5); c.closePath(); c.fill();
    c.fillStyle = 'rgba(160,200,255,.16)'; [8, 21, 32, 51].forEach(k => { c.beginPath(); c.moveTo(k + 2, -27.5); c.lineTo(k + 3.4, -27.5); c.lineTo(k + 1.4, -20); c.lineTo(k, -20); c.closePath(); c.fill(); });
    // puerta corrediza
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = .35; c.beginPath(); c.moveTo(30.5, -19); c.lineTo(30.5, -8.5); c.moveTo(48, -28); c.lineTo(48, -8.5); c.stroke();
    // logo, leyenda y franja naranja
    c.save(); c.translate(5, -18.6); c.scale(.125, .125); dibujarLogo(c, 1, OSC); c.restore();
    c.fillStyle = '#5b616b'; c.font = '600 2.3px Barlow, Arial, sans-serif'; c.fillText('GESTIÓN DE', 33, -15.2); c.fillText('TRANSPORTES', 33, -12.4);
    c.fillStyle = NAR; c.fillRect(1, -10.6, 70.5, 1.7);
    // faro, paragolpes y luz trasera
    c.fillStyle = '#fff6c2'; c.fillRect(70, -14.4, 1.5, 2.4);
    c.fillStyle = '#2a2d33'; c.fillRect(69.5, -8, 2.6, 2.6); c.fillRect(0, -8, 2.2, 2.6);
    c.fillStyle = '#ff2e2e'; c.fillRect(.4, -17, 1.2, 4.2);
    c.restore();
    // ruedas
    rueda(c, 13, giro); rueda(c, 58, giro);
    c.restore();
  }

  function cuadro(now) {
    if (fin) return;
    const t = (now - t0) / 1000;
    if (pintar(t)) raf = requestAnimationFrame(cuadro);
  }

  function pintar(t) {
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    fondo(cx, t);
    // posición de la combi: velocidad casi constante, frena apenas en el centro para lucirse
    const u = reducido ? 1 : cl((t - T.entra) / (T.sale - T.entra));
    const p = u + Math.sin(u * Math.PI * 2) * .045;
    const xi = -cam.L - 30, xf = W + Math.max(W * .55, 260) * .15;
    const xr = lerp(xi, xf, p), frente = xr + cam.L;
    // el logo se va encendiendo a medida que lo alcanza la luz de los faros
    const borde = reducido ? W * 2 : frente + Math.max(W * .55, 260) * .22;
    const fs = reducido ? 1 : eo(cl((t - T.solido) / .45));
    cx.save(); cx.beginPath(); cx.rect(0, 0, Math.max(0, borde), H); cx.clip();
    cx.save(); cx.translate(logo.x, logo.y); cx.scale(logo.esc, logo.esc);
    cx.shadowColor = 'rgba(255,102,0,' + (.5 * (1 - cl((t - T.solido - .3) / .8))) + ')'; cx.shadowBlur = 30;
    dibujarLogo(cx, reducido ? 1 : .35 + .65 * Math.max(fs, cl((borde - logo.x) / logo.w)));
    cx.restore(); cx.restore();
    // combi y haz de luz
    if (!reducido && u < 1) {
      const fy = ruta - cam.s * 13.2;
      haz(cx, frente, fy, cl((t - T.entra) / .25));
      camion(cx, xr, t, -(xr - xi) / (cam.s * 4.6));
      // polvo detrás
      cx.save(); cx.fillStyle = 'rgba(200,190,170,.07)';
      for (let k = 0; k < 5; k++) { const d = (t * 3 + k * .2) % 1; cx.beginPath(); cx.arc(xr - d * cam.s * 22, ruta - cam.s * (3 + d * 4), cam.s * (2 + d * 5), 0, Math.PI * 2); cx.fill(); }
      cx.restore();
    }
    // textos
    const ft = reducido ? 1 : eo(cl((t - T.texto) / .5));
    if (ft > 0) {
      const y = logo.y + logo.h + Math.max(28, H * .05), tam = Math.min(W * .075, 34);
      cx.save(); cx.globalAlpha = ft; cx.textAlign = 'center'; cx.fillStyle = '#ffffff';
      cx.font = `${Math.round(tam)}px ${FUENTE}`;
      cx.fillText('GT FLOTA', W / 2, y + (1 - ft) * 10);
      cx.fillStyle = '#9aa1ad'; cx.font = `600 ${Math.round(Math.min(W * .035, 15))}px Barlow, Arial, sans-serif`;
      if (cx.letterSpacing !== undefined) cx.letterSpacing = '3px';
      cx.fillText('GESTIÓN DE TRANSPORTES', W / 2, y + tam * .9 + (1 - ft) * 10);
      cx.restore();
    }
    // salida
    const fo = cl((t - T.salida) / (T.total - T.salida));
    ov.style.opacity = String(1 - eo(fo));
    if (t >= T.total && !pausado) { cerrar(); return false; }
    return true;
  }

  function cerrar() { if (fin) return; fin = true; cancelAnimationFrame(raf); ov.remove(); window.removeEventListener('resize', armarTodo); }
  function armarTodo() { medir(); armar(); }

  async function empezar() {
    medir();
    try { await Promise.race([document.fonts.load("64px 'GT Archivo'"), new Promise(r => setTimeout(r, 700))]); } catch (e) { }
    armar();
    if (reducido) { T.solido = 0; T.texto = 0; T.salida = 1.0; T.total = 1.4; }
    window.addEventListener('resize', armarTodo);
    ov.addEventListener('click', () => { if (!fin) { t0 = performance.now() - T.salida * 1000; } }, { once: true });
    t0 = performance.now(); raf = requestAnimationFrame(cuadro);
  }
  window.GTIntro = { cuadro(t) { pausado = true; cancelAnimationFrame(raf); pintar(t); }, duracion: () => T.total };
  if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
  empezar();
})();
