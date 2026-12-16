// GT Flota · Cierre mensual por empresa (Excel), con el mismo formato que el cierre hecho a mano:
// una hoja por servicio o zona, una fila por día (horarios, km del día, km × valor del km) y una hoja de certificación con los totales.

const CIE = {
  clave: s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''),
  guardado: e => { try { return JSON.parse(localStorage.getItem('gtflota-cierre-' + CIE.clave(e)) || 'null') || {}; } catch (x) { return {}; } },
  guardar: (e, o) => { try { localStorage.setItem('gtflota-cierre-' + CIE.clave(e), JSON.stringify(o)); } catch (x) { } },
  hoja: (s, usadas) => { let n = String(s).replace(/[\[\]:*?\/\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Hoja'; let k = n, i = 2; while (usadas.has(k.toUpperCase())) k = n.slice(0, 28) + ' ' + i++; usadas.add(k.toUpperCase()); return k; },
  dia: ['DOMINGO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO']
};
const hhmm = d => { const x = new Date(d); return pad(x.getHours()) + ':' + pad(x.getMinutes()); };

// Viajes (marcas) de la empresa en el mes, agrupados por servicio o zona: se arman solos, sin tildar nada.
// Una marca es de la empresa si el chofer la marcó para esa empresa; si no tiene empresa, cuenta si el nombre del servicio
// menciona a la empresa o si ese servicio se marcó en el mes sobre todo para ella (así cada marca va a una sola empresa).
function cierreZonas(emp) {
  const k = CIE.clave(emp), corto = k.slice(0, 4), D = A.per;
  const porNombre = s => { const ks = CIE.clave(s.empresa); return ks.includes(k) || (corto.length >= 4 && ks.startsWith(corto)); };
  const cuenta = {}; D.marcas.forEach(m => { if (m.servicio_id && m.empresa) { const c = cuenta[m.servicio_id] = cuenta[m.servicio_id] || {}, e = CIE.clave(m.empresa); c[e] = (c[e] || 0) + 1; } });
  const principal = id => { const c = cuenta[id]; return c ? Object.entries(c).sort((a, b) => b[1] - a[1])[0][0] : null; };
  const deEmp = m => { if (m.empresa) return CIE.clave(m.empresa) === k; const s = SV(m.servicio_id); if (!s) return false; const p = principal(s.id); return p ? p === k : porNombre(s); };
  const g = {};
  D.marcas.filter(deEmp).forEach(m => {
    const s = SV(m.servicio_id), key = s ? s.id : 'tramo:' + CIE.clave(m.tramo || '') + ':' + m.vehiculo_id;
    (g[key] = g[key] || { s: s || { id: key, empresa: m.tramo || 'Servicio no listado', vehiculo_id: m.vehiculo_id, km_por_servicio: 0, libre: true }, ms: [] }).ms.push(m);
  });
  return Object.values(g).sort((a, b) => String(a.s.empresa).localeCompare(String(b.s.empresa)));
}
function cierreDatos(emp, cfg) {
  const D = A.per, [desde, hasta] = rangoMes(A.mes), dias = []; for (let d = new Date(desde); d < hasta; d.setDate(d.getDate() + 1)) dias.push(new Date(d));
  const k = CIE.clave(emp), vkm = Number(cfg.vkm) || 0;
  const zonas = cierreZonas(emp).map(({ s, ms }) => {
    ms = ms.slice().sort((a, b) => a.hora.localeCompare(b.hora));
    const filas = dias.map(d => { const del = ms.filter(m => diaKey(new Date(m.hora)) === diaKey(d)); return { d, del, horarios: del.map(m => hhmm(m.hora)).join('   '), km: del.reduce((a, m) => a + (Number(m.km) || 0), 0), pats: [...new Set(del.map(m => V(m.vehiculo_id).patente))], chs: [...new Set(del.map(m => m.chofer_nombre).filter(Boolean))] }; });
    return { s, ms, filas, viajes: ms.length, km: filas.reduce((a, f) => a + f.km, 0), sinKm: ms.length && !(Number(s.km_por_servicio) > 0) && !ms.some(m => Number(m.km) > 0) };
  });
  const vales = cfg.autos ? D.vales.filter(v => v.fin && CIE.clave(v.empresa) === k).sort((a, b) => a.inicio.localeCompare(b.inicio)) : [];
  const adic = cfg.adic ? (D.adicionales || []).filter(x => x.fin && CIE.clave(x.cliente).includes(k)).sort((a, b) => a.inicio.localeCompare(b.inicio)) : [];
  const kmV = vales.reduce((a, v) => a + (Number(v.km) || 0), 0), kmA = adic.reduce((a, x) => a + kmAd(x), 0);
  const kmTot = zonas.reduce((a, z) => a + z.km, 0) + kmV + kmA;
  return { emp, vkm, dias, zonas, vales, adic, kmV, kmA, kmTot, importe: kmTot * vkm };
}

/* ---------- pantalla ---------- */
function pCierre() {
  const emps = [...new Set([...(A.cat.empresas || []).filter(e => e.activo).map(e => e.nombre), ...A.per.vales.map(v => v.empresa).filter(Boolean)])].sort((a, b) => a.localeCompare(b));
  if (!A.cie || !emps.includes(A.cie.emp)) { const e = (A.cie && A.cie.emp) || emps[0] || ''; A.cie = { emp: e, ...cierreCfg(e) }; }
  const C = A.cie, R = C.emp ? cierreDatos(C.emp, C) : null;
  return `<div class="hdr"><h2>Cierre por empresa · ${esc(nombreMes(A.mes))}</h2>${R ? `<button class="btn p" data-a="cierreExcel">⬇ Descargar Excel del cierre</button>` : ''}</div>
  <p class="small muted">Arma el Excel del cierre del mes como el que se hacía a mano: una hoja por servicio o zona, con una fila por día (horarios de las marcas, km del día y km × valor del km), y una hoja <strong>Certificación</strong> con el total. El mes es el elegido arriba en Período.</p>
  <div class="box"><div class="form-grid">
    <label class="field"><span>Empresa</span><select id="cieEmp">${emps.map(e => `<option${e === C.emp ? ' selected' : ''}>${esc(e)}</option>`).join('') || '<option value="">Cargá empresas en Configuración</option>'}</select></label>
    <label class="field"><span>Valor del km ($)</span><input id="cieVkm" type="number" step="0.01" min="0" value="${C.vkm || ''}" placeholder="Ej.: 3884.53"></label>
    <div class="field full"><span>Servicios o zonas con viajes de ${esc(C.emp || 'la empresa')} en el mes (entran solos, cada uno en su hoja)</span><div class="chips">${R && R.zonas.length ? R.zonas.map(z => `<span class="chip-o cie-z${z.s.libre ? ' libre' : ''}">${esc(z.s.empresa)}${z.s.vehiculo_id ? ' · ' + esc(V(z.s.vehiculo_id).patente) : ''} <b>${z.viajes}</b></span>`).join('') : '<span class="muted small">No hay viajes de servicios fijos marcados para esta empresa en el mes.</span>'}</div></div>
    <label class="chk"><input type="checkbox" id="cieAutos"${C.autos ? ' checked' : ''}> Sumar los viajes en auto (vales) de esta empresa</label>
    <label class="chk"><input type="checkbox" id="cieAdic"${C.adic ? ' checked' : ''}> Sumar los viajes adicionales de este cliente</label>
  </div></div>
  ${R ? `${R.zonas.filter(z => z.sinKm).length ? `<div class="ask" style="margin:12px 0"><strong>Falta el km por servicio</strong> en ${R.zonas.filter(z => z.sinKm).map(z => esc(z.s.empresa)).join(', ')}: sin eso, esas hojas salen en 0 km. Cargalo en Configuración → Servicios (km de cada viaje o marca).</div>` : ''}
  ${!R.vkm ? '<div class="ask" style="margin:12px 0">Cargá el <strong>valor del km</strong> para calcular el importe. Queda guardado para la próxima vez.</div>' : ''}
  <div class="scroll"><table><thead><tr><th>Hoja</th><th class="n">Días con servicio</th><th class="n">Viajes / marcas</th><th class="n">Km</th><th class="n">Importe</th></tr></thead><tbody>
  ${R.zonas.map(z => `<tr><td><strong>${esc(z.s.empresa)}</strong>${z.s.vehiculo_id ? ` ${PLATE(V(z.s.vehiculo_id).patente)}` : ''}</td><td class="n">${z.filas.filter(f => f.del.length).length}</td><td class="n">${z.viajes}</td><td class="n">${nf(z.km, 1)}</td><td class="n">${money(z.km * R.vkm)}</td></tr>`).join('')}
  ${C.autos ? `<tr><td>Viajes en auto (vales)</td><td class="n">${new Set(R.vales.map(v => diaKey(new Date(v.inicio)))).size}</td><td class="n">${R.vales.length}</td><td class="n">${nf(R.kmV, 1)}</td><td class="n">${money(R.kmV * R.vkm)}</td></tr>` : ''}
  ${C.adic ? `<tr><td>Viajes adicionales</td><td class="n">${new Set(R.adic.map(v => diaKey(new Date(v.inicio)))).size}</td><td class="n">${R.adic.length}</td><td class="n">${nf(R.kmA, 1)}</td><td class="n">${money(R.kmA * R.vkm)}</td></tr>` : ''}
  ${!R.zonas.length && !C.autos && !C.adic ? '<tr><td class="empty" colspan="5">No hay viajes de esta empresa en el mes.</td></tr>' : ''}
  </tbody><tfoot><tr><td><strong>Total certificación</strong></td><td></td><td></td><td class="n"><strong>${nf(R.kmTot, 1)}</strong></td><td class="n"><strong>${money(R.importe)}</strong></td></tr></tfoot></table></div>` : ''}`;
}
function cierreCfg(e) { const g = CIE.guardado(e); return { vkm: g.vkm || '', autos: g.autos ?? true, adic: g.adic ?? false }; }
function cierreLeer() { const C = A.cie; C.vkm = $('#cieVkm').value; C.autos = $('#cieAutos').checked; C.adic = $('#cieAdic').checked; CIE.guardar(C.emp, { vkm: C.vkm, autos: C.autos, adic: C.adic }); }
document.addEventListener('change', e => {
  if (A.tab !== 'cierre' || !e.target.closest || !e.target.closest('#pane')) return;
  if (e.target.id === 'cieEmp') { const v = e.target.value; A.cie = { emp: v, ...cierreCfg(v) }; renderPanel(); return; }
  if (e.target.matches('#cieVkm,#cieAutos,#cieAdic')) { cierreLeer(); renderPanel(); }
});

/* ---------- Excel ---------- */
async function cierreExcel() {
  try {
    cierreLeer(); const R = cierreDatos(A.cie.emp, A.cie); if (!R.zonas.length && !R.vales.length && !R.adic.length) { toast('No hay viajes de esta empresa en el mes elegido.', 6000); return; }
    cargando(true, 'Armando el Excel del cierre…'); await cargarXLSX();
    const wb = XLSX.utils.book_new(), usadas = new Set(['CERTIFICACIÓN']), totales = [], EMP = R.emp.toUpperCase(), MES = nombreMes(A.mes).toUpperCase();
    const fmt = (ws, ref, z) => { if (ws[ref]) ws[ref].z = z; };
    const $$ = '"$"#,##0.00', KM = '#,##0.0';
    // Una hoja por servicio o zona, como el cierre hecho a mano
    R.zonas.forEach(z => {
      const nom = CIE.hoja(z.s.empresa, usadas), filas = [
        ['', '', EMP, 'VALOR KM', ''],
        ['', 'VIAJES DIARIOS', z.s.empresa.toUpperCase(), R.vkm, ''],
        ['', 'TRASLADO ' + (z.s.vehiculo_id ? (V(z.s.vehiculo_id).tipo || 'COMBI').toUpperCase() + ' ' + V(z.s.vehiculo_id).patente : 'COMBI'), MES, '', ''],
        ['N°', 'FECHA', 'HORARIOS', 'KM', 'IMPORTE', 'DÍA', 'VIAJES', 'PATENTE', 'CHOFER']];
      z.filas.forEach((f, i) => filas.push([i + 1, f.d, f.horarios, f.km, null, CIE.dia[f.d.getDay()], f.del.length || '', f.pats.join(', '), f.chs.join(', ')]));
      const ws = XLSX.utils.aoa_to_sheet(filas, { cellDates: true }), n0 = 5, n1 = 4 + z.filas.length, tot = n1 + 1;
      for (let r = n0; r <= n1; r++) { ws['E' + r] = { t: 'n', f: `D${r}*$D$2`, v: (Number(ws['D' + r].v) || 0) * R.vkm, z: $$ }; fmt(ws, 'B' + r, 'dd/mm/yyyy'); fmt(ws, 'D' + r, KM); }
      XLSX.utils.sheet_add_aoa(ws, [['', '', 'TOTAL', null, null]], { origin: 'A' + tot });
      ws['D' + tot] = { t: 'n', f: `SUM(D${n0}:D${n1})`, v: z.km, z: KM }; ws['E' + tot] = { t: 'n', f: `SUM(E${n0}:E${n1})`, v: z.km * R.vkm, z: $$ }; fmt(ws, 'D2', $$);
      ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: tot - 1, c: 8 } });
      ws['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 44 }, { wch: 10 }, { wch: 16 }, { wch: 11 }, { wch: 7 }, { wch: 12 }, { wch: 28 }];
      XLSX.utils.book_append_sheet(wb, ws, nom); totales.push([z.s.empresa.toUpperCase(), nom, tot, z.km]);
    });
    // Viajes en auto y adicionales: una fila por viaje
    const hojaViajes = (tit, l, fila, km) => {
      const nom = CIE.hoja(tit, usadas), filas = [['', '', EMP, 'VALOR KM', ''], ['', tit.toUpperCase(), MES, R.vkm, ''], [], ['N°', 'FECHA', 'RECORRIDO', 'KM', 'IMPORTE', 'HORARIO', 'PATENTE', 'CHOFER', 'COMPROBANTE']];
      l.forEach((x, i) => filas.push([i + 1, ...fila(x)]));
      const ws = XLSX.utils.aoa_to_sheet(filas, { cellDates: true }), n0 = 5, n1 = 4 + l.length, tot = n1 + 1;
      for (let r = n0; r <= n1; r++) { ws['E' + r] = { t: 'n', f: `D${r}*$D$2`, v: (Number(ws['D' + r].v) || 0) * R.vkm, z: $$ }; fmt(ws, 'B' + r, 'dd/mm/yyyy'); fmt(ws, 'D' + r, KM); }
      XLSX.utils.sheet_add_aoa(ws, [['', '', 'TOTAL']], { origin: 'A' + tot });
      ws['D' + tot] = { t: 'n', f: l.length ? `SUM(D${n0}:D${n1})` : '0', v: km, z: KM }; ws['E' + tot] = { t: 'n', f: l.length ? `SUM(E${n0}:E${n1})` : '0', v: km * R.vkm, z: $$ }; fmt(ws, 'D2', $$);
      ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: tot - 1, c: 8 } });
      ws['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 40 }, { wch: 10 }, { wch: 16 }, { wch: 13 }, { wch: 12 }, { wch: 26 }, { wch: 14 }];
      XLSX.utils.book_append_sheet(wb, ws, nom); totales.push([tit.toUpperCase(), nom, tot, km]);
    };
    if (A.cie.autos && R.vales.length) hojaViajes('Viajes en auto', R.vales, v => [new Date(v.inicio), v.descripcion, Number(v.km) || 0, null, hhmm(v.inicio) + '–' + hhmm(v.fin), V(v.vehiculo_id).patente, CH(v), 'Vale N° ' + v.id], R.kmV);
    if (A.cie.adic && R.adic.length) hojaViajes('Viajes adicionales', R.adic, x => [new Date(x.inicio), [x.origen, x.destino].filter(Boolean).join(' → '), kmAd(x), null, hhmm(x.inicio) + '–' + hhmm(x.fin), V(x.vehiculo_id).patente, CH(x), 'Adicional N° ' + (x.numero || '')], R.kmA);
    // Certificación: total de cada hoja, con fórmulas que apuntan a cada hoja
    const ref = n => `'${n.replace(/'/g, "''")}'`, c = [['CERTIFICACIÓN ' + MES], [EMP], [], ['SERVICIO / ZONA', 'KM', 'IMPORTE']];
    totales.forEach(([t]) => c.push([t, null, null]));
    const wc = XLSX.utils.aoa_to_sheet(c), f0 = 5, f1 = 4 + totales.length;
    totales.forEach(([, nom, tot, km], i) => { const r = f0 + i; wc['B' + r] = { t: 'n', f: `${ref(nom)}!D${tot}`, v: km, z: KM }; wc['C' + r] = { t: 'n', f: `${ref(nom)}!E${tot}`, v: km * R.vkm, z: $$ }; });
    XLSX.utils.sheet_add_aoa(wc, [['TOTAL']], { origin: 'A' + (f1 + 1) });
    wc['B' + (f1 + 1)] = { t: 'n', f: `SUM(B${f0}:B${f1})`, v: R.kmTot, z: KM }; wc['C' + (f1 + 1)] = { t: 'n', f: `SUM(C${f0}:C${f1})`, v: R.importe, z: $$ };
    XLSX.utils.sheet_add_aoa(wc, [[], ['Valor del km', R.vkm], ['Generado por GT Flota el ' + fFecha(new Date()) + ' ' + fHora(new Date())]], { origin: 'A' + (f1 + 2) }); fmt(wc, 'B' + (f1 + 3), $$);
    wc['!cols'] = [{ wch: 46 }, { wch: 12 }, { wch: 18 }];
    XLSX.utils.book_append_sheet(wb, wc, 'CERTIFICACIÓN');
    wb.SheetNames.unshift(wb.SheetNames.pop()); wb.Workbook = { CalcPr: { fullCalcOnLoad: true } };
    XLSX.writeFile(wb, `Cierre ${R.emp.replace(/[^\p{L}\p{N} _.-]/gu, '').trim()} ${MES}.xlsx`.replace(/\s+/g, ' '));
  } catch (e) { console.error(e); toast('No se pudo armar el Excel: ' + traducirError(e), 6000); } finally { cargando(false); }
}
Object.assign(accPanel, { cierreExcel });

