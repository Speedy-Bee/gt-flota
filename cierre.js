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

// Servicios que parecen de la empresa: por la empresa de la marca o porque el nombre del servicio la menciona
function cierreSugeridos(emp) {
  const k = CIE.clave(emp), corto = k.slice(0, 4), D = A.per;
  return A.cat.servicios.filter(s => { const ks = CIE.clave(s.empresa); return ks.includes(k) || (corto.length >= 4 && ks.startsWith(corto)) || D.marcas.some(m => m.servicio_id === s.id && CIE.clave(m.empresa) === k); }).map(s => s.id);
}
function cierreDatos(emp, cfg) {
  const D = A.per, [desde, hasta] = rangoMes(A.mes), dias = []; for (let d = new Date(desde); d < hasta; d.setDate(d.getDate() + 1)) dias.push(new Date(d));
  const k = CIE.clave(emp), vkm = Number(cfg.vkm) || 0;
  const zonas = (cfg.srv || []).map(id => A.cat.servicios.find(s => s.id === id)).filter(Boolean).map(s => {
    const ms = D.marcas.filter(m => m.servicio_id === s.id).sort((a, b) => a.hora.localeCompare(b.hora));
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
    <div class="field full"><span>Servicios o zonas que entran en el cierre (cada uno va en su hoja)</span><div class="chips">${A.cat.servicios.filter(s => s.activo || (C.srv || []).includes(s.id)).map(s => `<label class="chip-o"><input type="checkbox" data-cie-srv="${s.id}"${(C.srv || []).includes(s.id) ? ' checked' : ''}> ${esc(s.empresa)}${s.vehiculo_id ? ' · ' + esc(V(s.vehiculo_id).patente) : ''}</label>`).join('')}</div></div>
    <label class="chk"><input type="checkbox" id="cieAutos"${C.autos ? ' checked' : ''}> Sumar los viajes en auto (vales) de esta empresa</label>
    <label class="chk"><input type="checkbox" id="cieAdic"${C.adic ? ' checked' : ''}> Sumar los viajes adicionales de este cliente</label>
  </div></div>
  ${R ? `${R.zonas.filter(z => z.sinKm).length ? `<div class="ask" style="margin:12px 0"><strong>Falta el km por servicio</strong> en ${R.zonas.filter(z => z.sinKm).map(z => esc(z.s.empresa)).join(', ')}: sin eso, esas hojas salen en 0 km. Cargalo en Configuración → Servicios (km de cada viaje o marca).</div>` : ''}
  ${!R.vkm ? '<div class="ask" style="margin:12px 0">Cargá el <strong>valor del km</strong> para calcular el importe. Queda guardado para la próxima vez.</div>' : ''}
  <div class="scroll"><table><thead><tr><th>Hoja</th><th class="n">Días con servicio</th><th class="n">Viajes / marcas</th><th class="n">Km</th><th class="n">Importe</th></tr></thead><tbody>
  ${R.zonas.map(z => `<tr><td><strong>${esc(z.s.empresa)}</strong>${z.s.vehiculo_id ? ` ${PLATE(V(z.s.vehiculo_id).patente)}` : ''}</td><td class="n">${z.filas.filter(f => f.del.length).length}</td><td class="n">${z.viajes}</td><td class="n">${nf(z.km, 1)}</td><td class="n">${money(z.km * R.vkm)}</td></tr>`).join('')}
  ${C.autos ? `<tr><td>Viajes en auto (vales)</td><td class="n">${new Set(R.vales.map(v => diaKey(new Date(v.inicio)))).size}</td><td class="n">${R.vales.length}</td><td class="n">${nf(R.kmV, 1)}</td><td class="n">${money(R.kmV * R.vkm)}</td></tr>` : ''}
  ${C.adic ? `<tr><td>Viajes adicionales</td><td class="n">${new Set(R.adic.map(v => diaKey(new Date(v.inicio)))).size}</td><td class="n">${R.adic.length}</td><td class="n">${nf(R.kmA, 1)}</td><td class="n">${money(R.kmA * R.vkm)}</td></tr>` : ''}
  ${!R.zonas.length && !C.autos && !C.adic ? '<tr><td class="empty" colspan="5">Elegí al menos un servicio o zona.</td></tr>' : ''}
  </tbody><tfoot><tr><td><strong>Total certificación</strong></td><td></td><td></td><td class="n"><strong>${nf(R.kmTot, 1)}</strong></td><td class="n"><strong>${money(R.importe)}</strong></td></tr></tfoot></table></div>` : ''}`;
}
function cierreCfg(e) { const g = CIE.guardado(e); return { vkm: g.vkm || '', srv: g.srv || cierreSugeridos(e), autos: g.autos ?? true, adic: g.adic ?? false }; }
function cierreLeer() { const C = A.cie; C.vkm = $('#cieVkm').value; C.srv = [...document.querySelectorAll('[data-cie-srv]:checked')].map(x => x.dataset.cieSrv); C.autos = $('#cieAutos').checked; C.adic = $('#cieAdic').checked; CIE.guardar(C.emp, { vkm: C.vkm, srv: C.srv, autos: C.autos, adic: C.adic }); }
document.addEventListener('change', e => {
  if (A.tab !== 'cierre' || !e.target.closest || !e.target.closest('#pane')) return;
  if (e.target.id === 'cieEmp') { const v = e.target.value; A.cie = { emp: v, ...cierreCfg(v) }; renderPanel(); return; }
  if (e.target.matches('#cieVkm,#cieAutos,#cieAdic,[data-cie-srv]')) { cierreLeer(); renderPanel(); }
});

/* ---------- Excel ---------- */
async function cierreExcel() {
  try {
    cierreLeer(); const R = cierreDatos(A.cie.emp, A.cie); if (!R.zonas.length && !R.vales.length && !R.adic.length) { toast('No hay nada para el cierre: elegí servicios o zonas con marcas en el mes.', 6000); return; }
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
    wb.SheetNames.unshift(wb.SheetNames.pop());
    XLSX.writeFile(wb, `Cierre ${R.emp.replace(/[^\p{L}\p{N} _.-]/gu, '').trim()} ${MES}.xlsx`.replace(/\s+/g, ' '));
  } catch (e) { console.error(e); toast('No se pudo armar el Excel: ' + traducirError(e), 6000); } finally { cargando(false); }
}
Object.assign(accPanel, { cierreExcel });
