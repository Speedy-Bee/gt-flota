'use strict';
/* GT Flota 1.0.0 · informes en PDF (jsPDF + autoTable) */

const pt = s => String(s ?? '').replace(/→/g, '>').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/₂/g, '2').replace(/[^\x00-\xFF]/g, '');
const NARANJA = [255, 102, 0], GRIS = [96, 96, 98], OSCURO = [43, 44, 47];

function nuevoDoc(orient) { const { jsPDF } = window.jspdf; return new jsPDF({ orientation: orient || 'portrait', unit: 'mm', format: 'a4' }); }
function encabezado(doc, titulo, sub) {
  const W = doc.internal.pageSize.getWidth(), s = 0.2, x0 = 14, y0 = 10;
  doc.setFillColor(...NARANJA);
  [0, 30].forEach(dx => doc.lines([[20 * s, 0], [26 * s, 32 * s], [-26 * s, 32 * s], [-20 * s, 0], [26 * s, -32 * s]], x0 + dx * s, y0 + 6 * s, [1, 1], 'F', true));
  doc.setFont('helvetica', 'bold'); doc.setFontSize(38); doc.setTextColor(...GRIS); doc.text('GT', x0 + 82 * s, y0 + 69 * s);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(6.3); doc.text('GESTIÓN DE TRANSPORTES', x0, y0 + 89 * s);
  doc.setFont('times', 'normal'); doc.setFontSize(10.5); doc.setTextColor(...NARANJA); doc.text('LA NUEVA SRL', x0, y0 + 114 * s);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.setTextColor(176, 23, 42); doc.text(pt(titulo), W - 14, y0 + 7, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...GRIS); if (sub) doc.text(pt(sub), W - 14, y0 + 13, { align: 'right' });
  doc.setFontSize(8); doc.text(pt('Generado el ' + fFechaL(new Date()) + ' ' + fHora(new Date())), W - 14, y0 + 18, { align: 'right' });
  doc.setDrawColor(...NARANJA); doc.setLineWidth(0.8); doc.line(14, y0 + 28, W - 14, y0 + 28);
  doc.setTextColor(20, 20, 20); doc.setLineWidth(0.2);
  return y0 + 34;
}
function pie(doc) {
  const n = doc.getNumberOfPages(), W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(130); doc.text(pt('GT Gestión de Transportes · La Nueva SRL · GT Flota ' + VERSION + (A.db && A.db.demo ? ' · MODO DEMO' : '')), 14, H - 8); doc.text(`Página ${i} de ${n}`, W - 14, H - 8, { align: 'right' }); }
}
function guardarPDF(doc, nombre) {
  pie(doc);
  if (window.GT && GT.guardarArchivo) { GT.guardarArchivo(doc.output('datauristring').split(',').pop(), nombre, 'application/pdf'); toast('PDF listo: elegí dónde guardarlo o compartirlo.'); }
  else doc.save(nombre);
}
function imgData(src) {
  return new Promise(res => {
    if (!src) return res(null);
    const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { try { const k = Math.min(1, 1400 / Math.max(im.width || 640, im.height || 480)), c = document.createElement('canvas'); c.width = Math.round((im.width || 640) * k); c.height = Math.round((im.height || 480) * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); res({ d: c.toDataURL('image/jpeg', .82), w: c.width, h: c.height }); } catch (e) { res(null); } };
    im.onerror = () => res(null); im.src = src;
  });
}
const tablaBase = { styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 1.8, textColor: [25, 25, 25] }, headStyles: { fillColor: OSCURO, textColor: 255, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [246, 247, 249] }, margin: { left: 14, right: 14 } };
function seccion(doc, y, titulo) {
  const H = doc.internal.pageSize.getHeight(); if (y > H - 40) { doc.addPage(); y = 18; }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(176, 23, 42); doc.text(pt(titulo), 14, y); doc.setTextColor(20, 20, 20);
  return y + 3;
}
function tabla(doc, y, head, body, opts) {
  doc.autoTable({ ...tablaBase, startY: y, head: [head.map(pt)], body: body.map(r => r.map(c => pt(c))), ...(opts || {}) });
  return doc.lastAutoTable.finalY + 8;
}
const numCols = (idx, extra) => Object.fromEntries(idx.map(i => [i, { halign: 'right', ...(extra || {}) }]));

