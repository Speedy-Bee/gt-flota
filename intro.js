/* GT Flota · animación de inicio
   Autos, combis y colectivos (vista desde arriba) entran por la ruta y se acomodan formando el logo de GT.
   Dura unos 3,5 s; se saltea tocando la pantalla. En la app se ve en cada inicio; en la web, una vez por sesión.
   Con "reducir movimiento" activado muestra el logo fijo. Se puede volver a ver con GTIntro.play(). */
(function () {
  const NAR = '#ff6600', GRIS = '#eceef1';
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
  let W = 0, H = 0, DPR = 1, autos = [], logo = null, t0 = 0, raf = 0, fin = false;
  const T = { llegan: 2.25, solido: 2.35, texto: 2.7, salida: 3.45, total: 3.9 };
  const cl = x => Math.max(0, Math.min(1, x));
  const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const eo = x => 1 - Math.pow(1 - x, 3);
  const rnd = (a, b) => a + Math.random() * (b - a);

  // Logo en unidades propias: dos chevrones (46 x 64) y "GT"
  const CHEV = 'M0 0h20l26 32-26 32H0l26-32z';
  const LOGO_W = 206, LOGO_H = 64;

  function medir() {
    DPR = Math.min(window.devicePixelRatio || 1, 2.5); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }

  // Dibuja el logo (en un contexto ya escalado a unidades del logo)
  function dibujarLogo(c, alfa) {
    c.save(); c.globalAlpha = alfa;
    const p = new Path2D(CHEV);
    c.fillStyle = NAR; c.fill(p); c.translate(30, 0); c.fill(p); c.translate(-30, 0);
    c.fillStyle = GRIS; c.font = "64px 'GT Archivo', 'Archivo Black', 'Arial Black', sans-serif"; c.textBaseline = 'alphabetic';
    c.fillText('GT', 84, 58);
    c.restore();
  }

  // Muestrea el logo en una grilla: cada punto es el lugar final de un vehículo
  function armar() {
    const esc = Math.min(W * .86, 720) / LOGO_W;
    logo = { esc, x: (W - LOGO_W * esc) / 2, y: H * .42 - LOGO_H * esc / 2 };
    const ow = Math.ceil(LOGO_W * esc), oh = Math.ceil(LOGO_H * esc), oc = document.createElement('canvas');
    oc.width = ow; oc.height = oh; const o = oc.getContext('2d');
    o.scale(esc, esc); dibujarLogo(o, 1);
    const px = o.getImageData(0, 0, ow, oh).data;
    // cantidad de vehículos según el ancho: ~60 en un celular, ~120 en una computadora (vehículos grandes y legibles)
    let area = 0; for (let i = 3; i < px.length; i += 16) if (px[i] > 128) area += 4;
    const cant = Math.max(55, Math.min(120, Math.round(W * .15))), paso = Math.max(9, Math.sqrt(area / cant));
    const pts = [];
    for (let y = paso / 2; y < oh; y += paso) {
      const fila = Math.round(y / paso);
      for (let x = paso / 2 + (fila % 2 ? paso / 2 : 0); x < ow; x += paso) {
        const i = (Math.floor(y) * ow + Math.floor(x)) * 4;
        if (px[i + 3] > 160) pts.push({ x: logo.x + x, y: logo.y + y, nar: px[i] > 200 && px[i + 1] < 160 });
      }
    }
    const L = paso * 1.12, A = paso * .64;
    autos = pts.map(p => {
      const izq = p.nar, tipo = Math.random() < .14 ? 'combi' : Math.random() < .06 ? 'cole' : 'auto';
      const largo = tipo === 'cole' ? L * 1.25 : tipo === 'combi' ? L * 1.1 : L * .92;
      const carril = Math.round((p.y - logo.y) / (A * 2.2)) * A * 2.2 + logo.y + rnd(-6, 6);
      const sx = izq ? -rnd(10, W * .3) - largo : W + rnd(10, W * .3) + largo;
      return { ...p, tipo, largo, ancho: A * (tipo === 'auto' ? .9 : 1), sx, sy: carril + rnd(-H * .18, H * .18), dir: izq ? 1 : -1, color: p.nar ? NAR : GRIS };
    });
    // los que van más lejos salen primero, así no se cruzan
    const ord = a => a.dir > 0 ? -a.x : a.x;
    const lista = autos.slice().sort((a, b) => ord(a) - ord(b));
    lista.forEach((a, i) => { a.del = (i / lista.length) * .8 + rnd(0, .08); a.dur = rnd(1.1, 1.35); });
  }

  function vehiculo(c, a, x, y, ang, alfa) {
    c.save(); c.translate(x, y); c.rotate(ang); c.globalAlpha = alfa;
    const l = a.largo, w = a.ancho, r = Math.min(w * .35, 3);
    // sombra
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.roundRect(-l / 2 + 1.2, -w / 2 + 1.6, l, w, r); c.fill();
    // carrocería
    c.fillStyle = a.color; c.beginPath(); c.roundRect(-l / 2, -w / 2, l, w, r); c.fill();
    // parabrisas y techo
    c.fillStyle = 'rgba(20,24,30,.78)';
    if (a.tipo === 'auto') { c.fillRect(l * .08, -w * .36, l * .18, w * .72); c.fillRect(-l * .32, -w * .32, l * .12, w * .64); }
    else { c.fillRect(l * .3, -w * .38, l * .12, w * .76); for (let k = -.22; k < .25; k += .14) c.fillRect(l * k, -w * .5, l * .07, w * .16), c.fillRect(l * k, w * .34, l * .07, w * .16); }
    // faros y luces traseras
    c.fillStyle = '#fff6c2'; c.fillRect(l / 2 - 1.4, -w * .38, 1.4, w * .2); c.fillRect(l / 2 - 1.4, w * .18, 1.4, w * .2);
    c.fillStyle = '#ff3b3b'; c.fillRect(-l / 2, -w * .38, 1.2, w * .18); c.fillRect(-l / 2, w * .2, 1.2, w * .18);
    c.restore();
  }

  function fondo(c, t) {
    const g = c.createRadialGradient(W / 2, H * .42, 10, W / 2, H * .42, Math.max(W, H) * .75);
    g.addColorStop(0, '#22262e'); g.addColorStop(1, '#0c0e11'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    // líneas de ruta que se desplazan
    c.save(); c.globalAlpha = .07 * (1 - cl((t - T.solido) / .8)); c.strokeStyle = '#fff'; c.lineWidth = 2; c.setLineDash([18, 22]);
    for (let k = -3; k <= 3; k++) { c.lineDashOffset = -t * 260 * (k % 2 ? 1 : -1); c.beginPath(); const y = H * .42 + k * 46; c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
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
    const fs = reducido ? 1 : eo(cl((t - T.solido) / .45));          // logo sólido
    // vehículos
    if (!reducido && fs < 1) autos.forEach(a => {
      const u = cl((t - a.del) / a.dur); if (u <= 0) return;
      const e = eio(u), p0x = a.sx, p0y = a.sy, p3x = a.x, p3y = a.y;
      const p1x = p0x + a.dir * W * .4, p1y = p0y, p2x = p3x - a.dir * 70, p2y = p3y;
      const m = 1 - e, x = m * m * m * p0x + 3 * m * m * e * p1x + 3 * m * e * e * p2x + e * e * e * p3x, y = m * m * m * p0y + 3 * m * m * e * p1y + 3 * m * e * e * p2y + e * e * e * p3y;
      const dx = 3 * m * m * (p1x - p0x) + 6 * m * e * (p2x - p1x) + 3 * e * e * (p3x - p2x), dy = 3 * m * m * (p1y - p0y) + 6 * m * e * (p2y - p1y) + 3 * e * e * (p3y - p2y);
      let ang = Math.atan2(dy, dx); if (u > .985) ang = a.dir > 0 ? 0 : Math.PI;
      vehiculo(cx, a, x, y, ang, 1 - fs);
    });
    // logo sólido + brillo
    if (fs > 0) {
      cx.save(); cx.translate(logo.x, logo.y); cx.scale(logo.esc, logo.esc);
      cx.shadowColor = 'rgba(255,102,0,' + (.55 * (1 - cl((t - T.solido - .3) / .8))) + ')'; cx.shadowBlur = 30;
      dibujarLogo(cx, fs); cx.restore();
    }
    // textos
    const ft = reducido ? 1 : eo(cl((t - T.texto) / .5));
    if (ft > 0) {
      const y = logo.y + LOGO_H * logo.esc + Math.max(28, H * .05);
      cx.save(); cx.globalAlpha = ft; cx.textAlign = 'center'; cx.fillStyle = '#ffffff';
      cx.font = `${Math.round(Math.min(W * .075, 34))}px 'GT Archivo','Archivo Black','Arial Black',sans-serif`;
      cx.fillText('GT FLOTA', W / 2, y + (1 - ft) * 10);
      cx.fillStyle = '#9aa1ad'; cx.font = `600 ${Math.round(Math.min(W * .035, 15))}px Barlow, Arial, sans-serif`;
      if (cx.letterSpacing !== undefined) cx.letterSpacing = '3px';
      cx.fillText('GESTIÓN DE TRANSPORTES', W / 2, y + Math.min(W * .075, 34) * .9 + (1 - ft) * 10);
      cx.restore();
    }
    // salida
    const fo = cl((t - T.salida) / (T.total - T.salida));
    ov.style.opacity = String(1 - eo(fo));
    if (t >= T.total && !pausado) { cerrar(); return false; }
    return true;
  }
  let pausado = false;

  function cerrar() { if (fin) return; fin = true; cancelAnimationFrame(raf); ov.remove(); window.removeEventListener('resize', alCambiar); }
  function alCambiar() { medir(); armar(); }

  async function empezar() {
    medir();
    try { await Promise.race([document.fonts.load("64px 'GT Archivo'"), new Promise(r => setTimeout(r, 700))]); } catch (e) { }
    armar();
    if (reducido) { T.solido = 0; T.texto = 0; T.salida = 1.0; T.total = 1.4; }
    window.addEventListener('resize', alCambiar);
    ov.addEventListener('click', () => { if (!fin) { t0 = performance.now() - T.salida * 1000; } }, { once: true });
    t0 = performance.now(); raf = requestAnimationFrame(cuadro);
  }
  // Para revisar la animación cuadro por cuadro: GTIntro.cuadro(1.5)
  window.GTIntro = { cuadro(t) { pausado = true; cancelAnimationFrame(raf); pintar(t); }, duracion: () => T.total };
  if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
  empezar();
})();
