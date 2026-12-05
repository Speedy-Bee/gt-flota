// GT Flota · Lupa del panel: ficha de un chofer, una patente o una empresa en el mes elegido
// (turnos, viajes, tramos, adicionales, combustible, servicios, novedades, checks, relevos y cambios, todo junto)

const FI = {
  // Mismo chofer aunque esté escrito con otro orden, mayúsculas o acentos ("Hugo Romero" = "ROMERO HUGO")
  nom: s => normNom(s).split(' ').filter(Boolean).sort().join(' '),
  tipos: { veh: 'Patente', ch: 'Chofer', emp: 'Empresa' },
  fyh: d => d ? fFecha(d) + ' ' + fHora(d) : '',
  horas: (a, b) => a && b ? (new Date(b) - new Date(a)) / 36e5 : 0
};

/* ---------- buscar ---------- */
function fichaNombres() {
  const D = A.per || {}, s = new Map(), add = n => { n = String(n || '').trim(); if (n.length > 1 && !s.has(FI.nom(n))) s.set(FI.nom(n), n); };
  A.cat.vehiculos.forEach(v => add(v.chofer_nombre));
  ['turnos', 'vales', 'cargas', 'marcas', 'checks', 'novedades', 'usos', 'adicionales', 'cambios'].forEach(k => (D[k] || []).forEach(x => add(x.chofer_nombre)));
  (D.relevos || []).forEach(r => { add(r.relevante_nombre); add(r.relevado_nombre); });
  return [...s.values()];
}
function fichaEmpresas() {
  const D = A.per || {}, s = new Map(), add = n => { n = String(n || '').trim(); if (n && !s.has(normNom(n))) s.set(normNom(n), n); };
  (A.cat.empresas || []).forEach(e => add(e.nombre)); (D.vales || []).forEach(v => add(v.empresa)); (D.marcas || []).forEach(m => add(m.empresa)); (D.adicionales || []).forEach(a => add(a.cliente));
  return [...s.values()];
}
function fichaOpciones(q) {
  const n = normNom(q), np = normPat(q), tok = n.split(' ').filter(Boolean); if (n.length < 2) return [];
  // Coincide si cada palabra buscada está en el texto, o se parece a una palabra del texto (un error de tipeo: "pralog" encuentra "Pralong")
  const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
  const parecido = (k, w) => k.length >= 4 && (lev(k, w) <= (k.length >= 7 ? 2 : 1) || lev(k, w.slice(0, k.length)) <= 1);
  const has = t => { const x = normNom(t), ws = x.split(/[^a-z0-9]+/).filter(Boolean); return tok.every(k => x.includes(k) || ws.some(w => parecido(k, w))); }, out = [];
  A.cat.vehiculos.filter(v => (np.length >= 2 && normPat(v.patente).includes(np)) || has(v.modelo || '')).forEach(v => out.push({ tipo: 'veh', val: v.id, tit: v.patente, sub: [v.modelo, v.chofer_nombre].filter(Boolean).join(' · ') }));
  fichaNombres().filter(has).sort((a, b) => a.localeCompare(b)).forEach(c => { const vs = A.cat.vehiculos.filter(v => FI.nom(v.chofer_nombre) === FI.nom(c)); out.push({ tipo: 'ch', val: c, tit: c, sub: vs.length ? 'Titular de ' + vs.map(v => v.patente).join(', ') : 'Chofer' }); });
  fichaEmpresas().filter(has).sort((a, b) => a.localeCompare(b)).forEach(e => out.push({ tipo: 'emp', val: e, tit: e, sub: 'Empresa o cliente' }));
  return out.slice(0, 14);
}
function lupaPintar(inp) {
  const box = inp.parentElement.querySelector('.lupa-res'); if (!box) return;
  const l = fichaOpciones(inp.value); inp._ops = l;
  box.hidden = !inp.value.trim();
  box.innerHTML = l.map((o, i) => `<button type="button" data-ficha="${i}"><span class="tag ${o.tipo === 'veh' ? 'b' : o.tipo === 'ch' ? 'p' : 'emp'}">${FI.tipos[o.tipo]}</span><span><strong>${esc(o.tit)}</strong><span class="small muted">${esc(o.sub || '')}</span></span></button>`).join('')
    || `<p class="small muted" style="margin:8px 10px">No encontré "${esc(inp.value)}". Probá con la patente (ej.: AF860HQ), un nombre o apellido, o una empresa.</p>`;
}
function abrirFicha(o) {
  A.ficha = { tipo: o.tipo, val: o.val }; try { localStorage.setItem('gtflota-ficha', JSON.stringify(A.ficha)); } catch (e) { }
  document.querySelectorAll('.lupa-res').forEach(b => b.hidden = true); document.querySelectorAll('input[data-lupa]').forEach(i => i.value = '');
  irTab('ficha');
}
document.addEventListener('input', e => { if (e.target.matches && e.target.matches('input[data-lupa]')) lupaPintar(e.target); });
document.addEventListener('focusin', e => { if (e.target.matches && e.target.matches('input[data-lupa]') && e.target.value.trim()) lupaPintar(e.target); });
document.addEventListener('keydown', e => {
  const i = e.target; if (!(i.matches && i.matches('input[data-lupa]'))) return;
  if (e.key === 'Enter') { e.preventDefault(); lupaPintar(i); if (i._ops && i._ops.length) abrirFicha(i._ops[0]); }
  if (e.key === 'Escape') { i.value = ''; lupaPintar(i); i.blur(); }
  if (e.key === 'ArrowDown') { const b = i.parentElement.querySelector('.lupa-res button'); if (b) { e.preventDefault(); b.focus(); } }
});
document.addEventListener('keydown', e => {
  const b = e.target.closest && e.target.closest('.lupa-res button'); if (!b) return;
  if (e.key === 'ArrowDown' && b.nextElementSibling) { e.preventDefault(); b.nextElementSibling.focus(); }
  if (e.key === 'ArrowUp') { e.preventDefault(); (b.previousElementSibling || b.closest('.lupa').querySelector('input')).focus(); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ficha]');
  if (b) { const i = b.closest('.lupa').querySelector('input[data-lupa]'), o = (i._ops || [])[Number(b.dataset.ficha)]; if (o) abrirFicha(o); return; }
  if (!e.target.closest('.lupa')) document.querySelectorAll('.lupa-res').forEach(x => x.hidden = true);
});
const lupaHTML = (id, grande) => `<div class="lupa${grande ? ' grande' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg><input id="${id}" data-lupa type="search" autocomplete="off" placeholder="Buscar chofer, patente o empresa" aria-label="Buscar chofer, patente o empresa"><div class="lupa-res" hidden></div></div>`;