/* ---------- informe de un viaje ---------- */
async function pdfVale(v) {
  cargando(true, 'Armando el PDF del viaje…');
  try {
    const veh = V(v.vehiculo_id), t = A.per && A.per.turnos.find(x => x.id === v.turno_id);
    let pos = []; try { pos = await A.db.posiciones(v.vehiculo_id, v.inicio, v.fin || new Date().toISOString()); } catch (e) { console.warn(e); }
    let foto = null; if (v.foto) { try { foto = await imgData(await A.db.fotoURL(v.foto)); } catch (e) { console.warn(e); } }
    const doc = nuevoDoc(); let y = encabezado(doc, 'Informe de viaje', 'Vale N° ' + v.id);
    const dur = v.fin ? Math.round((new Date(v.fin) - new Date(v.inicio)) / 60000) : null, kmGps = pos.length > 1 ? kmRuta(pos) : null;
    const filas = [['Fecha', fFechaL(v.inicio)], ['Horario', fHora(v.inicio) + ' a ' + (v.fin ? fHora(v.fin) : 'en curso') + (dur != null ? `  (${Math.floor(dur / 60)} h ${pad(dur % 60)} min)` : '')],
      ['Vehículo', veh.patente + ' · ' + veh.modelo], ['Chofer', veh.chofer_nombre], ['Recorrido', v.descripcion], ...(v.empresa ? [['Empresa', v.empresa]] : []), ['Tipo', v.tipo === 'km' ? 'Recorrido por km' : CORTO[v.tipo] || v.tipo],
      ['Km del recorrido', nf(v.km, 1) + ' km'], ['Km según GPS del celular', kmGps != null ? nf(kmGps, 1) + ' km' : 'Sin datos de GPS'],
      ['Pasajeros', (v.pasajeros || []).length ? v.pasajeros.join(', ') : 'Sin pasajeros cargados'],
      ['Turno', t ? `Inicio ${fFecha(t.inicio)} ${fHora(t.inicio)} · odómetro ${nf(t.odo_ini)}${t.fin ? ' · cierre ' + fHora(t.fin) + ' · odómetro ' + nf(t.odo_fin) : ''}` : '—'],
      ['Ubicación al iniciar', v.lat_ini ? `${v.lat_ini.toFixed(5)}, ${v.lng_ini.toFixed(5)}` : 'Sin datos'], ['Ubicación al finalizar', v.lat_fin ? `${v.lat_fin.toFixed(5)}, ${v.lng_fin.toFixed(5)}` : 'Sin datos'],
      ['Foto del vale firmado', v.foto ? 'Adjunta' : 'No cargada']];
    y = seccion(doc, y, 'Datos del viaje');
    doc.autoTable({ ...tablaBase, startY: y, body: filas.map(r => r.map(pt)), theme: 'grid', columnStyles: { 0: { fontStyle: 'bold', cellWidth: 52, fillColor: [246, 247, 249] } }, styles: { ...tablaBase.styles, fontSize: 9.5, cellPadding: 2.4 } });
    y = doc.lastAutoTable.finalY + 4;
    doc.setFontSize(8.5); doc.setTextColor(26, 95, 180);
    if (v.lat_ini) doc.textWithLink('Ver inicio en Google Maps', 14, y + 3, { url: `https://maps.google.com/?q=${v.lat_ini},${v.lng_ini}` });
    if (v.lat_fin) doc.textWithLink('Ver fin en Google Maps', 70, y + 3, { url: `https://maps.google.com/?q=${v.lat_fin},${v.lng_fin}` });
    doc.setTextColor(20, 20, 20); y += 10;
    if (pos.length > 1) {
      y = seccion(doc, y, 'Recorrido según el GPS del celular');
      const bx = 14, by = y + 1, bw = 182, bh = 62;
      doc.setDrawColor(220); doc.setFillColor(248, 249, 251); doc.rect(bx, by, bw, bh, 'FD');
      const la = pos.map(p => p.lat), lo = pos.map(p => p.lng), c = Math.cos(la[0] * Math.PI / 180);
      const minLa = Math.min(...la), maxLa = Math.max(...la), minLo = Math.min(...lo), maxLo = Math.max(...lo);
      const sx = (maxLo - minLo) * c || 1e-4, sy = (maxLa - minLa) || 1e-4, k = Math.min((bw - 16) / sx, (bh - 14) / sy);
      const ox = bx + (bw - sx * k) / 2, oy = by + (bh - sy * k) / 2, P = p => [ox + (p.lng - minLo) * c * k, oy + (maxLa - p.lat) * k];
      doc.setDrawColor(...NARANJA); doc.setLineWidth(1.1);
      for (let i = 1; i < pos.length; i++) { const a = P(pos[i - 1]), b = P(pos[i]); doc.line(a[0], a[1], b[0], b[1]); }
      const s0 = P(pos[0]), s1 = P(pos[pos.length - 1]);
      doc.setFillColor(47, 158, 68); doc.circle(s0[0], s0[1], 1.8, 'F'); doc.setFillColor(217, 72, 15); doc.circle(s1[0], s1[1], 1.8, 'F');
      doc.setLineWidth(0.2); doc.setFontSize(8); doc.setTextColor(...GRIS);
      doc.text(pt(`Inicio (verde) ${fHora(pos[0].hora)} · Fin (rojo) ${fHora(pos[pos.length - 1].hora)} · ${pos.length} posiciones · ${nf(kmGps, 1)} km`), bx, by + bh + 4);
      doc.setTextColor(20, 20, 20); y = by + bh + 10;
    }
    if (foto) {
      const H = doc.internal.pageSize.getHeight(); let w = 120, h = w * foto.h / foto.w; if (h > 120) { h = 120; w = h * foto.w / foto.h; }
      if (y + h + 10 > H - 14) { doc.addPage(); y = 18; }
      y = seccion(doc, y, 'Foto del vale firmado');
      doc.addImage(foto.d, 'JPEG', 14, y + 1, w, h); y += h + 6;
    }
    guardarPDF(doc, `vale-${v.id}-${veh.patente.replace(/\s/g, '')}.pdf`);
  } catch (e) { console.error(e); toast('No se pudo generar el PDF: ' + traducirError(e), 6000); }
  finally { cargando(false); }
}