/* ---------- Liquidación Arauco en Excel, con fórmulas ----------
   Hojas: Liquidación (un renglón por auto), Vales (un renglón por viaje), Turnos (un renglón por turno) y Tarifa.
   Todo se calcula con fórmulas: si se corrige el km de un vale, las horas de un turno o un precio de la tarifa,
   se recalculan el km del auto, la escala, los importes y el total. */
async function liqExcel() {
  try {
    const D = A.per, { T, rows } = liq(D, A.hasta, A.base); if (!T) { toast('Cargá una tarifa en Tarifario.', 6000); return; }
    if (!rows.length) { toast('No hay turnos cerrados de autos en el mes.', 6000); return; }
    cargando(true, 'Armando el Excel de la liquidación…'); await cargarXLSX();
    const MES = nombreMes(A.mes).toUpperCase(), $$ = '"$"#,##0.00', KM = '#,##0', H = '0.0', wb = XLSX.utils.book_new();
    const fmt = (ws, ref, z) => { if (ws[ref]) ws[ref].z = z; }, F = (ws, ref, f, z, v) => { ws[ref] = { t: 'n', f, z, v: v ?? 0 }; };
    const fin = (ws, r, c) => { ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: r - 1, c: c - 1 } }); };
    const autos = rows.map(r => r.v), TIPO = { km: 'km', celulosa: 'celulosa', piray: 'piray', gestion: 'gestion' };
    // Tarifa (filas 5 a 9: escala de km; 11 a 16: horas y viajes cortos)
    const tar = [['TARIFA ' + (T.nombre || '').toUpperCase()], [(T.oc || '') + ' · vigente desde ' + fFechaL(T.desde + 'T12:00')], [], ['ESCALA DE KM', 'HASTA (KM)', 'PRECIO POR KM'],
      ...ESC.map((e, i) => [e, i < 4 ? TOPE[i] : 999999, T.km[i]]), [],
      ['Horas normales', '', T.hn], ['Horas 50 %', '', T.h50], ['Horas 100 %', '', T.h100], ['Viajes cortos celulosa', '', T.celulosa], ['Viajes cortos Piray', '', T.piray], ['Gestiones · planta celulosa', '', T.gestion]];
    const wt = XLSX.utils.aoa_to_sheet(tar); for (let r = 5; r <= 16; r++) fmt(wt, 'C' + r, $$); for (let r = 5; r <= 9; r++) fmt(wt, 'B' + r, KM);
    wt['!cols'] = [{ wch: 30 }, { wch: 12 }, { wch: 16 }];
    // Vales de los turnos cerrados de cada auto
    const vales = [], turnos = [];
    autos.forEach(v => (D.txv[v.id] || []).filter(t => t.fin).sort((a, b) => a.inicio.localeCompare(b.inicio)).forEach(t => { turnos.push(t); (D.vxt[t.id] || []).forEach(x => vales.push(x)); }));
    vales.sort((a, b) => a.inicio.localeCompare(b.inicio));
    const wv = XLSX.utils.aoa_to_sheet([['VALES · ' + MES], ['Corregí el km o el tipo de un viaje acá y la liquidación se recalcula sola. Tipo: km, celulosa, piray o gestion.'], [],
      ['PATENTE', 'CHOFER', 'FECHA', 'HORARIO', 'VALE N°', 'RECORRIDO', 'TIPO', 'KM'],
      ...vales.map(x => [V(x.vehiculo_id).patente, CH(x), new Date(x.inicio), hhmm(x.inicio) + (x.fin ? '–' + hhmm(x.fin) : ''), x.id, x.descripcion || '', TIPO[x.tipo] || x.tipo, Number(x.km) || 0])], { cellDates: true });
    const v0 = 5, v1 = Math.max(v0, 4 + vales.length); for (let r = v0; r <= 4 + vales.length; r++) { fmt(wv, 'C' + r, 'dd/mm/yyyy'); fmt(wv, 'H' + r, KM); }
    wv['!cols'] = [{ wch: 12 }, { wch: 24 }, { wch: 11 }, { wch: 12 }, { wch: 9 }, { wch: 40 }, { wch: 10 }, { wch: 8 }];
    // Turnos: horas y odómetro; las horas normales, al 50 % y al 100 % salen por fórmula
    const wtu = XLSX.utils.aoa_to_sheet([['TURNOS · ' + MES], ['Lunes a viernes: hasta 8 h normales y el resto al 50 %. Sábado y domingo: todo al 100 %. Corregí horas u odómetro y se recalcula.'], [],
      ['PATENTE', 'CHOFER', 'FECHA', 'INICIO', 'FIN', 'FIN DE SEMANA', 'HORAS', 'ODÓMETRO INICIO', 'ODÓMETRO FIN', 'KM', 'HORAS NORMALES', 'HORAS 50 %', 'HORAS 100 %'],
      ...turnos.map(t => [V(t.vehiculo_id).patente, CH(t), new Date(t.inicio), hhmm(t.inicio), hhmm(t.fin), finde(t.inicio) ? 'SÍ' : 'NO', horasT(t), t.odo_ini, t.odo_fin])], { cellDates: true });
    const t0 = 5, t1 = 4 + turnos.length;
    for (let r = t0; r <= t1; r++) { fmt(wtu, 'C' + r, 'dd/mm/yyyy'); fmt(wtu, 'G' + r, H); fmt(wtu, 'H' + r, KM); fmt(wtu, 'I' + r, KM);
      const tu = turnos[r - t0], h = horasT(tu), fs = finde(tu.inicio);
      F(wtu, 'J' + r, `I${r}-H${r}`, KM, tu.odo_fin - tu.odo_ini); F(wtu, 'K' + r, `IF(F${r}="SÍ",0,MIN(8,G${r}))`, H, fs ? 0 : Math.min(8, h)); F(wtu, 'L' + r, `IF(F${r}="SÍ",0,MAX(0,G${r}-8))`, H, fs ? 0 : Math.max(0, h - 8)); F(wtu, 'M' + r, `IF(F${r}="SÍ",G${r},0)`, H, fs ? h : 0); }
    fin(wtu, Math.max(t1, 4), 13); wtu['!cols'] = [{ wch: 12 }, { wch: 24 }, { wch: 11 }, { wch: 7 }, { wch: 7 }, { wch: 9 }, { wch: 7 }, { wch: 11 }, { wch: 11 }, { wch: 8 }, { wch: 10 }, { wch: 10 }, { wch: 10 }];
    // Liquidación: un renglón por auto, todo con fórmulas
    const base = A.base === 'odo' ? 'odómetro de los turnos' : 'km de los vales';
    const wl = XLSX.utils.aoa_to_sheet([['LIQUIDACIÓN ARAUCO · AUTOS · ' + MES], ['Km a facturar según: ' + base + '. La escala se aplica por auto y por mes, al precio del tramo alcanzado.'], [],
      ['PATENTE', 'CHOFER', 'KM', 'ESCALA', 'PRECIO KM', 'IMPORTE KM', 'HORAS NORMALES', 'HORAS 50 %', 'HORAS 100 %', 'IMPORTE HORAS', 'CORTOS CELULOSA', 'CORTOS PIRAY', 'GESTIONES', 'IMPORTE CORTOS', 'TOTAL'],
      ...autos.map(v => [v.patente, v.chofer_nombre])]);
    const l0 = 5, l1 = 4 + autos.length, VA = (c, r) => `Vales!$${c}$${v0}:$${c}$${v1}`, TU = (c) => `Turnos!$${c}$${t0}:$${c}$${Math.max(t0, t1)}`;
    for (let r = l0; r <= l1; r++) {
      const q = rows[r - l0];
      F(wl, 'C' + r, A.base === 'odo' ? `SUMIF(${TU('A')},A${r},${TU('J')})` : `SUMIFS(${VA('H')},${VA('A')},A${r},${VA('G')},"km")`, KM, q.km);
      const tr = `IF(C${r}<=Tarifa!$B$5,5,IF(C${r}<=Tarifa!$B$6,6,IF(C${r}<=Tarifa!$B$7,7,IF(C${r}<=Tarifa!$B$8,8,9))))`;
      wl['D' + r] = { t: 's', f: `INDEX(Tarifa!$A$1:$A$9,${tr})&IF(C${r}>Tarifa!$B$8+500," (supera 5.000)","")`, v: ESC[q.tramo] + (q.excede ? ' (supera 5.000)' : '') };
      F(wl, 'E' + r, `INDEX(Tarifa!$C$1:$C$9,${tr})`, $$, T.km[q.tramo]); F(wl, 'F' + r, `C${r}*E${r}`, $$, q.imKm);
      F(wl, 'G' + r, `SUMIF(${TU('A')},A${r},${TU('K')})`, H, q.hn); F(wl, 'H' + r, `SUMIF(${TU('A')},A${r},${TU('L')})`, H, q.h50); F(wl, 'I' + r, `SUMIF(${TU('A')},A${r},${TU('M')})`, H, q.h100);
      F(wl, 'J' + r, `G${r}*Tarifa!$C$11+H${r}*Tarifa!$C$12+I${r}*Tarifa!$C$13`, $$, q.imH);
      F(wl, 'K' + r, `COUNTIFS(${VA('A')},A${r},${VA('G')},"celulosa")`, '0', q.ct.celulosa); F(wl, 'L' + r, `COUNTIFS(${VA('A')},A${r},${VA('G')},"piray")`, '0', q.ct.piray); F(wl, 'M' + r, `COUNTIFS(${VA('A')},A${r},${VA('G')},"gestion")`, '0', q.ct.gestion);
      F(wl, 'N' + r, `K${r}*Tarifa!$C$14+L${r}*Tarifa!$C$15+M${r}*Tarifa!$C$16`, $$, q.imC); F(wl, 'O' + r, `F${r}+J${r}+N${r}`, $$, q.total);
    }
    const tt = l1 + 1; wl['A' + tt] = { t: 's', v: 'TOTAL' };
    const sm = { C: 'km', F: 'imKm', G: 'hn', H: 'h50', I: 'h100', J: 'imH', N: 'imC', O: 'total' }, sc = { K: 'celulosa', L: 'piray', M: 'gestion' };
    ['C', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'].forEach(c => F(wl, c + tt, `SUM(${c}${l0}:${c}${l1})`, { C: KM, G: H, H: H, I: H, K: '0', L: '0', M: '0' }[c] || $$, rows.reduce((a, q) => a + (sm[c] ? q[sm[c]] : q.ct[sc[c]]), 0)));
    wl['A' + (tt + 2)] = { t: 's', v: 'Generado por GT Flota el ' + fFecha(new Date()) + ' ' + fHora(new Date()) };
    fin(wl, tt + 2, 15); wl['!cols'] = [{ wch: 12 }, { wch: 24 }, { wch: 8 }, { wch: 24 }, { wch: 12 }, { wch: 15 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 15 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 15 }, { wch: 16 }];
    XLSX.utils.book_append_sheet(wb, wl, 'Liquidación'); XLSX.utils.book_append_sheet(wb, wv, 'Vales'); XLSX.utils.book_append_sheet(wb, wtu, 'Turnos'); XLSX.utils.book_append_sheet(wb, wt, 'Tarifa');
    wb.Workbook = { CalcPr: { fullCalcOnLoad: true } };
    XLSX.writeFile(wb, `Liquidacion Arauco ${MES}.xlsx`);
  } catch (e) { console.error(e); toast('No se pudo armar el Excel: ' + traducirError(e), 6000); } finally { cargando(false); }
}
Object.assign(accPanel, { liqExcel });