/* ---------- armar la ficha ---------- */
function fichaDatos(f) {
  const D = A.per, esV = f.tipo === 'veh', esC = f.tipo === 'ch', esE = f.tipo === 'emp';
  const nC = esC ? FI.nom(f.val) : '', nE = esE ? normNom(f.val) : '';
  const m = x => esV ? x.vehiculo_id === f.val : esC ? FI.nom(CH(x)) === nC : false;
  const quien = x => esV ? CH(x) : V(x.vehiculo_id).patente, quienT = esV ? 'Chofer' : 'Patente';
  const empOk = e => normNom(e) === nE;
  const turnos = esE ? [] : D.turnos.filter(m).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const vales = D.vales.filter(x => esE ? empOk(x.empresa) : m(x)).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const adic = (D.adicionales || []).filter(x => esE ? empOk(x.cliente) : m(x)).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const srvDe = id => A.cat.servicios.find(s => s.id === id);
  const marcas = (D.marcas || []).filter(x => esE ? (empOk(x.empresa) || (srvDe(x.servicio_id) && normNom(srvDe(x.servicio_id).empresa).includes(nE))) : m(x));
  const cargas = esE ? [] : D.cargas.filter(m).sort((a, b) => a.hora.localeCompare(b.hora));
  const nov = esE ? [] : (D.novedades || []).filter(m).sort((a, b) => a.hora.localeCompare(b.hora));
  const checks = esE ? [] : (D.checks || []).filter(m).sort((a, b) => a.hora.localeCompare(b.hora));
  const usos = esE ? [] : (D.usos || []).filter(m).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const relev = esE ? [] : (D.relevos || []).filter(r => esV ? r.vehiculo_id === f.val || r.relevante_vehiculo_id === f.val || r.relevado_vehiculo_id === f.val : FI.nom(r.relevante_nombre) === nC || FI.nom(r.relevado_nombre) === nC);
  const camb = esE ? [] : (D.cambios || []).filter(c => esV ? c.vehiculo_id === f.val || c.vehiculo_propio_id === f.val : FI.nom(c.chofer_nombre) === nC);
  const kmT = t => t.fin && t.odo_fin != null ? t.odo_fin - t.odo_ini : 0, sum = (l, g) => l.reduce((a, x) => a + (Number(g(x)) || 0), 0);
  const tramos = vales.filter(v => v.tramo_libre), litros = sum(cargas, c => c.litros), importe = sum(cargas, c => c.importe);
  const S = [];
  // Resumen
  const kp = [];
  if (!esE) kp.push(['Turnos', nf(turnos.length)], ['Horas trabajadas', nf(sum(turnos, t => t.fin ? horasT(t) : 0), 1)], ['Km reales (odómetro)', nf(sum(turnos, kmT))]);
  kp.push(['Viajes (vales)', nf(vales.length)], ['Km en vales', nf(sum(vales, v => v.km))], ['Tramos cargados a mano', nf(tramos.length)], ['Viajes adicionales', nf(adic.length)]);
  if (marcas.length || !esE) kp.push(['Marcas de servicio', nf(marcas.length)]);
  if (!esE) kp.push(['Cargas de combustible', nf(cargas.length)], ['Litros', nf(litros, 1)], ['Importe combustible', money(importe)], ['Km fuera de turno', nf(sum(turnos, t => t.gap > 0 ? t.gap : 0) + sum(usos, u => u.odo_fin != null ? u.odo_fin - u.odo_ini : 0))], ['Novedades', nf(nov.length)], ['Checks pre-uso', nf(checks.length) + (checks.some(c => c.no_cumple > 0) ? ` (${checks.filter(c => c.no_cumple > 0).length} con fallas)` : '')], ['Relevos', nf(relev.length)], ['Cambios de vehículo', nf(camb.length)]);
  const otros = esV ? [...new Set([...turnos, ...vales, ...cargas].map(x => CH(x)).filter(Boolean))] : [...new Set([...turnos, ...vales, ...cargas, ...adic].map(x => V(x.vehiculo_id).patente).filter(Boolean))];
  // Viajes por recorrido
  if (vales.length) {
    const g = {}; vales.forEach(v => { const k = v.descripcion + '|' + (v.empresa || ''), o = g[k] = g[k] || { r: v.descripcion, e: v.empresa || '', n: 0, km: 0, libre: 0 }; o.n++; o.km += Number(v.km) || 0; if (v.tramo_libre && !v.recorrido_id) o.libre++; });
    S.push({ k: 'rec', tit: 'Viajes por recorrido', head: ['Recorrido', 'Empresa', 'Viajes', 'Km'], num: [2, 3], rows: Object.values(g).sort((a, b) => b.n - a.n || a.r.localeCompare(b.r)).map(o => [o.r + (o.libre ? ' (a mano, sin asignar)' : ''), o.e || '—', nf(o.n), nf(o.km)]), pie: ['Total', '', nf(vales.length), nf(sum(vales, v => v.km))] });
    if (esE) { const p = {}; vales.forEach(v => { const k = V(v.vehiculo_id).patente + '|' + CH(v), o = p[k] = p[k] || { pat: V(v.vehiculo_id).patente, ch: CH(v), n: 0, km: 0 }; o.n++; o.km += Number(v.km) || 0; }); S.push({ k: 'vxv', tit: 'Viajes por vehículo y chofer', head: ['Patente', 'Chofer', 'Viajes', 'Km'], num: [2, 3], rows: Object.values(p).sort((a, b) => b.n - a.n).map(o => [o.pat, o.ch, nf(o.n), nf(o.km)]) }); }
    S.push({ k: 'vales', tit: 'Vales (detalle)', abierto: false, head: ['N°', 'Fecha', 'Horario', esE ? 'Patente' : quienT, ...(esE ? ['Chofer'] : []), 'Recorrido', 'Empresa', 'Km', 'Pasaj.'], num: esE ? [7, 8] : [6, 7], rows: vales.map(v => [String(v.id), fFecha(v.inicio), fHora(v.inicio) + '–' + (v.fin ? fHora(v.fin) : 'en curso'), esE ? V(v.vehiculo_id).patente : quien(v), ...(esE ? [CH(v)] : []), v.descripcion + (v.tramo_libre ? ' (a mano)' : ''), v.empresa || '—', nf(v.km), String((v.pasajeros || []).length)]) });
  }
  if (turnos.length) S.push({ k: 'turnos', tit: 'Turnos', abierto: false, head: ['Fecha', quienT, 'Horario', 'Horas', 'Odómetro', 'Km reales', 'Fuera de turno'], num: [3, 5, 6], rows: turnos.map(t => [fFecha(t.inicio), quien(t), fHora(t.inicio) + '–' + (t.fin ? fHora(t.fin) : 'abierto'), t.fin ? nf(horasT(t), 1) : '', nf(t.odo_ini) + ' → ' + (t.fin ? nf(t.odo_fin) : '…'), t.fin ? nf(kmT(t)) : '', t.gap > 0 ? nf(t.gap) + ' km' : '']), pie: ['Total', '', '', nf(sum(turnos, t => t.fin ? horasT(t) : 0), 1), '', nf(sum(turnos, kmT)), ''] });
  if (adic.length) S.push({ k: 'adic', tit: 'Viajes adicionales', head: ['N°', 'Fecha', esE ? 'Patente' : quienT, 'Cliente', 'Recorrido', 'Km'], num: [5], rows: adic.map(x => [String(x.numero || ''), fFecha(x.inicio), esE ? V(x.vehiculo_id).patente : quien(x), x.cliente, [x.origen, x.destino].filter(Boolean).join(' → '), nf(kmAd(x))]), pie: ['Total', '', '', '', '', nf(sum(adic, kmAd))] });
  if (cargas.length) S.push({ k: 'comb', tit: 'Combustible', head: ['Fecha', quienT, 'Estación', 'Litros', 'Precio por litro', 'Importe', 'Odómetro'], num: [3, 4, 5, 6], rows: cargas.map(c => [FI.fyh(c.hora), quien(c), c.estacion || '', nf(c.litros, 2), c.precio_litro ? money(c.precio_litro) : '', money(c.importe), c.odometro ? nf(c.odometro) : '']), pie: ['Total', '', '', nf(litros, 2), litros ? money(importe / litros) : '', money(importe), ''] });
  if (marcas.length) { const g = {}; marcas.forEach(x => { const s = srvDe(x.servicio_id), k = s ? s.empresa : (x.tramo || 'Tramo sin nombre') + ' (a mano)', o = g[k] = g[k] || { k, ing: 0, sal: 0, ex: 0, km: 0 }; if (x.tipo === 'Ingreso') o.ing++; else if (x.tipo === 'Salida') o.sal++; else o.ex++; o.km += Number(x.km) || 0; }); S.push({ k: 'srv', tit: 'Servicios (marcas de ingreso, salida y extra)', head: ['Servicio o tramo', 'Ingresos', 'Salidas', 'Extras', 'Km'], num: [1, 2, 3, 4], rows: Object.values(g).map(o => [o.k, nf(o.ing), nf(o.sal), nf(o.ex), nf(o.km)]) }); }
  if (usos.length) S.push({ k: 'usos', tit: 'Usos fuera de turno declarados', head: ['Fecha', quienT, 'Motivo', 'Detalle', 'Km'], num: [4], rows: usos.map(u => [FI.fyh(u.inicio), quien(u), u.motivo || '', u.detalle || '', u.odo_fin != null ? nf(u.odo_fin - u.odo_ini) : 'en curso']) });
  if (nov.length) S.push({ k: 'nov', tit: 'Novedades', head: ['Fecha', quienT, 'Tipo', 'Descripción', 'Estado'], rows: nov.map(n => [FI.fyh(n.hora), quien(n), novTipo(n.tipo) + (n.emergencia ? ' (emergencia)' : ''), String(n.descripcion || '').slice(0, 140), n.revisada ? 'Revisada' + (n.nota_admin ? ': ' + n.nota_admin : '') : 'Sin revisar']) });
  if (checks.length) S.push({ k: 'chk', tit: 'Checks pre-uso', head: ['Fecha', quienT, 'Turno', 'Km', 'Puntos que no cumplen'], num: [3, 4], rows: checks.map(c => [FI.fyh(c.hora), quien(c), c.turno_laboral || '', c.km ? nf(c.km) : '', String(c.no_cumple || 0)]) });
  if (relev.length) S.push({ k: 'rel', tit: 'Relevos', head: ['Inicio', 'Vehículo', 'Relevante', 'Relevado', 'Horas', 'Motivo'], num: [4], rows: relev.map(r => [FI.fyh(r.inicio), r.patente || V(r.vehiculo_id).patente, r.relevante_nombre, r.relevado_nombre, r.fin ? nf(FI.horas(r.inicio, r.fin), 1) : 'en curso', r.motivo || '']) });
  if (camb.length) S.push({ k: 'camb', tit: 'Cambios de vehículo', head: ['Inicio', 'Chofer', 'De', 'A', 'Horas', 'Motivo'], num: [4], rows: camb.map(c => [FI.fyh(c.inicio), c.chofer_nombre || '', c.patente_propia || V(c.vehiculo_propio_id).patente, c.patente || V(c.vehiculo_id).patente, c.fin ? nf(FI.horas(c.inicio, c.fin), 1) : 'en curso', c.motivo || '']) });
  const v = esV ? V(f.val) : null;
  const titulo = esV ? v.patente : f.val, sub = esV ? [v.modelo, v.chofer_nombre ? 'titular ' + v.chofer_nombre : ''].filter(Boolean).join(' · ') : esC ? 'Chofer' : 'Empresa o cliente';
  const otrosTxt = otros.length ? (esV ? 'Choferes que lo usaron: ' : 'Vehículos que usó: ') + otros.join(', ') : '';
  return { titulo, sub, kp, S, otrosTxt, vacio: !turnos.length && !vales.length && !adic.length && !cargas.length && !marcas.length && !nov.length && !checks.length && !usos.length && !relev.length && !camb.length };
}