/* ---------- registro de capacitación (ISO 9001) ---------- */
async function pdfCharla(c) {
  if (!c) return; cargando(true, 'Armando el registro de capacitación…');
  try {
    const as = (A.per.axc[c.id] || []).slice().sort((a, b) => (a.chofer_nombre || '').localeCompare(b.chofer_nombre || '')), cv = convocadosDe(c), aus = cv.filter(v => !as.some(a => a.vehiculo_id === v.id));
    const doc = nuevoDoc(); let y = encabezado(doc, 'Registro de capacitación', `${CH_TIPOS[c.tipo] || 'Charla'} N° ${c.numero}`);
    y = seccion(doc, y, 'Datos de la actividad');
    const fin = new Date(new Date(c.fecha).getTime() + c.duracion_min * 6e4);
    doc.autoTable({ ...tablaBase, startY: y, theme: 'grid', body: [['Tipo', CH_TIPOS[c.tipo] || c.tipo], ['Tema', c.tema], ['Fecha', fFechaL(c.fecha)], ['Horario', `${fHora(c.fecha)} a ${fHora(fin)} (${c.duracion_min} min)`], ['Lugar', c.lugar || '-'], ['A cargo de', c.disertante || '-'], ['Temario', c.descripcion || '-'], ['Convocados', `${c.convocados ? 'Choferes seleccionados' : 'Todos los choferes'} (${cv.length})`], ['Asistencia', `${as.length} de ${cv.length} (${cv.length ? Math.round(as.length / cv.length * 100) : 0} %)`], ['Estado', (CH_EST[c.estado] || [''])[0]]].map(r => r.map(pt)), columnStyles: { 0: { fontStyle: 'bold', cellWidth: 40, fillColor: [246, 247, 249] } }, styles: { ...tablaBase.styles, fontSize: 9.5, cellPadding: 2.2 } });
    y = doc.lastAutoTable.finalY + 6;
    y = seccion(doc, y, `Asistentes (${as.length})`);
    y = tabla(doc, y, ['N°', 'Chofer', 'Patente', 'Hora de registro', 'Registro', 'Observaciones'], as.map((a, i) => [i + 1, a.chofer_nombre || V(a.vehiculo_id).chofer_nombre, V(a.vehiculo_id).patente, fFecha(a.hora) + ' ' + fHora(a.hora), a.origen === 'admin' ? 'Cargada por administración' : 'App, con foto' + (a.lat ? ' y ubicación' : ''), a.observaciones || '']), { columnStyles: numCols([0]) });
    if (aus.length) { y = seccion(doc, y, `Convocados sin registro (${aus.length})`); y = tabla(doc, y, ['Chofer', 'Patente'], aus.map(v => [v.chofer_nombre, v.patente])); }
    // fotos: del evento y de los asistentes (miniaturas)
    const fotos = [...(c.fotos || []).map((p, i) => [p, 'Evento ' + (i + 1)]), ...as.filter(a => a.foto).map(a => [a.foto, a.chofer_nombre || ''])].slice(0, 24);
    const imgs = []; for (const [p, t] of fotos) { try { const im = await imgData(await A.db.fotoURL(p)); if (im) imgs.push([im, t]); } catch (e) { console.warn(e); } }
    if (imgs.length) {
      const H = doc.internal.pageSize.getHeight(); if (y + 50 > H - 20) { doc.addPage(); y = 18; }
      y = seccion(doc, y, 'Registro fotográfico'); const W = 42, G = 4; let x = 14;
      for (const [im, t] of imgs) { const h = Math.min(42, W * im.h / im.w); if (x + W > 196) { x = 14; y += 50; } if (y + h + 8 > H - 20) { doc.addPage(); y = 18; x = 14; } doc.addImage(im.d, 'JPEG', x, y + 1, W, h); doc.setFontSize(7); doc.setTextColor(...GRIS); doc.text(pt(t).slice(0, 30), x, y + h + 4); doc.setTextColor(20, 20, 20); x += W + G; }
      y += 52;
    }
    const H = doc.internal.pageSize.getHeight(); if (y + 30 > H - 16) { doc.addPage(); y = 30; } else y += 12;
    doc.setDrawColor(120); doc.setLineWidth(.3); doc.line(20, y + 12, 90, y + 12); doc.line(120, y + 12, 190, y + 12); doc.setFontSize(8.5); doc.setTextColor(...GRIS);
    doc.text(pt('Firma y aclaración de quien dictó la actividad'), 20, y + 17); doc.text(pt('Firma y aclaración del responsable'), 120, y + 17); doc.setTextColor(20, 20, 20);
    guardarPDF(doc, `registro-capacitacion-${c.numero}-${fFecha(c.fecha).replace(/\//g, '-')}.pdf`);
  } catch (e) { console.error(e); toast('No se pudo generar el PDF: ' + traducirError(e), 6000); }
  finally { cargando(false); }
}

/* ---------- relevos ---------- */
function tablasRelevos(doc, y, l) {
  const S = resumenRelevos(l), j = s => [...s].join(', ');
  y = tabla(doc, y, ['Chofer relevado', 'Veces', 'Horas', 'Lo relevaron'], S.relevados.map(x => [x.nombre, x.n, nf(x.h, 1), j(x.otros)]), { columnStyles: { 0: { fontStyle: 'bold' }, ...numCols([1, 2]) } });
  y = tabla(doc, y, ['Chofer que relevó', 'Veces', 'Horas', 'Reemplazó a'], S.relevantes.map(x => [x.nombre, x.n, nf(x.h, 1), j(x.otros)]), { columnStyles: { 0: { fontStyle: 'bold' }, ...numCols([1, 2]) } });
  y = tabla(doc, y, ['Patente', 'Vehículo', 'Relevos', 'Horas', 'Km', 'Choferes que lo manejaron'], S.vehiculos.map(x => [x.pat, x.mod, x.n, nf(x.h, 1), x.km ? nf(x.km) : '-', j(x.ch)]), { columnStyles: { 0: { fontStyle: 'bold' }, ...numCols([2, 3, 4]) } });
  return tabla(doc, y, ['N°', 'Inicio', 'Fin', 'Patente', 'Chofer que relevó', 'Chofer relevado', 'Motivo', 'Horas', 'Km'], l.map(r => [r.numero, fFecha(r.inicio) + ' ' + fHora(r.inicio), r.fin ? fFecha(r.fin) + ' ' + fHora(r.fin) : 'en curso', patRel(r), r.relevante_nombre, r.relevado_nombre, (r.motivo || '-') + (r.observaciones ? ' - ' + r.observaciones : ''), nf(horasRel(r), 1), kmRel(r) != null ? nf(kmRel(r)) : '-']), { styles: { ...tablaBase.styles, fontSize: 7.8 }, columnStyles: numCols([0, 7, 8]) });
}
async function pdfRelevos(R) {
  cargando(true, 'Armando el informe de relevos…');
  try {
    const l = relevosDe(R).slice().reverse(), S = resumenRelevos(l), vtxt = A.f.veh ? V(A.f.veh).patente : 'Toda la flota';
    const doc = nuevoDoc(); let y = encabezado(doc, 'Informe de relevos', R.tit + ' · ' + vtxt);
    doc.autoTable({ ...tablaBase, startY: y, theme: 'grid', body: [['Período', `${fFechaL(R.desde)} al ${fFechaL(new Date(R.hasta - 864e5))}`], ['Relevos', String(l.length) + (l.some(r => !r.fin) ? ` (${l.filter(r => !r.fin).length} en curso)` : '')], ['Horas de relevo', nf(S.horas, 1)], ['Choferes relevados', String(S.relevados.length)], ['Choferes que hicieron relevos', String(S.relevantes.length)], ['Vehículos utilizados', String(S.vehiculos.length)]].map(r => r.map(pt)), columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } } });
    y = doc.lastAutoTable.finalY + 8;
    if (!l.length) { doc.setFontSize(10); doc.text(pt('No hubo relevos en este período.'), 14, y); }
    else { y = seccion(doc, y, 'Resumen por chofer y vehículo, y detalle'); tablasRelevos(doc, y, l); }
    guardarPDF(doc, `informe-relevos-${R.tit.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`);
  } catch (e) { console.error(e); toast('No se pudo generar el PDF: ' + traducirError(e), 6000); }
  finally { cargando(false); }
}