/* ---------- pantalla ---------- */
function pFicha() {
  const f = A.ficha || (() => { try { return JSON.parse(localStorage.getItem('gtflota-ficha') || 'null'); } catch (e) { return null; } })();
  const cab = `<div class="hdr"><h2>Buscar chofer, patente o empresa</h2></div>${lupaHTML('lupa2', true)}`;
  if (!f || (f.tipo === 'veh' && !A.cat.vehiculos.some(v => v.id === f.val))) return cab + `<p class="muted" style="margin-top:14px">Escribí una patente, un nombre o apellido, o una empresa, y elegilo de la lista. Vas a ver todo lo que hizo en el mes elegido arriba (Período): turnos, viajes, tramos, combustible, novedades y más.</p>`;
  A.ficha = f; const F = fichaDatos(f);
  const tabla = s => `<div class="scroll"><table><thead><tr>${s.head.map((h, i) => `<th${(s.num || []).includes(i) ? ' class="n"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r => `<tr>${r.map((c, i) => `<td${(s.num || []).includes(i) ? ' class="n"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>${s.pie ? `<tfoot><tr>${s.pie.map((c, i) => `<td${(s.num || []).includes(i) ? ' class="n"' : ''}><strong>${esc(c)}</strong></td>`).join('')}</tr></tfoot>` : ''}</table></div>`;
  return cab + `<div class="ficha-cab"><div><span class="tag ${f.tipo === 'veh' ? 'b' : f.tipo === 'ch' ? 'p' : 'emp'}">${FI.tipos[f.tipo]}</span><h2 style="margin:6px 0 2px">${f.tipo === 'veh' ? PLATE(F.titulo, true) : esc(F.titulo)}</h2><div class="small muted">${esc(F.sub)} · ${esc(nombreMes(A.mes))}</div>${F.otrosTxt ? `<div class="small" style="margin-top:4px">${esc(F.otrosTxt)}</div>` : ''}</div>
  <div class="rowacts"><button class="btn" data-a="fichaCopiar">Copiar para Excel</button><button class="btn p" data-a="fichaPDF">PDF de esta ficha</button></div></div>
  ${F.vacio ? `<p class="empty">No hay registros en ${esc(nombreMes(A.mes))}. Probá con otro mes en Período (arriba).</p>` : `<div class="ficha-kpis">${F.kp.map(([l, v]) => `<div class="kpi"><span class="small muted">${esc(l)}</span><b>${esc(v)}</b></div>`).join('')}</div>
  ${F.S.map(s => s.abierto === false ? `<details class="box ficha-sec"><summary><h3>${esc(s.tit)} <span class="muted small">(${s.rows.length})</span></h3></summary>${tabla(s)}</details>` : `<div class="box ficha-sec"><h3>${esc(s.tit)}</h3>${tabla(s)}</div>`).join('')}`}`;
}
Object.assign(accPanel, {
  fichaCopiar: () => { const F = fichaDatos(A.ficha), t = [`${F.titulo}\t${F.sub}\t${nombreMes(A.mes)}`, '', 'Resumen', ...F.kp.map(r => r.join('\t'))]; F.S.forEach(s => { t.push('', s.tit, s.head.join('\t'), ...s.rows.map(r => r.join('\t'))); if (s.pie) t.push(s.pie.join('\t')); }); copiar(t.join('\n')); },
  fichaPDF: () => pdfFicha(A.ficha)
});

/* ---------- PDF ---------- */
async function pdfFicha(f) {
  cargando(true, 'Armando el informe…');
  try {
    const F = fichaDatos(f), doc = nuevoDoc(); let y = encabezado(doc, 'Informe de ' + FI.tipos[f.tipo].toLowerCase() + ': ' + F.titulo, nombreMes(A.mes));
    if (F.sub) { doc.setFontSize(9.5); doc.text(pt(F.sub), 14, y); y += 5; }
    if (F.otrosTxt) { doc.setFontSize(9); doc.text(doc.splitTextToSize(pt(F.otrosTxt), 182), 14, y); y += 6; }
    const half = Math.ceil(F.kp.length / 2), kb = []; for (let i = 0; i < half; i++) kb.push([...(F.kp[i] || ['', '']), ...(F.kp[i + half] || ['', ''])]);
    y = seccion(doc, y + 2, 'Resumen del mes');
    doc.autoTable({ ...tablaBase, startY: y, theme: 'grid', body: kb.map(r => r.map(pt)), columnStyles: { 0: { fontStyle: 'bold', cellWidth: 52 }, 1: { halign: 'right' }, 2: { fontStyle: 'bold', cellWidth: 52 }, 3: { halign: 'right' } } });
    y = doc.lastAutoTable.finalY + 8;
    if (F.vacio) { doc.setFontSize(10); doc.text(pt('No hay registros en este mes.'), 14, y); }
    F.S.forEach(s => { y = seccion(doc, y, s.tit); y = tabla(doc, y, s.head, s.pie ? [...s.rows, s.pie] : s.rows, { columnStyles: numCols(s.num || []), styles: { ...tablaBase.styles, fontSize: s.head.length > 7 ? 7.5 : 8.5 }, didParseCell: d => { if (s.pie && d.section === 'body' && d.row.index === s.rows.length) d.cell.styles.fontStyle = 'bold'; } }); });
    guardarPDF(doc, `informe-${f.tipo === 'veh' ? 'patente' : f.tipo === 'ch' ? 'chofer' : 'empresa'}-${String(F.titulo).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}-${A.mes}.pdf`);
  } catch (e) { console.error(e); toast('No se pudo generar el PDF: ' + traducirError(e), 6000); }
  finally { cargando(false); }
}