/* ---------- informe general ---------- */
async function pdfGeneral(o) {
  if (!o.desde || !o.hasta || o.hasta < o.desde) { toast('Revisá las fechas del informe.'); return; }
  cargando(true, 'Armando el informe…');
  try {
    const d = new Date(o.desde + 'T00:00'), h = new Date(o.hasta + 'T00:00'); h.setDate(h.getDate() + 1);
    let D;
    if (A.desde && d.getTime() === A.desde.getTime() && h.getTime() === A.hasta.getTime()) D = A.per;
    else D = prep(await A.db.periodo(d.toISOString(), h.toISOString()));
    if (o.veh) { const f = x => x.vehiculo_id === o.veh; D = prep({ turnos: D.turnos.filter(f), vales: D.vales.filter(f), marcas: D.marcas.filter(f), cargas: D.cargas.filter(f), checks: (D.checks || []).filter(f), novedades: (D.novedades || []).filter(f), usos: (D.usos || []).filter(f), adicionales: (D.adicionales || []).filter(f), relevos: (D.relevos || []).filter(f), cambios: (D.cambios || []).filter(x => f(x) || x.vehiculo_propio_id === o.veh), revisadas: D.revisadas }); }
    const enRango = x => { const t = new Date(x); return t >= d && t < h; };
    D = prep({ ...D, turnos: D.turnos.filter(t => enRango(t.inicio)), vales: D.vales.filter(v => enRango(v.inicio)), checks: (D.checks || []).filter(c => enRango(c.hora)), novedades: (D.novedades || []).filter(n => enRango(n.hora)), usos: (D.usos || []).filter(u => enRango(u.inicio)), adicionales: (D.adicionales || []).filter(x => enRango(x.inicio)), relevos: (D.relevos || []).filter(x => enRango(x.inicio)), cambios: (D.cambios || []).filter(x => enRango(x.inicio)), charlas: (D.charlas || []).filter(c => enRango(c.fecha)) });
    const st = Object.values(stats(D)).filter(x => !o.veh || x.v.id === o.veh), sec = o.sec;
    const per = fFechaL(d) + ' al ' + fFechaL(new Date(h - 864e5)), vtxt = o.veh ? V(o.veh).patente + ' · ' + V(o.veh).chofer_nombre : 'Toda la flota';
    const doc = nuevoDoc(); let y = encabezado(doc, 'Informe general', per + ' · ' + vtxt);
    const au = st.filter(x => x.auto), kmO = au.reduce((a, x) => a + x.kmO, 0), kmV = au.reduce((a, x) => a + x.kmV, 0), lt = st.reduce((a, x) => a + x.lt, 0), imp = st.reduce((a, x) => a + x.imp, 0), gap = st.reduce((a, x) => a + x.gap, 0);
    if (sec.res) {
      y = seccion(doc, y, 'Resumen');
      y = tabla(doc, y, ['Indicador', 'Valor', 'Indicador', 'Valor'], [
        ['Km reales (odómetro, autos)', nf(kmO), 'Km en vales (autos)', nf(kmV) + (kmV ? ` (${kmO >= kmV ? '+' : ''}${nf((kmO / kmV - 1) * 100, 1)} %)` : '')],
        ['Km fuera de turno', nf(gap), 'Turnos', nf(D.turnos.length)],
        ['Vales', nf(D.vales.length), 'Vales sin foto', nf(D.vales.filter(v => v.fin && !v.foto).length)],
        ['Combustible', nf(lt, 1) + ' L', 'Importe combustible', money(imp)]], { columnStyles: { 1: { halign: 'right' }, 3: { halign: 'right' }, 0: { fontStyle: 'bold' }, 2: { fontStyle: 'bold' } } });
      const al = alertas(D);
      y = seccion(doc, y, `Alertas pendientes (${al.length})`);
      y = al.length ? tabla(doc, y, ['Vehículo', 'Alerta', 'Detalle'], al.map(a => [a.vid ? V(a.vid).patente : '—', a.tit, a.txt]), { columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 52, fontStyle: 'bold' } } }) : (doc.setFontSize(9), doc.text('No hay alertas pendientes.', 14, y + 4), y + 12);
    }
    if (sec.chk) {
      const ck = D.checks, nc = ck.filter(c => c.no_cumple > 0);
      y = seccion(doc, y, `Checks pre-uso (${ck.length} realizados, ${nc.length} con puntos que no cumplen)`);
      const sinCheck = D.turnos.filter(t => !D.cxt[t.id]).length;
      if (sinCheck) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(176, 23, 42); doc.text(pt(`${sinCheck} turno(s) sin check pre-uso registrado.`), 14, y + 2); doc.setTextColor(20, 20, 20); y += 6; }
      y = nc.length ? tabla(doc, y, ['Fecha', 'Patente', 'Chofer', 'No cumple', 'Observaciones'], nc.map(c => [fFecha(c.hora) + ' ' + fHora(c.hora), V(c.vehiculo_id).patente, CH(c), noCumple(c).join(', '), c.observaciones]), { columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 22 }, 3: { cellWidth: 50 } } }) : (doc.setFontSize(9), doc.text('Todos los checks del período cumplen en todos los puntos.', 14, y + 4), y + 12);
      const ult = {}; ck.forEach(c => { if (!ult[c.vehiculo_id] || c.hora > ult[c.vehiculo_id].hora) ult[c.vehiculo_id] = c; });
      const sv = Object.values(ult).filter(c => c.km_proximo_service && c.km);
      if (sv.length) { y = seccion(doc, y, 'Service por vehículo (según el último check)'); y = tabla(doc, y, ['Patente', 'Km actual', 'Último service', 'Próximo service', 'Estado'], sv.map(c => { const f = c.km_proximo_service - c.km; return [V(c.vehiculo_id).patente, nf(c.km), c.km_service ? nf(c.km_service) : '—', nf(c.km_proximo_service), f <= 0 ? 'VENCIDO' : f <= 1000 ? 'Faltan ' + nf(f) + ' km' : 'OK (faltan ' + nf(f) + ' km)']; }), { columnStyles: numCols([1, 2, 3]) }); }
    }
    if (sec.nov) {
      const nv = D.novedades.slice().sort((a, b) => a.hora.localeCompare(b.hora)), ne = nv.filter(n => n.emergencia).length;
      y = seccion(doc, y, `Novedades y emergencias (${nv.length}${ne ? ', ' + ne + ' emergencia' + (ne > 1 ? 's' : '') : ''})`);
      y = nv.length ? tabla(doc, y, ['Fecha', 'Patente', 'Chofer', 'Qué pasó', 'Detalle', 'Estado'], nv.map(n => [fFecha(n.hora) + ' ' + fHora(n.hora), V(n.vehiculo_id).patente, CH(n), (n.emergencia ? 'EMERGENCIA: ' : '') + novTipo(n.tipo), n.descripcion + ((n.fotos || []).length ? ` (${n.fotos.length} foto${n.fotos.length > 1 ? 's' : ''})` : '') + (n.nota_admin ? '\nAdministración: ' + n.nota_admin : ''), n.revisada ? 'Revisada' : 'Sin revisar']), { columnStyles: { 0: { cellWidth: 22 }, 1: { cellWidth: 20 }, 2: { cellWidth: 28 }, 3: { cellWidth: 34, fontStyle: 'bold' }, 5: { cellWidth: 20 } } }) : (doc.setFont('helvetica', 'normal'), doc.setFontSize(9), doc.text(pt('No se registraron novedades en el período.'), 14, y + 4), y + 12);
    }
    if (sec.fuera) {
      const gs = D.turnos.filter(t => t.gap > 0).sort((a, b) => a.inicio.localeCompare(b.inicio)), tg = gs.reduce((a, t) => a + t.gap, 0), ts = gs.reduce((a, t) => a + ((D.gdec[t.id] || {}).sin ?? t.gap), 0);
      y = seccion(doc, y, `Fuera de turno (${nf(tg)} km detectados, ${nf(tg - ts)} declarados, ${nf(ts)} sin justificar)`);
      y = gs.length ? tabla(doc, y, ['Turno siguiente', 'Patente', 'Chofer', 'Odómetro', 'Km', 'Declarado por el chofer', 'Sin justificar'], gs.map(t => { const g = D.gdec[t.id] || { km: 0, sin: t.gap, usos: [] }; return [fFecha(t.inicio) + ' ' + fHora(t.inicio), V(t.vehiculo_id).patente, CH(t), nf(t.odo_ini - t.gap) + ' > ' + nf(t.odo_ini), nf(t.gap), g.usos.map(u => usoMotivo(u.motivo) + ' (' + nf(u.odo_fin - u.odo_ini) + ' km)').join(', ') || '-', g.sin <= 2 ? 'Justificado' : nf(g.sin) + ' km']; }), { columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 20 }, 3: { halign: 'right' }, 4: { halign: 'right' } } }) : (doc.setFont('helvetica', 'normal'), doc.setFontSize(9), doc.text(pt('No hubo km fuera de turno en el período.'), 14, y + 4), y + 12);
      const us = D.usos.slice().sort((a, b) => a.inicio.localeCompare(b.inicio));
      if (us.length) { y = seccion(doc, y, `Usos fuera de turno declarados (${us.length})`); y = tabla(doc, y, ['Fecha', 'Patente', 'Chofer', 'Motivo', 'Horario', 'Odómetro', 'Km'], us.map(u => [fFecha(u.inicio), V(u.vehiculo_id).patente, CH(u), usoMotivo(u.motivo) + (u.detalle ? ' - ' + u.detalle : ''), fHora(u.inicio) + ' a ' + (u.fin ? fHora(u.fin) : 'en curso'), nf(u.odo_ini) + ' > ' + (u.odo_fin != null ? nf(u.odo_fin) : '...'), u.odo_fin != null ? nf(u.odo_fin - u.odo_ini) : '']), { columnStyles: numCols([5, 6]) }); }
    }
    if (sec.cha) {
      const cs = D.charlas.filter(c => c.estado !== 'cancelada').sort((a, b) => a.fecha.localeCompare(b.fecha));
      y = seccion(doc, y, `Charlas de seguridad y capacitaciones (${cs.length})`);
      y = cs.length ? tabla(doc, y, ['N°', 'Fecha', 'Tema', 'A cargo de', 'Asistencia', 'Estado'], cs.map(c => { const n = (A.per.axc[c.id] || []).length, cv = convocadosDe(c).length; return [c.numero, fFecha(c.fecha) + ' ' + fHora(c.fecha), (CH_TIPOS[c.tipo] || '') + ': ' + c.tema, c.disertante || '-', `${n} de ${cv} (${cv ? Math.round(n / cv * 100) : 0} %)`, (CH_EST[c.estado] || [''])[0]]; }), { columnStyles: numCols([0]) })
        : (doc.setFont('helvetica', 'normal'), doc.setFontSize(9), doc.text(pt('No hubo charlas en el período.'), 14, y + 4), y + 12);
    }
    if (sec.camb) {
      const cl = (D.cambios || []).slice().sort((a, b) => a.inicio.localeCompare(b.inicio));
      y = seccion(doc, y, `Cambios de vehículo (${cl.length})`);
      y = cl.length ? tabla(doc, y, ['N°', 'Inicio', 'Fin', 'Chofer', 'Su vehículo', 'Vehículo usado', 'Titular', 'Motivo', 'Km'], cl.map(c => [c.numero, fFecha(c.inicio) + ' ' + fHora(c.inicio), c.fin ? fFecha(c.fin) + ' ' + fHora(c.fin) : 'en curso', c.chofer_nombre, c.patente_propia, c.patente, c.titular_nombre || '-', c.motivo || '-', kmCambio(c) ? nf(kmCambio(c)) : '-']), { styles: { ...tablaBase.styles, fontSize: 7.8 }, columnStyles: numCols([0, 8]) }) : (doc.setFont('helvetica', 'normal'), doc.setFontSize(9), doc.text(pt('No hubo cambios de vehículo en el período.'), 14, y + 4), y + 12);
    }
    if (sec.rel) {
      const rl = (D.relevos || []).slice().sort((a, b) => a.inicio.localeCompare(b.inicio));
      y = seccion(doc, y, `Relevos de choferes (${rl.length})`);
      y = rl.length ? tablasRelevos(doc, y, rl) : (doc.setFont('helvetica', 'normal'), doc.setFontSize(9), doc.text(pt('No hubo relevos en el período.'), 14, y + 4), y + 12);
    }
    if (sec.adic) {
      const ad = D.adicionales.slice().sort((a, b) => a.inicio.localeCompare(b.inicio)), kt = ad.reduce((a, x) => a + kmAd(x), 0);
      y = seccion(doc, y, `Viajes adicionales para otros clientes (${ad.length} viajes, ${nf(kt)} km)`);
      if (ad.length) {
        const pc = {}; ad.forEach(x => { const c = pc[x.cliente] = pc[x.cliente] || { n: 0, km: 0, pas: 0 }; c.n++; c.km += kmAd(x); c.pas += (x.pasajeros || []).length; });
        y = tabla(doc, y, ['Cliente', 'Viajes', 'Km', 'Pasajeros'], Object.entries(pc).sort((a, b) => b[1].km - a[1].km).map(([c, o]) => [c, o.n, nf(o.km), o.pas]), { columnStyles: { 0: { fontStyle: 'bold' }, ...numCols([1, 2, 3]) } });
        y = tabla(doc, y, ['N°', 'Fecha', 'Horario', 'Patente', 'Chofer', 'Cliente', 'Recorrido', 'Pasajeros', 'Km'], ad.map(x => [x.numero, fFecha(x.inicio), fHora(x.inicio) + ' a ' + (x.fin ? fHora(x.fin) : 'en curso'), V(x.vehiculo_id).patente, CH(x), x.cliente, x.origen + ' > ' + x.destino, (x.pasajeros || []).join(', ') || '-', x.fin ? nf(kmAd(x)) : '']), { styles: { ...tablaBase.styles, fontSize: 7.5 }, columnStyles: numCols([8]) });
      } else { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(pt('No se registraron viajes adicionales en el período.'), 14, y + 4); y += 12; }
    }
    if (sec.km) {
      y = seccion(doc, y, 'Km por vehículo');
      y = tabla(doc, y, ['Patente', 'Chofer', 'Turnos', 'Horas', 'Km odómetro', 'Km vales', 'Diferencia', 'Fuera de turno'],
        st.filter(x => x.turnos || x.kmV || x.gap).map(x => [x.v.patente, x.v.chofer_nombre, x.turnos, nf(x.horas, 1), nf(x.kmO), nf(x.kmV), x.kmV ? (x.dif >= 0 ? '+' : '') + x.dif + ' %' : '—', x.gap ? x.gap + ' km' : '—']),
        { columnStyles: numCols([2, 3, 4, 5, 6, 7]) });
    }
    if (sec.vch) {
      y = seccion(doc, y, 'Vales y horas por chofer');
      const filas = st.filter(x => x.vales || x.turnos).map(x => { let hn = 0, h50 = 0, h100 = 0; (D.txv[x.v.id] || []).filter(t => t.fin).forEach(t => { const hh = horasT(t); if (finde(t.inicio)) h100 += hh; else { hn += Math.min(8, hh); h50 += Math.max(0, hh - 8); } }); return [x.v.chofer_nombre, x.v.patente, x.vales, nf(D.vales.filter(v => v.vehiculo_id === x.v.id).reduce((a, v) => a + Number(v.km), 0)), x.sinFoto, nf(hn, 1), nf(h50, 1), nf(h100, 1)]; });
      y = tabla(doc, y, ['Chofer', 'Patente', 'Vales', 'Km vales', 'Sin foto', 'Horas normales', 'Horas 50 %', 'Horas 100 %'], filas, { columnStyles: numCols([2, 3, 4, 5, 6, 7]) });
    }
    if (sec.comb) {
      y = seccion(doc, y, 'Combustible y consumo');
      y = tabla(doc, y, ['Patente', 'Combustible', 'Cargas', 'Litros', 'Total $', 'Promedio $/L', 'Km/L real', 'Km/L referencia', 'Desvío'],
        st.filter(x => x.lt).map(x => [x.v.patente, x.v.combustible, D.cargas.filter(c => c.vehiculo_id === x.v.id).length, nf(x.lt, 1), money(x.imp), x.lt ? money(x.imp / x.lt) : '—', x.kml ? nf(x.kml, 1) : '—', nf(x.v.consumo_ref, 1), x.kml ? (x.desv > 0 ? '+' : '') + x.desv + ' %' : '—']),
        { columnStyles: numCols([2, 3, 4, 5, 6, 7, 8]) });
      const lit = { nafta: 0, gasoil: 0 }, pes = { nafta: 0, gasoil: 0 }; st.forEach(x => { lit[x.v.combustible] += x.lt; pes[x.v.combustible] += x.imp; });
      y = seccion(doc, y, 'Litros por tipo de combustible');
      y = tabla(doc, y, ['Combustible', 'Litros', 'Total $'], [['Nafta', nf(lit.nafta, 1), money(pes.nafta)], ['Gasoil', nf(lit.gasoil, 1), money(pes.gasoil)], ['Total', nf(lit.nafta + lit.gasoil, 1), money(pes.nafta + pes.gasoil)]],
        { columnStyles: numCols([1, 2]), didParseCell: c => { if (c.row.index === 2 && c.section === 'body') c.cell.styles.fontStyle = 'bold'; } });
      const cc = D.cargas.slice().sort((a, b) => CH(a).localeCompare(CH(b)) || a.hora.localeCompare(b.hora));
      if (cc.length) {
        y = seccion(doc, y, 'Precio por litro de cada carga, por chofer');
        y = tabla(doc, y, ['Chofer', 'Fecha', 'Patente', 'Estación', 'Litros', 'Precio por litro', 'Total $'], cc.map(c => [CH(c), fFecha(c.hora) + ' ' + fHora(c.hora), V(c.vehiculo_id).patente, c.estacion || '-', nf(c.litros, 2), money(c.precio_litro != null ? c.precio_litro : c.litros ? c.importe / c.litros : 0), money(c.importe)]), { columnStyles: { 0: { fontStyle: 'bold' }, ...numCols([4, 5, 6]) } });
      }
    }
    if (sec.liq) {
      const { T, rows } = liq(D, h, A.base || 'vales');
      if (T) {
        y = seccion(doc, y, 'Liquidación Arauco (autos)');
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GRIS); doc.text(pt(`${T.nombre} · vigente desde ${fFechaL(T.desde + 'T12:00')} · km según ${(A.base || 'vales') === 'odo' ? 'odómetro' : 'vales'}`), 14, y + 2); doc.setTextColor(20, 20, 20); y += 5;
        const tot = rows.reduce((a, r) => a + r.total, 0);
        y = tabla(doc, y, ['Patente', 'Km', 'Escala', 'Importe km', 'Horas n/50/100', 'Importe horas', 'Cortos c/P/g', 'Importe cortos', 'Total'],
          [...rows.map(r => [r.v.patente, nf(r.km), ESC[r.tramo], money(r.imKm), `${nf(r.hn, 1)} / ${nf(r.h50, 1)} / ${nf(r.h100, 1)}`, money(r.imH), `${r.ct.celulosa} / ${r.ct.piray} / ${r.ct.gestion}`, money(r.imC), money(r.total)]), ['Total', nf(rows.reduce((a, r) => a + r.km, 0)), '', money(rows.reduce((a, r) => a + r.imKm, 0)), '', money(rows.reduce((a, r) => a + r.imH, 0)), '', money(rows.reduce((a, r) => a + r.imC, 0)), money(tot)]],
          { styles: { ...tablaBase.styles, fontSize: 7.8 }, columnStyles: numCols([1, 3, 4, 5, 6, 7, 8]), didParseCell: c => { if (c.section === 'body' && c.row.index === rows.length) c.cell.styles.fontStyle = 'bold'; } });
      }
    }
    if (sec.serv && !o.veh) {
      const f = servFact(D);
      if (f.length) { y = seccion(doc, y, 'Servicios fijos'); y = tabla(doc, y, ['Empresa', 'Vehículo', 'Ingresos', 'Salidas', 'Extras', 'Km', 'Valor mensual', 'Total'], f.map(x => [x.s.empresa, x.s.vehiculo_id ? V(x.s.vehiculo_id).patente : '—', x.ing, x.sal, x.ex, nf(x.km), money(x.s.valor_mensual), money(x.total)]), { columnStyles: numCols([2, 3, 4, 5, 6, 7]) }); }
    }
    if (sec.dv) {
      y = seccion(doc, y, `Detalle de vales (${D.vales.length})`);
      y = tabla(doc, y, ['N°', 'Fecha', 'Horario', 'Patente', 'Chofer', 'Empresa', 'Recorrido', 'Km', 'Pas.', 'Foto'], D.vales.slice().sort((a, b) => a.inicio.localeCompare(b.inicio)).map(x => [x.id, fFecha(x.inicio), fHora(x.inicio) + '-' + fHora(x.fin), V(x.vehiculo_id).patente, CH(x), x.empresa || '—', x.descripcion, nf(x.km), (x.pasajeros || []).length, x.foto ? 'Sí' : 'No']), { styles: { ...tablaBase.styles, fontSize: 7.5 }, columnStyles: numCols([0, 7, 8]) });
    }
    if (sec.dt) {
      y = seccion(doc, y, `Detalle de turnos (${D.turnos.length})`);
      y = tabla(doc, y, ['Fecha', 'Patente', 'Chofer', 'Horario', 'Horas', 'Odómetro', 'Km reales', 'Km vales', 'Fuera turno'], D.turnos.slice().sort((a, b) => a.inicio.localeCompare(b.inicio)).map(t => { const x = difTurno(D, t); return [fFecha(t.inicio), V(t.vehiculo_id).patente, CH(t), fHora(t.inicio) + '-' + (t.fin ? fHora(t.fin) : 'abierto'), t.fin ? nf(horasT(t), 1) : '', nf(t.odo_ini) + ' > ' + (t.fin ? nf(t.odo_fin) : '...'), t.fin ? nf(x.kr) : '', nf(x.kv), t.gap ? t.gap + ' km' : '']; }), { styles: { ...tablaBase.styles, fontSize: 7.5 }, columnStyles: numCols([4, 6, 7, 8]) });
    }
    if (sec.dc) {
      y = seccion(doc, y, `Detalle de cargas de combustible (${D.cargas.length})`);
      y = tabla(doc, y, ['Fecha', 'Patente', 'Estación', 'Litros', 'Precio por litro', 'Total', 'Odómetro', 'Horario', 'Ticket'], D.cargas.map(c => [fFecha(c.hora) + ' ' + fHora(c.hora), V(c.vehiculo_id).patente, c.estacion, nf(c.litros, 2), c.precio_litro != null ? money(c.precio_litro) : '-', money(c.importe), c.odometro ? nf(c.odometro) : '—', enTurno(D, c) ? 'Dentro del turno' : 'FUERA DEL TURNO', c.foto ? 'Sí' : 'No']), { styles: { ...tablaBase.styles, fontSize: 7.5 }, columnStyles: numCols([3, 4, 5, 6]) });
    }
    guardarPDF(doc, `informe-${o.desde}-al-${o.hasta}${o.veh ? '-' + V(o.veh).patente.replace(/\s/g, '') : ''}.pdf`);
  } catch (e) { console.error(e); toast('No se pudo generar el informe: ' + traducirError(e), 6000); }
  finally { cargando(false); }
}
