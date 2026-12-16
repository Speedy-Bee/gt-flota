'use strict';
/* GT Flota 1.0.0 · panel de administración */

const ESC = ['0 – 3.000 km', '3.001 – 3.500 km', '3.501 – 4.000 km', '4.001 – 4.500 km', '4.501 – 5.000 km'], TOPE = [3000, 3500, 4000, 4500, 5000];
const TABS = [['control', 'Control'], ['ficha', 'Buscar chofer o patente'], ['estr', 'Reconocimientos'], ['sitrack', 'Sitrack (GPS)'], ['mapa', 'Mapa en vivo'], ['turnos', 'Turnos y km'], ['fuera', 'Fuera de turno'], ['checks', 'Checks pre-uso'], ['vales', 'Vales'], ['adic', 'Viajes adicionales'], ['comb', 'Combustible'], ['nov', 'Novedades'], ['relev', 'Relevos'], ['camb', 'Cambios de vehículo'], ['charlas', 'Charlas de seguridad'], ['serv', 'Servicios fijos'], ['liq', 'Liquidación Arauco'], ['cierre', 'Cierre por empresa'], ['tar', 'Tarifario'], ['inf', 'Informes PDF'], ['cfgv', 'Vehículos y choferes'], ['cfgr', 'Recorridos'], ['cfge', 'Empresas'], ['cfgs', 'Servicios (config.)']];
const GRUPOS = { op: ['control', 'ficha', 'estr', 'sitrack', 'mapa', 'turnos', 'fuera', 'checks', 'vales', 'adic', 'comb', 'nov', 'relev', 'camb', 'charlas'], cli: ['serv', 'liq', 'cierre', 'tar'], inf: ['inf'], cfg: ['cfgv', 'cfgr', 'cfge', 'cfgs'] };
// Menú lateral en grupos desplegables
const SECCIONES = [['vivo', 'Tiempo real', ['control', 'mapa', 'sitrack']], ['oper', 'Operación', ['turnos', 'fuera', 'checks', 'vales', 'adic', 'comb', 'nov']],
  ['chof', 'Choferes', ['ficha', 'relev', 'camb', 'charlas', 'estr']], ['cli', 'Clientes', ['serv', 'liq', 'cierre', 'tar']], ['inf', 'Informes', ['inf']], ['cfg', 'Configuración', ['cfgv', 'cfgr', 'cfge', 'cfgs']]];
const SEC_ICO = { vivo: 'radio', oper: 'viaje', chof: 'relevo', cli: 'empresas', inf: 'informes', cfg: 'fuera' };
// Ícono estilo iPhone de cada sección (web/ico) y color de cada grupo del menú
const PANEL_ICO = { control: 'control', mapa: 'mapa', sitrack: 'radio', turnos: 'turnos-km', fuera: 'fuera', checks: 'checks', vales: 'viaje', adic: 'adicional', comb: 'combustible', nov: 'novedad',
  ficha: 'buscar', relev: 'relevo', camb: 'cambio', charlas: 'charlas', estr: 'estrellas', serv: 'servicio', liq: 'liquidacion', cierre: 'cierre', tar: 'tarifa', inf: 'informes', cfgv: 'vehiculos', cfgr: 'recorridos', cfge: 'empresas', cfgs: 'servcfg' };
const SEC_COLOR = { vivo: 'celeste', oper: 'naranja', chof: 'indigo', cli: 'verde', inf: 'grafito', cfg: 'violeta' };
const icoTab = (k, cls = '') => PANEL_ICO[k] ? `<span class="app-ico ${cls}"><img src="ico/${PANEL_ICO[k]}.png" alt=""></span>` : '';
const mesActual = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1); };
const rangoMes = m => { const [y, mm] = m.split('-').map(Number); return [new Date(y, mm - 1, 1), new Date(y, mm, 1)]; };
const nombreMes = m => { const [y, mm] = m.split('-').map(Number); return new Date(y, mm - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); };
const umbral = () => Number(A.cat.config.umbral_diferencia ?? 25);
const horasT = t => t.fin ? (new Date(t.fin) - new Date(t.inicio)) / 36e5 : 0;
const CH = x => (x && x.chofer_nombre) || V(x.vehiculo_id).chofer_nombre || '—';
const EDIT = x => x && x.editado ? `<span class="edit-tag" title="Editado por administración el ${fFechaL(x.editado)} ${fHora(x.editado)}">editado</span>` : '';
const itemNombre = k => (CHECK_ITEMS.find(i => i[0] === k) || [k, k])[1];
const noCumple = c => Object.entries(c.items || {}).filter(([, v]) => v === false).map(([k]) => itemNombre(k));
const finde = d => { const w = new Date(d).getDay(); return w === 0 || w === 6; };

/* ---------- cálculos sobre un conjunto de datos D ---------- */
function prep(D) {
  D.relevos = D.relevos || [];
  D.cambios = D.cambios || [];
  D.charlas = D.charlas || []; D.asistencias = D.asistencias || []; D.axc = {}; D.asistencias.forEach(a => (D.axc[a.charla_id] = D.axc[a.charla_id] || []).push(a));
  D.adicionales = D.adicionales || []; D.axt = {}; D.adicionales.forEach(x => { if (x.turno_id) (D.axt[x.turno_id] = D.axt[x.turno_id] || []).push(x); });
  D.usos = D.usos || []; D.gdec = {}; D.uxt = {};
  D.turnos.filter(t => t.gap > 0).forEach(t => {
    const a = t.odo_ini - t.gap, b = t.odo_ini, us = [];
    let km = 0; D.usos.forEach(u => { if (u.vehiculo_id !== t.vehiculo_id || u.odo_fin == null || u.inicio > t.inicio) return; const k = Math.min(u.odo_fin, b) - Math.max(u.odo_ini, a); if (k > 0 || (k === 0 && u.odo_fin === u.odo_ini && u.odo_ini >= a && u.odo_ini <= b)) { km += Math.max(0, k); us.push(u); D.uxt[u.id] = t.id; } });
    D.gdec[t.id] = { km: Math.min(km, t.gap), sin: Math.max(0, t.gap - km), usos: us };
  });
  D.novedades = D.novedades || []; D.nxt = {}; D.novedades.forEach(n => { if (n.turno_id) (D.nxt[n.turno_id] = D.nxt[n.turno_id] || []).push(n); });
  D.checks = D.checks || []; D.cxt = {}; D.checks.forEach(c => { if (c.turno_id) D.cxt[c.turno_id] = c; });
  D.vxt = {}; D.vales.forEach(v => { if (v.turno_id) (D.vxt[v.turno_id] = D.vxt[v.turno_id] || []).push(v); });
  D.txv = {}; D.turnos.forEach(t => (D.txv[t.vehiculo_id] = D.txv[t.vehiculo_id] || []).push(t));
  return D;
}
const kmAd = x => x.odo_fin != null ? x.odo_fin - x.odo_ini : 0;
function difTurno(D, t) { const kv = (D.vxt[t.id] || []).reduce((a, v) => a + Number(v.km), 0), ka = ((D.axt || {})[t.id] || []).reduce((a, x) => a + kmAd(x), 0), kr = t.fin ? t.odo_fin - t.odo_ini : 0; return { kv, ka, kr, d: kr - kv - ka, p: kv ? Math.round(((kr - ka) / kv - 1) * 100) : 0 }; }
const turnoAlerta = (D, t) => { if (!t.fin) return false; const x = difTurno(D, t); return x.p > umbral() && x.d > 20; };
function enUso(D, c) { const h = new Date(c.hora); return (D.usos || []).some(u => u.vehiculo_id === c.vehiculo_id && h >= new Date(u.inicio) && h <= (u.fin ? new Date(u.fin) : new Date())); }
function enTurno(D, c) { const ts = D.txv[c.vehiculo_id]; if (!ts || !ts.length) return true; const h = new Date(c.hora); return ts.some(t => h >= new Date(t.inicio) && h <= (t.fin ? new Date(t.fin) : new Date())) || enUso(D, c); }
function stats(D) {
  const m = {}; A.cat.vehiculos.forEach(v => m[v.id] = { v, adic: 0, kmAd: 0, gapDec: 0, gapSin: 0, usos: 0, kmUsos: 0, cfuera: 0, vales: 0, kmV: 0, kmO: 0, gap: 0, gaps: 0, lt: 0, imp: 0, kmd: 0, ltd: 0, turnos: 0, horas: 0, sinFoto: 0 });
  const g = id => m[id] || (m[id] = { v: V(id), adic: 0, kmAd: 0, gapDec: 0, gapSin: 0, usos: 0, kmUsos: 0, cfuera: 0, vales: 0, kmV: 0, kmO: 0, gap: 0, gaps: 0, lt: 0, imp: 0, kmd: 0, ltd: 0, turnos: 0, horas: 0, sinFoto: 0 });
  D.vales.forEach(x => { const o = g(x.vehiculo_id); o.vales++; if (x.fin && !x.foto) o.sinFoto++; });
  D.turnos.forEach(t => { const o = g(t.vehiculo_id); if (t.fin) { o.kmO += t.odo_fin - t.odo_ini; o.kmV += difTurno(D, t).kv; o.turnos++; o.horas += horasT(t); } if (t.gap > 0) { o.gap += t.gap; o.gaps++; const g = D.gdec[t.id]; if (g) { o.gapDec += g.km; o.gapSin += g.sin; } } });
  D.adicionales.forEach(x => { const o = g(x.vehiculo_id); o.adic++; o.kmAd += kmAd(x); });
  D.usos.forEach(u => { const o = g(u.vehiculo_id); o.usos++; if (u.odo_fin != null) o.kmUsos += u.odo_fin - u.odo_ini; });
  D.cargas.forEach(c => { if (!enTurno(D, c)) g(c.vehiculo_id).cfuera++; });
  D.marcas.forEach(x => { const o = g(x.vehiculo_id); if (!(D.txv[x.vehiculo_id] || []).length) { o.kmV += Number(x.km); o.kmO += Number(x.km); } });
  const cx = {}; D.cargas.forEach(c => { const o = g(c.vehiculo_id); o.lt += Number(c.litros); o.imp += Number(c.importe); (cx[c.vehiculo_id] = cx[c.vehiculo_id] || []).push(c); });
  Object.entries(cx).forEach(([vid, cs]) => { const l = cs.filter(c => c.odometro).sort((a, b) => a.odometro - b.odometro); for (let i = 1; i < l.length; i++) { const d = l[i].odometro - l[i - 1].odometro; if (d > 0 && d < 3000) { m[vid].kmd += d; m[vid].ltd += Number(l[i].litros); } } });
  Object.values(m).forEach(o => { o.kml = o.ltd ? o.kmd / o.ltd : 0; o.desv = o.kml ? Math.round((o.kml / o.v.consumo_ref - 1) * 100) || 0 : 0; o.dif = o.kmV ? Math.round(((o.kmO - o.kmAd) / o.kmV - 1) * 100) : 0; o.auto = o.v.tipo === 'auto'; });
  return m;
}
function alertas(D) {
  const a = [], st = stats(D);
  D.turnos.filter(t => t.gap < 0).forEach(t => a.push({ k: 'odomenor:' + t.id, t: 'gap', tit: 'Kilometraje menor al cierre anterior', txt: `El turno del ${fFecha(t.inicio)} a las ${fHora(t.inicio)} (${CH(t)}) empezó con el odómetro en ${nf(t.odo_ini)}, ${nf(-t.gap)} km menos que el cierre anterior (${nf(t.odo_ini - t.gap)}). Revisá cuál de los dos está mal cargado y corregilo.`, vid: t.vehiculo_id, turno: t.id }));
  D.turnos.filter(t => t.gap > 0).forEach(t => { const g = D.gdec[t.id] || { km: 0, sin: t.gap, usos: [] }; if (g.sin <= 2) return; a.push({ k: 'gap:' + t.id, t: 'gap', tit: `${nf(g.sin)} km fuera de turno sin justificar`, txt: `El turno del ${fFecha(t.inicio)} empezó con el odómetro en ${nf(t.odo_ini)}, ${nf(t.gap)} km más que el cierre anterior.${g.km ? ` El chofer declaró ${nf(g.km)} km (${g.usos.map(u => usoMotivo(u.motivo).toLowerCase()).join(', ')}).` : ' No declaró ningún uso fuera de turno.'}`, vid: t.vehiculo_id, turno: t.id, fuera: 1 }); });
  D.vales.filter(v => v.tramo_libre && !v.recorrido_id).forEach(v => a.push({ k: 'tramo:' + v.id, t: 'tramo', tit: 'Tramo cargado a mano: ' + v.descripcion, txt: `Vale N° ${v.id} del ${fFecha(v.inicio)} a las ${fHora(v.inicio)}${Number(v.km) > 0 || v.empresa ? ` (el chofer cargó ${[Number(v.km) > 0 ? nf(v.km) + ' km' : '', v.empresa ? 'para ' + v.empresa : ''].filter(Boolean).join(', ')})` : ''}. No estaba en la lista de recorridos: asignale uno (o crealo con sus km) para que sume en la liquidación.`, vid: v.vehiculo_id, ch: v.chofer_nombre, asigVale: v.id }));
  D.marcas.filter(m => !m.servicio_id).forEach(m => a.push({ k: 'tramo:m' + m.id, t: 'tramo', tit: 'Servicio no listado: ' + (m.tramo || 'sin nombre'), txt: `${m.tipo} del ${fFecha(m.hora)} a las ${fHora(m.hora)}${Number(m.km) > 0 || m.empresa ? ` (el chofer cargó ${[Number(m.km) > 0 ? nf(m.km) + ' km' : '', m.empresa ? 'para ' + m.empresa : ''].filter(Boolean).join(', ')})` : ''}. Asignalo a un servicio fijo (o crealo) para que sume en el informe de servicios.`, vid: m.vehiculo_id, ch: m.chofer_nombre, asigMarca: m.id }));
  D.charlas.filter(c => c.estado === 'programada' && new Date(c.fecha).getTime() + c.duracion_min * 6e4 < Date.now()).forEach(c => a.push({ k: 'cha:' + c.id, t: 'check', tit: 'Charla sin cerrar: ' + c.tema, txt: `Fue el ${fFecha(c.fecha)} a las ${fHora(c.fecha)}. Asistencia registrada: ${(D.axc[c.id] || []).length} de ${convocadosDe(c).length}. Revisá la asistencia y marcala como realizada.`, charla: c.id }));
  D.adicionales.filter(x => !x.fin && diaKey(x.inicio) < diaKey(new Date())).forEach(x => a.push({ k: 'adab:' + x.id, t: 'abierto', tit: 'Viaje adicional sin finalizar', txt: `N° ${x.numero} · ${x.cliente}, desde el ${fFecha(x.inicio)} a las ${fHora(x.inicio)}.`, vid: x.vehiculo_id }));
  D.cambios.filter(c => !c.fin && ((c.hasta_previsto && new Date(c.hasta_previsto) < new Date()) || (!c.hasta_previsto && Date.now() - new Date(c.inicio) > 2 * 864e5))).forEach(c => a.push({ k: 'cvab:' + c.id + ':' + (c.hasta_previsto || ''), t: 'abierto', tit: 'Cambio de vehículo sin terminar', txt: `${c.chofer_nombre} sigue usando ${c.patente}${c.titular_nombre ? ' (de ' + c.titular_nombre + ')' : ''} desde el ${fFecha(c.inicio)}${c.hasta_previsto ? '; era hasta el ' + fFecha(c.hasta_previsto) : ''}.`, vid: c.vehiculo_id, ch: c.chofer_nombre }));
  D.relevos.filter(r => !r.fin && diaKey(r.inicio) < diaKey(new Date())).forEach(r => a.push({ k: 'relab:' + r.id, t: 'abierto', tit: 'Relevo sin terminar', txt: `${r.relevante_nombre} reemplaza a ${r.relevado_nombre}, desde el ${fFecha(r.inicio)} a las ${fHora(r.inicio)}.`, vid: r.vehiculo_id, ch: r.relevante_nombre }));
  D.usos.filter(u => !u.fin && diaKey(u.inicio) < diaKey(new Date())).forEach(u => a.push({ k: 'uab:' + u.id, t: 'abierto', tit: 'Uso fuera de turno sin terminar', txt: `${usoMotivo(u.motivo)}, desde el ${fFecha(u.inicio)} a las ${fHora(u.inicio)}.`, vid: u.vehiculo_id, fuera: 1 }));
  D.turnos.filter(t => turnoAlerta(D, t)).forEach(t => { const x = difTurno(D, t); a.push({ k: 'dif:' + t.id + ':' + umbral(), t: 'dif', tit: `Turno con ${nf(x.d)} km sin vale (+${x.p} %)`, txt: `${fFecha(t.inicio)}: ${nf(x.kr)} km reales en el odómetro contra ${nf(x.kv)} km cargados en vales${x.ka ? ` y ${nf(x.ka)} km en viajes adicionales` : ''}.`, vid: t.vehiculo_id, turno: t.id }); });
  D.cargas.filter(c => !enTurno(D, c)).forEach(c => a.push({ k: 'comb:' + c.id, t: 'comb', tit: 'Carga de combustible fuera del turno', txt: `Ticket de ${nf(c.litros, 1)} L${c.estacion ? ' en ' + c.estacion : ''}, el ${fFecha(c.hora)} a las ${fHora(c.hora)}, fuera del horario de turno.`, vid: c.vehiculo_id, carga: c.id }));
  Object.values(st).filter(o => o.kml && o.desv < -15).forEach(o => a.push({ k: 'cons:' + o.v.id + ':' + A.mes, t: 'cons', tit: 'Consume más de lo esperado', txt: `Rinde ${nf(o.kml, 1)} km/L contra ${nf(o.v.consumo_ref, 1)} de referencia (${o.desv} %).`, vid: o.v.id }));
  D.checks.filter(c => c.no_cumple > 0).forEach(c => a.push({ k: 'chk:' + c.id, t: 'check', tit: `Check pre-uso: ${c.no_cumple} punto${c.no_cumple > 1 ? 's' : ''} no cumple${c.no_cumple > 1 ? 'n' : ''}`, txt: `${fFecha(c.hora)} ${fHora(c.hora)}: ${noCumple(c).join(', ')}.${c.observaciones ? ' Obs.: ' + c.observaciones : ''}`, vid: c.vehiculo_id, check: c.id }));
  const ultChk = {}; D.checks.forEach(c => { if (!ultChk[c.vehiculo_id] || c.hora > ultChk[c.vehiculo_id].hora) ultChk[c.vehiculo_id] = c; });
  Object.values(ultChk).filter(c => c.km_proximo_service && c.km).forEach(c => { const falta = c.km_proximo_service - c.km; if (falta <= 1000) a.push({ k: 'svc:' + c.vehiculo_id + ':' + c.km_proximo_service, t: falta <= 0 ? 'svc' : 'cons', tit: falta <= 0 ? 'Service vencido' : `Service próximo: faltan ${nf(falta)} km`, txt: `Último check: ${nf(c.km)} km · próximo service a los ${nf(c.km_proximo_service)} km.`, vid: c.vehiculo_id, check: c.id }); });
  D.turnos.filter(t => !D.cxt[t.id] && t.inicio >= '2026-12-01').forEach(t => a.push({ k: 'sinchk:' + t.id, t: 'foto', tit: 'Turno iniciado sin check pre-uso', txt: `${fFecha(t.inicio)} ${fHora(t.inicio)}.`, vid: t.vehiculo_id, turno: t.id }));
  D.turnos.filter(t => !t.fin && diaKey(t.inicio) < diaKey(new Date())).forEach(t => a.push({ k: 'ab:' + t.id, t: 'abierto', tit: 'Turno sin cerrar', txt: `Abierto desde el ${fFecha(t.inicio)} a las ${fHora(t.inicio)}.`, vid: t.vehiculo_id, turno: t.id }));
  D.cargas.filter(c => !c.foto).forEach(c => a.push({ k: 'tf:' + c.id, t: 'foto', tit: 'Ticket de combustible sin foto', txt: `${nf(c.litros, 1)} L · $ ${nf(c.importe, 2)} · ${fFecha(c.hora)} ${fHora(c.hora)}.`, vid: c.vehiculo_id }));
  const sf = {}; D.vales.filter(x => x.fin && !x.foto).forEach(x => sf[x.vehiculo_id] = (sf[x.vehiculo_id] || 0) + 1);
  const nsf = Object.values(sf).reduce((p, q) => p + q, 0);
  if (nsf) a.push({ k: 'vf:' + A.mes + ':' + nsf, t: 'foto', tit: `${nsf} vales sin foto firmada`, txt: 'Por chofer: ' + Object.entries(sf).sort((p, q) => q[1] - p[1]).map(([v, k]) => (V(v).chofer_nombre || V(v).patente) + ' ' + k).join(', ') + '.', vf: 1 });
  D.novedades.filter(n => !n.revisada).forEach(n => a.push({ k: 'nov:' + n.id, t: n.emergencia ? 'emer' : 'nov', tit: (n.emergencia ? 'EMERGENCIA: ' : 'Novedad: ') + novTipo(n.tipo), txt: `${fFecha(n.hora)} ${fHora(n.hora)}: ${n.descripcion}`, vid: n.vehiculo_id, nov: n.id, ch: n.chofer_nombre }));
  // carnet, VTV y seguro vencidos o por vencer (30 días)
  A.cat.vehiculos.filter(v => v.activo !== false).forEach(v => DOCS.forEach(D => { const e = estadoVence(v[D.vence]); if (e && (e.vencido || e.pronto)) a.push({ k: D.k + ':' + v.id + ':' + v[D.vence], t: e.vencido ? 'svc' : 'cons', tit: `${D.k === 'carnet' ? 'Carnet de conducir' : D.k === 'vtv' ? 'VTV' : 'Seguro'} ${e.vencido ? `vencid${D.fem ? 'a' : 'o'}` : 'vence ' + enDias(e.d)}`, txt: `${e.vencido ? 'Venció' : 'Vence'} el ${fFecha(v[D.vence] + 'T12:00')}.${D.k === 'seguro' && v.seguro_compania ? ' ' + v.seguro_compania + '.' : ''}`, vid: v.id, carnet: v.id }); }));
  const ord = { emer: -1, tramo: -.5, svc: 0, nov: 1, check: 1, gap: 2, dif: 3, comb: 4, cons: 5, abierto: 6, foto: 7 };
  return a.filter(x => !D.revisadas.includes(x.k)).sort((p, q) => ord[p.t] - ord[q.t]);
}
function tarifaPara(f) { const k = diaKey(f); return A.cat.tarifas.filter(t => t.desde <= k).sort((a, b) => a.desde.localeCompare(b.desde)).pop() || A.cat.tarifas[0]; }
function liq(D, hasta, base) {
  const T = tarifaPara(new Date(hasta - 1)); if (!T) return { T: null, rows: [] };
  const rows = A.cat.vehiculos.filter(v => v.tipo === 'auto').map(v => {
    const tu = (D.txv[v.id] || []).filter(t => t.fin), vs = tu.flatMap(t => D.vxt[t.id] || []);
    const kmV = vs.filter(x => x.tipo === 'km').reduce((a, x) => a + Number(x.km), 0), kmO = tu.reduce((a, t) => a + t.odo_fin - t.odo_ini, 0);
    const km = base === 'odo' ? kmO : kmV, i = Math.max(0, TOPE.findIndex(x => km <= x)), excede = km > 5000, tramo = excede ? 4 : i;
    let hn = 0, h50 = 0, h100 = 0; tu.forEach(t => { const h = horasT(t); if (finde(t.inicio)) h100 += h; else { hn += Math.min(8, h); h50 += Math.max(0, h - 8); } });
    const ct = { celulosa: 0, piray: 0, gestion: 0 }; vs.forEach(x => { if (x.tipo !== 'km') ct[x.tipo]++; });
    const imKm = km * T.km[tramo], imH = hn * T.hn + h50 * T.h50 + h100 * T.h100, imC = ct.celulosa * T.celulosa + ct.piray * T.piray + ct.gestion * T.gestion;
    return { v, km, tramo, excede, hn, h50, h100, ct, imKm, imH, imC, total: imKm + imH + imC };
  }).filter(r => r.km || r.hn || r.h100 || r.imC);
  return { T, rows };
}
function servFact(D) {
  return A.cat.servicios.filter(s => s.activo).map(s => { const t = D.marcas.filter(x => x.servicio_id === s.id), ex = t.filter(x => x.tipo === 'Extra').length; return { s, ing: t.filter(x => x.tipo === 'Ingreso').length, sal: t.filter(x => x.tipo === 'Salida').length, ex, km: t.reduce((a, x) => a + Number(x.km), 0), total: Number(s.valor_mensual) + ex * Number(s.valor_extra) }; });
}

/* ---------- shell ---------- */
async function iniciarPanel() {
  A.tab = localStorage.getItem('gtflota-tab') || 'control'; if (!TABS.some(t => t[0] === A.tab)) A.tab = 'control';
  A.mes = mesActual(); A.lim = 60; A.f = {}; A.ubic = {}; A.base = localStorage.getItem('gtflota-base') || 'vales';
  $('#app').innerHTML = `
  <header class="top">
    <a class="brand" href="#" data-go="control">${GT_LOGO}</a>
    <div class="cliente"><div class="lbl">Período</div><div class="periodo"><button data-mes="-1" aria-label="Mes anterior">‹</button><input type="month" id="mes" value="${A.mes}" aria-label="Mes"><button data-mes="1" aria-label="Mes siguiente">›</button></div></div>
    <div class="user"><div><div class="un">${esc(A.perfil.nombre || 'Administración')}${A.db.demo ? ' · demo' : ''}</div><div class="clock" id="clock"></div></div><div class="av" aria-hidden="true">${esc((A.perfil.nombre || 'A')[0])}</div><button class="logout" id="btnSalir">Salir</button></div>
  </header>
  <nav class="toolbar" aria-label="Menú">
    ${[['op', 'Operación'], ['cli', 'Clientes'], ['inf', 'Informes'], ['cfg', 'Configuración']].map(([g, l]) => `<details class="dd"><summary>${l}</summary><div class="menu" data-g="${g}"></div></details>`).join('')}
    <button class="tb pri" data-go="mapa">${icoTab('mapa', 'mini')}Mapa en vivo</button>
    <button class="tb" data-go="inf">${icoTab('inf', 'mini')}Informe PDF</button>
    ${lupaHTML('lupa')}
  </nav>
  <section class="band"><div class="shell">
    <aside class="side"><div class="card"><div class="side-h">Panel de control</div><nav id="sidenav" aria-label="Secciones"></nav></div></aside>
    <div class="main">${A.db.demo ? '<p class="demo-note">Modo demo: datos de ejemplo guardados en este navegador.</p>' : ''}<div id="pane"></div></div>
  </div></section>
  <footer class="pie-cert">${certHTML()}</footer>`;
  $('#btnSalir').onclick = () => { clearInterval(A.relojT); salir(); };
  // Radio GT Flota desactivada (1.4.1): no se usa
  const tick = () => { const d = new Date(), c = $('#clock'); if (c) c.textContent = fFechaL(d) + ' ' + fHora(d); }; tick(); clearInterval(A.relojT); A.relojT = setInterval(tick, 30000);
  $('#mes').onchange = e => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { A.mes = e.target.value; cargarPeriodo(); } };
  document.querySelectorAll('.dd').forEach(d => d.addEventListener('toggle', () => { if (d.open) document.querySelectorAll('.dd[open]').forEach(x => { if (x !== d) x.open = false; }); }));
  if (!A.suscrito) {
    A.suscrito = true;
    let t; A.db.onCambios(() => { clearTimeout(t); t = setTimeout(() => { if (A.perfil && A.perfil.rol === 'admin' && !['tar', 'cfgv', 'cfgr', 'cfgs', 'inf', 'radio'].includes(A.tab) && $('#modal').hidden) cargarPeriodo(true); }, 1500); });
    A.db.onUbicacion(u => { A.ubic[u.vehiculo_id] = u; if (A.tab === 'mapa') mapaActualizar(u.vehiculo_id); });
  }
  try { (await A.db.ubicaciones()).forEach(u => A.ubic[u.vehiculo_id] = u); } catch (e) { console.warn(e); }
  await cargarPeriodo();
}
async function cargarPeriodo(silencioso) {
  const [d, h] = rangoMes(A.mes); A.desde = d; A.hasta = h;
  if (!silencioso) cargando(true, 'Cargando datos…');
  try { A.per = prep(await A.db.periodo(d.toISOString(), h.toISOString())); }
  catch (e) { toast(traducirError(e), 6000); A.per = A.per || prep({ turnos: [], vales: [], marcas: [], cargas: [], revisadas: [] }); }
  finally { if (!silencioso) cargando(false); }
  avisarEmergencias();
  renderPanel();
}
/* Aviso al instante cuando llega una emergencia nueva mientras el panel está abierto */
function avisarEmergencias() {
  const em = A.per.novedades.filter(n => n.emergencia && !n.revisada), prev = A.emVistas;
  A.emVistas = new Set(em.map(n => String(n.id)));
  if (!prev) return;
  const nuevas = em.filter(n => !prev.has(String(n.id)));
  if (!nuevas.length) return;
  const n = nuevas[nuevas.length - 1], v = V(n.vehiculo_id);
  toast(`EMERGENCIA · ${v.patente} · ${CH(n)}: ${novTipo(n.tipo)}. Mirala en Control o en Novedades.`, 15000);
  try { navigator.vibrate && navigator.vibrate([300, 150, 300]); } catch (e) { }
  try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.frequency.value = 880; o.connect(g); g.connect(c.destination); g.gain.setValueAtTime(.25, c.currentTime); o.start(); o.stop(c.currentTime + .6); } catch (e) { }
}
function cuentas() {
  const D = A.per; return { control: [alertas(D).length, 'r'], mapa: [Object.values(A.ubic).filter(u => Date.now() - new Date(u.actualizado) < 180000).length, 'g'], turnos: [D.turnos.length], charlas: (() => { const n = D.charlas.filter(c => c.estado !== 'cancelada' && c.fecha >= new Date().toISOString()).length; return [n || D.charlas.length, '']; })(), adic: [D.adicionales.length], camb: [(D.cambios || []).filter(c => !c.fin).length || (D.cambios || []).length, (D.cambios || []).some(c => !c.fin) ? 'g' : ''], radio: [(GTRadio.estado.mensajes || []).filter(m => Date.now() - new Date(m.creado) < 36e5).length || '', 'g'], relev: [(D.relevos || []).filter(r => !r.fin).length || (D.relevos || []).length, (D.relevos || []).some(r => !r.fin) ? 'g' : ''], fuera: (() => { const n = D.turnos.filter(t => t.gap > 0 && (D.gdec[t.id] || {}).sin > 2).length; return [n || D.usos.length, n ? 'r' : '']; })(), checks: [D.checks.filter(c => c.no_cumple > 0).length || D.checks.length, D.checks.some(c => c.no_cumple > 0) ? 'r' : ''], vales: [D.vales.length], comb: [D.cargas.length], nov: (() => { const p = D.novedades.filter(n => !n.revisada).length; return [p || D.novedades.length, p ? 'r' : '']; })(), serv: [A.cat.servicios.filter(s => s.activo).length], liq: [''], tar: [A.cat.tarifas.length], inf: [''], cfgv: [A.cat.vehiculos.length], cfgr: [A.cat.recorridos.filter(r => r.activo).length], cfge: [(A.cat.empresas || []).filter(e => e.activo).length], ficha: [''], estr: [''], cierre: [''], sitrack: [''], cfgs: [A.cat.servicios.length] };
}
function renderPanel() {
  if (A.tab !== 'mapa' && A.map) { A.map.remove(); A.map = null; A.mk = {}; }
  const cn = cuentas(), lab = k => TABS.find(t => t[0] === k)[1], badge = k => `<span class="cnt ${cn[k][1] && cn[k][0] ? cn[k][1] : ''}">${cn[k][0] === '' ? '·' : cn[k][0]}</span>`;
  const abiertos = (() => { try { return JSON.parse(localStorage.getItem('gtflota-side') || 'null') || { vivo: true }; } catch (e) { return { vivo: true }; } })();
  $('#sidenav').innerHTML = SECCIONES.map(([s, t, ks]) => { const roj = ks.reduce((a, k) => a + (cn[k] && cn[k][1] === 'r' ? Number(cn[k][0]) || 0 : 0), 0), dentro = ks.includes(A.tab);
    return `<details class="sgrp ib-${SEC_COLOR[s]}" data-s="${s}"${dentro || abiertos[s] ? ' open' : ''}><summary><span class="app-ico grp"><img src="ico/${SEC_ICO[s]}.png" alt=""></span><span>${t}</span>${roj ? `<span class="cnt r">${roj}</span>` : ''}</summary>${ks.map(k => `<button data-go="${k}" aria-current="${A.tab === k}">${icoTab(k)}<span class="sl-t">${lab(k)}</span>${badge(k)}</button>`).join('')}</details>`; }).join('');
  $('#sidenav').querySelectorAll('details.sgrp').forEach(d => d.addEventListener('toggle', () => { const o = {}; $('#sidenav').querySelectorAll('details.sgrp').forEach(x => o[x.dataset.s] = x.open); try { localStorage.setItem('gtflota-side', JSON.stringify(o)); } catch (e) { } }));
  document.querySelectorAll('.dd .menu').forEach(m => m.innerHTML = GRUPOS[m.dataset.g].map(k => `<button data-go="${k}">${icoTab(k, 'mini')}<span style="flex:1">${lab(k)}</span>${badge(k)}</button>`).join(''));
  $('#mes').value = A.mes;
  const f = { control: pControl, mapa: pMapa, turnos: pTurnos, fuera: pFuera, checks: pChecks, vales: pVales, adic: pAdic, relev: pRelevos, camb: pCambios, radio: pRadio, charlas: pCharlas, comb: pComb, nov: pNov, serv: pServ, liq: pLiq, tar: pTar, inf: pInf, cfgv: pCfgV, cfgr: pCfgR, cfge: pCfgE, ficha: pFicha, estr: pEstr, cierre: pCierre, sitrack: pSitrack, cfgs: pCfgS }[A.tab];
  $('#pane').innerHTML = f();
  fotosRemotas($('#pane'));
  if (A.tab === 'mapa') mapaIniciar();
  if (A.tab === 'cfgv') cargarAccesos();
  marcarDesbordes(); setTimeout(marcarDesbordes, 400);
}
// Tablas más anchas que la pantalla: se les deja la barra de desplazamiento a la vista y la columna de botones fija a la derecha
function marcarDesbordes() { document.querySelectorAll('#pane .scroll').forEach(s => s.classList.toggle('desborda', s.scrollWidth > s.clientWidth + 2)); }
window.addEventListener('resize', () => { clearTimeout(marcarDesbordes.t); marcarDesbordes.t = setTimeout(marcarDesbordes, 150); });
const alertaHTML = a => `<div class="alert t-${a.t}">${a.vid ? PLATE(V(a.vid).patente) : '<span></span>'}<div><strong>${esc(a.tit)}</strong><p>${esc(a.txt)}${a.vid ? ` <span class="muted">Chofer: ${esc(a.ch || V(a.vid).chofer_nombre || '—')}.</span>` : ''}</p></div><div class="acts">${a.nov ? `<button class="btn sm" data-a="verNov" data-id="${a.nov}">Ver novedad</button>` : ''}${a.carnet ? `<button class="btn sm" data-a="datosChofer" data-id="${a.carnet}">Ver documentos</button>` : ''}${a.check ? `<button class="btn sm" data-a="verCheck" data-id="${a.check}">Ver check</button>` : ''}${a.turno ? `<button class="btn sm" data-a="verTurno" data-id="${a.turno}">Ver turno</button>` : ''}${a.carga ? `<button class="btn sm" data-a="verCarga" data-id="${a.carga}">Ver ticket</button>` : ''}${a.vf ? '<button class="btn sm" data-a="valesSinFoto">Ver vales</button>' : ''}${a.fuera ? '<button class="btn sm" data-go="fuera">Ver fuera de turno</button>' : ''}${a.charla ? `<button class="btn sm" data-a="verCharla" data-id="${a.charla}">Ver asistencia</button>` : ''}${a.asigVale ? `<button class="btn sm p" data-a="asignarVale" data-id="${a.asigVale}">Asignar recorrido</button>` : ''}${a.asigMarca ? `<button class="btn sm p" data-a="asignarMarca" data-id="${a.asigMarca}">Asignar servicio</button>` : ''}<button class="btn sm" data-a="revisar" data-k="${esc(a.k)}">Marcar revisada</button></div></div>`;

function pControl() {
  const D = A.per, st = Object.values(stats(D)), al = alertas(D), au = st.filter(o => o.auto);
  const kmO = au.reduce((a, o) => a + o.kmO, 0), kmV = au.reduce((a, o) => a + o.kmV, 0), gap = st.reduce((a, o) => a + o.gap, 0), gaps = st.reduce((a, o) => a + o.gaps, 0), lt = st.reduce((a, o) => a + o.lt, 0);
  const flota = estadoFlota(D);
  return `<h2>Control · ${esc(nombreMes(A.mes))}</h2>
  <div class="kpis">
    <div class="kpi"><span class="small muted">Km reales (odómetro, autos)</span><b>${nf(kmO)}</b><span class="small muted">En vales: ${nf(kmV)}${kmV ? ` (${kmO >= kmV ? '+' : ''}${nf((kmO / kmV - 1) * 100, 1)} %)` : ''}</span></div>
    <div class="kpi ${gap ? 'w' : ''}"><span class="small muted">Km fuera de turno</span><b>${nf(gap)}</b><span class="small muted">en ${gaps} ${gaps === 1 ? 'ocasión' : 'ocasiones'}</span></div>
    <div class="kpi"><span class="small muted">Vales · turnos</span><b>${nf(D.vales.length)}</b><span class="small muted">${nf(D.turnos.length)} turnos · ${nf(lt)} L de combustible</span></div>
    <div class="kpi ${al.length ? 'w' : ''}"><span class="small muted">Alertas para revisar</span><b>${al.length}</b><span class="small muted">Odómetro, combustible y fotos</span></div>
  </div>
  <div class="cols"><div class="box"><h3>Alertas</h3>${al.map(alertaHTML).join('') || '<p class="empty">No hay alertas pendientes.</p>'}</div>
  <div class="box"><h3>Estado de la flota · en turno ahora (${flota.n})</h3>${flota.html || '<p class="empty">No hay nadie en turno en este momento.</p>'}</div></div>`;
}

/* Estado de la flota: solo los vehículos con un turno abierto, con lo que está haciendo cada uno */
const durTxt = d => { const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 6e4)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + m % 60 + ' min' : ''); };
const paxTxt = p => { const n = Array.isArray(p) ? p.length : Number(p) || 0; return n ? ` · ${n} ${n === 1 ? 'pasajero' : 'pasajeros'}` : ''; };
function estadoFlota(D) {
  const abiertos = D.turnos.filter(t => !t.fin).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const html = abiertos.map(t => {
    const v = V(t.vehiculo_id), u = A.ubic[t.vehiculo_id], ini = new Date(t.inicio);
    const desde = x => new Date(x) >= ini, del = l => (l || []).filter(x => x.vehiculo_id === t.vehiculo_id);
    const vc = del(D.vales).find(x => !x.fin), adc = del(D.adicionales).find(x => !x.fin), rel = (D.relevos || []).find(r => r.vehiculo_id === t.vehiculo_id && !r.fin);
    const vales = (D.vxt[t.id] || del(D.vales).filter(x => desde(x.inicio))).filter(x => x.fin), ult = vales.slice().sort((a, b) => a.fin.localeCompare(b.fin)).pop();
    const adics = del(D.adicionales).filter(x => x.fin && desde(x.inicio)), marcas = del(D.marcas).filter(x => desde(x.hora)), um = marcas[marcas.length - 1];
    const cargas = del(D.cargas).filter(x => desde(x.hora)), novs = del(D.novedades).filter(n => desde(n.hora) && !n.revisada), ck = D.cxt[t.id];
    const kmV = vales.reduce((a, x) => a + Number(x.km || 0), 0);
    // qué está haciendo ahora
    let tag, cl, ahora;
    if (adc) { tag = 'Viaje adicional'; cl = 'ad'; ahora = `<b>${esc(adc.cliente)}</b>: ${esc(adc.origen || '')}${adc.destino ? ' → ' + esc(adc.destino) : ''}${paxTxt(adc.pasajeros)} · desde las ${fHora(adc.inicio)} (${durTxt(adc.inicio)})`; }
    else if (vc) { tag = 'En viaje'; cl = 'b'; ahora = `<b>${esc(vc.descripcion)}</b>${vc.empresa ? ' · ' + esc(vc.empresa) : ''}${Number(vc.km) > 0 ? ' · ' + nf(vc.km) + ' km' : ''}${paxTxt(vc.pasajeros)} · desde las ${fHora(vc.inicio)} (${durTxt(vc.inicio)})`; }
    else { tag = 'Disponible'; cl = 'ok'; ahora = ult ? `Sin viaje en curso. El último (${esc(ult.descripcion)}) terminó a las ${fHora(ult.fin)}, hace ${durTxt(ult.fin)}.` : 'Todavía no hizo ningún viaje en este turno.'; }
    const linea = (k, x) => x ? `<div class="ef-l"><span class="ef-k">${k}</span><span>${x}</span></div>` : '';
    const gps = u ? (() => { const [c, txt] = estadoUbic(u); return `<span class="tag ${c === '' ? 'ok' : c === 'amb' ? 'a' : 'g'}">${esc(txt)}</span>${c === '' && u.velocidad != null ? ' ' + nf(u.velocidad) + ' km/h' : ''}`; })() : '<span class="muted">Sin datos</span>';
    const chofer = rel ? rel.relevante_nombre : CH(t);
    const orden = adc ? 0 : vc ? 1 : 2;
    return [orden, t.inicio, `<div class="ef${novs.some(n => n.emergencia) ? ' em' : ''}">
      <div class="ef-h">${PLATE(v.patente)}<div class="ef-n"><b>${esc(chofer)}</b><span class="small muted">${esc(v.modelo || '')}${rel ? ` · reemplaza a ${esc(rel.relevado_nombre)}` : ''}</span></div><span class="tag ${cl}">${tag}</span></div>
      ${linea('Ahora', ahora)}
      ${linea('Turno', `Desde las ${fHora(t.inicio)} (${durTxt(t.inicio)}) · odómetro inicial ${nf(t.odo_ini)} · ${vales.length} ${vales.length === 1 ? 'viaje' : 'viajes'}${kmV ? ` (${nf(kmV)} km)` : ''}${adics.length ? ` · ${adics.length} ${adics.length === 1 ? 'adicional' : 'adicionales'}` : ''}`)}
      ${linea('Servicios', um ? `${marcas.length} ${marcas.length === 1 ? 'marca' : 'marcas'}; la última: ${esc(um.tipo || '')} ${esc((SV(um.servicio_id) || {}).empresa || um.tramo || '')} a las ${fHora(um.hora)}` : '')}
      ${linea('Combustible', cargas.length ? cargas.map(c => `${nf(c.litros, 1)} L a las ${fHora(c.hora)}`).join(' · ') : '')}
      ${linea('Novedades', novs.length ? novs.map(n => `<span class="tag ${n.emergencia ? 'em' : 'a'}">${esc(novTipo(n.tipo))}</span>`).join(' ') : '')}
      ${linea('Estado', `Check ${ck ? (ck.no_cumple ? `<span class="tag w">${ck.no_cumple} no cumple</span>` : '<span class="tag ok">OK</span>') : '<span class="tag a">sin cargar</span>'} · GPS ${gps}`)}
      <div class="acts"><button class="btn sm" data-a="verTurno" data-id="${t.id}">Ver turno</button>${novs.map(n => `<button class="btn sm" data-a="verNov" data-id="${n.id}">Ver novedad</button>`).join('')}${ck ? `<button class="btn sm" data-a="verCheck" data-id="${ck.id}">Ver check</button>` : ''}<button class="btn sm" data-a="verEnMapa" data-id="${t.vehiculo_id}">Ver en el mapa</button></div>
    </div>`];
  }).sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])).map(x => x[2]).join('');
  return { n: abiertos.length, html };
}

/* ---------- mapa en vivo ---------- */
function estadoUbic(u) { if (!u) return ['off', 'Sin datos']; const s = (Date.now() - new Date(u.actualizado)) / 60000; return s < 3 ? ['', 'En línea'] : s < 20 ? ['amb', 'Sin señal hace ' + Math.round(s) + ' min'] : ['off', 'Última señal ' + hace(u.actualizado)]; }
function pMapa() {
  return `<div class="hdr"><h2>Mapa en vivo</h2><span class="small muted">Se actualiza solo. La ubicación la envía el celular del chofer mientras tiene el turno abierto.</span><button class="btn pri" style="margin-left:auto" id="btnSitrack" data-a="abrirSitrack" title="Muestra el portal de Sitrack al lado del mapa. Se entra con el usuario y la contraseña de Sitrack.">${sitrackTexto()}</button></div>
  <div class="mapwrap"><div id="map" role="application" aria-label="Mapa de vehículos"></div><div class="mlist" id="mlist"></div></div>`;
}
/* Sitrack al lado del mapa: en la app, pantalla dividida; en la web, una ventana aparte en la mitad derecha
   (Sitrack no permite mostrarse dentro de otra página). */
const enApp = () => !!(window.GT && GT.sitrack);
const sitrackVisible = () => enApp() && GT.sitrackVisible && GT.sitrackVisible();
const sitrackTexto = () => enApp() ? (sitrackVisible() ? 'Ocultar Sitrack' : 'Ver Sitrack al lado') : 'Abrir Sitrack al lado';
window.gtSitrack = () => { const b = $('#btnSitrack'); if (b) b.textContent = sitrackTexto(); setTimeout(() => A.map && A.map.invalidateSize(), 350); };
function abrirSitrack() {
  const url = 'https://www.sitrack.com.ar/site5/mainframe/';
  if (enApp()) { GT.sitrack(!sitrackVisible()); return; }
  const sw = screen.availWidth || 1280, sh = screen.availHeight || 800, sl = screen.availLeft || 0, st = screen.availTop || 0, an = Math.round(sw / 2);
  const w = window.open(url, 'gtSitrack', `popup=yes,left=${sl + sw - an},top=${st},width=${an},height=${sh}`);
  if (!w) { toast('El navegador bloqueó la ventana. Permití las ventanas emergentes para este sitio y volvé a tocar el botón.'); return; }
  w.focus();
  toast('Sitrack se abrió en una ventana a la derecha. Para verlas juntas, poné esta ventana en la mitad izquierda (tecla Windows + flecha izquierda).');
}
function mapaLista() {
  const el = $('#mlist'); if (!el) return;
  const vs = A.cat.vehiculos.filter(v => v.activo).sort((a, b) => (A.ubic[b.id] ? new Date(A.ubic[b.id].actualizado) : 0) - (A.ubic[a.id] ? new Date(A.ubic[a.id].actualizado) : 0));
  el.innerHTML = vs.map(v => { const u = A.ubic[v.id], [c, t] = estadoUbic(u), tu = A.per.turnos.find(x => x.vehiculo_id === v.id && !x.fin), fu = A.per.usos.find(x => x.vehiculo_id === v.id && !x.fin), fa = A.per.adicionales.find(x => x.vehiculo_id === v.id && !x.fin); return `<button data-a="mapVeh" data-id="${v.id}" aria-current="${A.selVeh === v.id}">${PLATE(v.patente)}<span>${esc(v.chofer_nombre)}</span><span class="st"><span class="tag ${c === '' ? 'ok' : c === 'amb' ? 'a' : 'g'}">${esc(t)}</span> ${u && u.velocidad != null && c === '' ? nf(u.velocidad) + ' km/h' : ''}${fa ? ' · viaje adicional' : tu ? ' · en turno' : fu ? ' · fuera de turno' : ''}</span></button>`; }).join('');
}
function mapaIniciar() {
  mapaLista();
  if (typeof L === 'undefined') { $('#map').innerHTML = '<p class="empty">No se pudo cargar el mapa.</p>'; return; }
  A.map = L.map('map', { zoomControl: true }).setView(DEMO_CENTRO, 11); A.mk = {};
  const cfgMapa = (window.GT_CONFIG && GT_CONFIG.mapa) || {};
  const capa = L.tileLayer(cfgMapa.url || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, referrerPolicy: 'strict-origin-when-cross-origin', attribution: cfgMapa.atribucion || '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(A.map);
  let errores = 0; const avisoMapa = txt => { if ($('#mapAviso')) return; const d = document.createElement('div'); d.id = 'mapAviso'; d.className = 'map-aviso'; d.innerHTML = txt; $('#map').appendChild(d); };
  if (location.protocol === 'file:' && !cfgMapa.url) { capa.remove(); avisoMapa('<strong>El fondo del mapa no se puede mostrar abriendo el panel como archivo.</strong><br>Los vehículos se ven igual (marcadores y lista). Para ver el mapa completo, abrí el panel desde su enlace web.'); }
  else capa.on('tileerror', () => { if (++errores === 6) avisoMapa('<strong>No se pudo cargar el fondo del mapa.</strong><br>Revisá la conexión a internet. Los vehículos se siguen viendo en la lista.'); });
  Object.keys(A.ubic).forEach(id => mapaActualizar(id, true));
  const pts = Object.values(A.ubic).map(u => [u.lat, u.lng]);
  if (pts.length > 1) A.map.fitBounds(pts, { padding: [40, 40], maxZoom: 14 }); else if (pts.length) A.map.setView(pts[0], 13);
  clearInterval(A.mapT); A.mapT = setInterval(() => { if (A.tab === 'mapa') { mapaLista(); Object.keys(A.mk).forEach(id => mapaActualizar(id, true)); } }, 30000);
}
function mapaActualizar(id, sinLista) {
  if (!A.map) return; const u = A.ubic[id], v = V(id); if (!u) return;
  const [c] = estadoUbic(u), html = `<span class="vmark ${c}">${esc(v.patente)}</span>`;
  const pop = `<strong>${esc(v.patente)}</strong> · ${esc(v.chofer_nombre)}<br>${u.velocidad != null ? nf(u.velocidad) + ' km/h · ' : ''}${hace(u.actualizado)}<br><a href="#" data-a="recorridoHoy" data-id="${id}">Ver recorrido de hoy</a>`;
  if (A.mk[id]) { A.mk[id].setLatLng([u.lat, u.lng]).setIcon(L.divIcon({ html, className: '', iconSize: null })); A.mk[id].setPopupContent(pop); }
  else A.mk[id] = L.marker([u.lat, u.lng], { icon: L.divIcon({ html, className: '', iconSize: null }) }).addTo(A.map).bindPopup(pop);
  if (!sinLista) mapaLista();
}
async function recorridoHoy(id) {
  const h = new Date(); h.setHours(0, 0, 0, 0);
  try {
    const p = await A.db.posiciones(id, h.toISOString(), new Date().toISOString());
    if (A.ruta) { A.ruta.remove(); A.ruta = null; }
    if (p.length < 2) { toast('Todavía no hay recorrido registrado hoy para este vehículo.'); return; }
    A.ruta = L.polyline(p.map(x => [x.lat, x.lng]), { color: '#ff6600', weight: 4, opacity: .85 }).addTo(A.map);
    A.map.fitBounds(A.ruta.getBounds(), { padding: [30, 30] });
    toast(`Recorrido de hoy: ${nf(kmRuta(p), 1)} km según el GPS del celular.`);
  } catch (e) { toast(traducirError(e)); }
}
async function recorridoRango(id, desde, hasta, titulo) {
  if (!A.map) { toast('Abrí el mapa para ver el recorrido.'); return; }
  try {
    const p = await A.db.posiciones(id, desde, hasta || new Date().toISOString());
    if (A.ruta) { A.ruta.remove(); A.ruta = null; }
    if (p.length < 2) { toast('No hay recorrido de GPS registrado para ese horario.'); return; }
    A.ruta = L.polyline(p.map(x => [x.lat, x.lng]), { color: '#9c3d94', weight: 4, opacity: .85 }).addTo(A.map);
    A.map.fitBounds(A.ruta.getBounds(), { padding: [30, 30] });
    toast(`${titulo}: ${nf(kmRuta(p), 1)} km según el GPS del celular.`, 6000);
  } catch (e) { toast(traducirError(e)); }
}
function kmRuta(p) { let k = 0; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], R = 6371, dLa = (b.lat - a.lat) * Math.PI / 180, dLo = (b.lng - a.lng) * Math.PI / 180, x = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLo / 2) ** 2; k += 2 * R * Math.asin(Math.sqrt(x)); } return k; }

/* ---------- tablas ---------- */
const selVeh = (id, val, soloAutos) => `<select id="${id}"><option value="">Todos los vehículos</option>${A.cat.vehiculos.filter(v => !soloAutos || v.tipo === 'auto').map(v => `<option value="${v.id}"${val === v.id ? ' selected' : ''}>${esc(v.patente)} · ${esc(v.chofer_nombre)}</option>`).join('')}</select>`;
const masBtn = tot => tot > A.lim ? `<button class="btn" style="margin-top:12px" data-a="mas">Ver más (${nf(tot - A.lim)} restantes)</button>` : '';
function pTurnos() {
  const D = A.per; let l = D.turnos.slice().sort((a, b) => b.inicio.localeCompare(a.inicio));
  if (A.f.veh) l = l.filter(t => t.vehiculo_id === A.f.veh);
  if (A.f.q === 'alertas') l = l.filter(t => turnoAlerta(D, t) || t.gap > 0);
  const tot = l.length;
  return `<h2>Turnos y km: odómetro contra vales</h2>
  <p class="small muted">Km reales = odómetro al cerrar menos odómetro al abrir. La diferencia normal con los vales son los km en vacío. Los km fuera de turno salen de comparar la apertura con el cierre anterior.</p>
  <div class="filters"><div><label for="fveh">Vehículo</label>${selVeh('fveh', A.f.veh)}</div>
  <div><label for="fq">Mostrar</label><select id="fq"><option value="">Todos los turnos</option><option value="alertas"${A.f.q === 'alertas' ? ' selected' : ''}>Solo con diferencias o km fuera de turno</option></select></div>
  <div><label for="umbral">Alertar si la diferencia supera (%)</label><input id="umbral" type="number" min="5" max="100" value="${umbral()}"></div></div>
  <p class="small muted">${nf(tot)} turnos</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Fecha</th><th>Chofer</th><th>Vehículo</th><th>Horario</th><th class="n">Horas</th><th>Odómetro</th><th class="n">Km reales</th><th class="n">Km en vales</th><th class="n">Diferencia</th><th class="n">Fuera de turno</th><th>Check</th><th>Fotos</th><th></th></tr></thead><tbody>
  ${l.slice(0, A.lim).map(t => { const x = difTurno(D, t), al = turnoAlerta(D, t), v = V(t.vehiculo_id), ck = D.cxt[t.id]; return `<tr><td class="nw">${fFecha(t.inicio)}${EDIT(t)}${finde(t.inicio) ? '<br><span class="tag a">Fin de semana</span>' : ''}</td><td>${esc(CH(t))}</td><td>${PLATE(v.patente)}</td><td class="nw">${fHora(t.inicio)}–${t.fin ? fHora(t.fin) : '<span class="tag b">abierto</span>'}</td><td class="n">${t.fin ? nf(horasT(t), 1) : ''}</td><td class="nw">${nf(t.odo_ini)} → ${t.fin ? nf(t.odo_fin) : '…'}</td><td class="n">${t.fin ? nf(x.kr) : ''}</td><td class="n">${nf(x.kv)}${x.ka ? `<div class="small muted">+ ${nf(x.ka)} adicional</div>` : ''}</td><td class="n">${t.fin ? `<span class="tag ${al ? 'w' : 'ok'}">${x.d >= 0 ? '+' : ''}${nf(x.d)} (${x.p} %)</span>` : ''}</td><td class="n">${t.gap > 0 ? `<span class="tag ${(A.per.gdec[t.id] || {}).sin <= 2 ? 'ok' : 'w'}" title="${(A.per.gdec[t.id] || {}).sin <= 2 ? 'Justificado con un uso fuera de turno declarado' : 'Sin justificar'}">${t.gap} km</span>` : ''}</td><td>${ck ? `<button class="btn sm" data-a="verCheck" data-id="${ck.id}">${ck.no_cumple ? `<span style="color:var(--warn)">${ck.no_cumple} no cumple</span>` : 'OK'}</button>` : '<span class="muted small">—</span>'}</td><td class="nw">${t.foto_ini ? `<button class="btn sm" data-a="foto" data-p="${esc(t.foto_ini)}" data-t="Tablero al iniciar">Inicio</button>` : ''} ${t.foto_fin ? `<button class="btn sm" data-a="foto" data-p="${esc(t.foto_fin)}" data-t="Tablero al cerrar">Cierre</button>` : ''}</td><td><div class="acts-c"><button class="btn sm" data-a="editTurno" data-id="${t.id}">Editar</button> <button class="btn sm" data-a="borrarReg" data-tabla="turnos" data-id="${t.id}">Borrar</button></div></td></tr>`; }).join('') || '<tr><td class="empty" colspan="13">No hay turnos en este período.</td></tr>'}
  </tbody></table></div>${masBtn(tot)}`;
}
function pChecks() {
  let l = A.per.checks.slice().sort((a, b) => b.hora.localeCompare(a.hora));
  if (A.f.veh) l = l.filter(c => c.vehiculo_id === A.f.veh);
  if (A.f.q === 'nocumple') l = l.filter(c => c.no_cumple > 0);
  const tot = l.length, nc = A.per.checks.filter(c => c.no_cumple > 0).length;
  return `<div class="hdr"><h2>Checks pre-uso</h2><button class="btn" data-a="copiarChecks">Copiar para Excel</button></div>
  <p class="small muted">El chofer completa el check antes de cada turno: es obligatorio para iniciarlo. ${nf(A.per.checks.length)} checks en el período, ${nf(nc)} con algún punto que no cumple.</p>
  <div class="filters"><div><label for="fveh">Vehículo</label>${selVeh('fveh', A.f.veh)}</div>
  <div><label for="fq">Mostrar</label><select id="fq"><option value="">Todos</option><option value="nocumple"${A.f.q === 'nocumple' ? ' selected' : ''}>Solo con puntos que no cumplen</option></select></div></div>
  <div class="scroll"><table class="stack"><thead><tr><th>Fecha</th><th>Vehículo</th><th>Chofer</th><th>Turno laboral</th><th class="n">Km</th><th>Service</th><th>Resultado</th><th>Observaciones</th><th></th></tr></thead><tbody>
  ${l.slice(0, A.lim).map(c => { const v = V(c.vehiculo_id), falta = c.km_proximo_service && c.km ? c.km_proximo_service - c.km : null; return `<tr><td class="nw">${fFecha(c.hora)} ${fHora(c.hora)}${EDIT(c)}</td><td>${PLATE(v.patente)}</td><td>${esc(CH(c))}</td><td>${esc(c.turno_laboral)}</td><td class="n">${c.km != null ? nf(c.km) : '—'}</td><td class="nw">${c.km_proximo_service ? `${nf(c.km_service || 0)} → ${nf(c.km_proximo_service)}${falta != null && falta <= 1000 ? ` <span class="tag ${falta <= 0 ? 'w' : 'a'}">${falta <= 0 ? 'vencido' : 'faltan ' + nf(falta)}</span>` : ''}` : '—'}</td><td>${c.no_cumple ? `<span class="tag w">${c.no_cumple} no cumple</span><div class="small">${esc(noCumple(c).join(', '))}</div>` : '<span class="tag ok">Todo cumple</span>'}</td><td>${esc(c.observaciones)}</td><td><div class="acts-c"><button class="btn sm" data-a="verCheck" data-id="${c.id}">Ver</button> <button class="btn sm" data-a="editCheck" data-id="${c.id}">Editar</button> <button class="btn sm" data-a="borrarReg" data-tabla="checks" data-id="${c.id}">Borrar</button></div></td></tr>`; }).join('') || '<tr><td class="empty" colspan="9">No hay checks en este período.</td></tr>'}
  </tbody></table></div>${masBtn(tot)}`;
}
function pVales() {
  let l = A.per.vales.slice().sort((a, b) => b.inicio.localeCompare(a.inicio));
  if (A.f.veh) l = l.filter(x => x.vehiculo_id === A.f.veh);
  if (A.f.q === 'sinfoto') l = l.filter(x => x.fin && !x.foto); if (A.f.q === 'curso') l = l.filter(x => !x.fin); if (A.f.q === 'cortos') l = l.filter(x => x.tipo !== 'km');
  if (A.f.n) l = l.filter(x => String(x.id).includes(A.f.n));
  if (A.f.emp) l = l.filter(x => (x.empresa || '-') === A.f.emp);
  const tot = l.length, km = l.reduce((a, x) => a + Number(x.km), 0);
  const pe = {}; A.per.vales.filter(x => !A.f.veh || x.vehiculo_id === A.f.veh).forEach(x => { const k = x.empresa || '-', o = pe[k] = pe[k] || { n: 0, km: 0 }; o.n++; o.km += Number(x.km) || 0; });
  const empOpts = Object.keys(pe).sort((a, b) => (a === '-') - (b === '-') || a.localeCompare(b));
  return `<h2>Vales</h2>
  <div class="filters"><div><label for="fveh">Vehículo</label>${selVeh('fveh', A.f.veh)}</div>
  <div><label for="fq">Mostrar</label><select id="fq"><option value="">Todos</option>${[['sinfoto', 'Sin foto'], ['curso', 'En curso'], ['cortos', 'Viajes cortos y gestiones']].map(([k, t]) => `<option value="${k}"${A.f.q === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
  <div><label for="femp">Empresa</label><select id="femp"><option value="">Todas</option>${empOpts.map(k => `<option value="${esc(k)}"${A.f.emp === k ? ' selected' : ''}>${k === '-' ? 'Sin empresa' : esc(k)}</option>`).join('')}</select></div>
  <div><label for="fn">Buscar N° de vale</label><input id="fn" inputmode="numeric" value="${esc(A.f.n || '')}"></div></div>
  ${empOpts.length > 1 || (empOpts[0] && empOpts[0] !== '-') ? `<div class="box"><h3>Por empresa</h3><div class="scroll"><table><thead><tr><th>Empresa</th><th class="n">Vales</th><th class="n">Km</th></tr></thead><tbody>${empOpts.map(k => `<tr><td>${k === '-' ? '<span class="tag a">Sin empresa</span>' : esc(k)}</td><td class="n">${nf(pe[k].n)}</td><td class="n">${nf(pe[k].km)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
  <p class="small muted">${nf(tot)} vales · ${nf(km)} km</p>
  <div class="scroll"><table class="stack"><thead><tr><th>N°</th><th>Fecha</th><th>Horario</th><th>Chofer</th><th>Vehículo</th><th>Recorrido</th><th class="n">Km</th><th>Pasajeros</th><th>Foto</th><th>Informe</th><th></th></tr></thead><tbody>
  ${l.slice(0, A.lim).map(x => { const v = V(x.vehiculo_id); return `<tr><td class="nw">${x.id}${EDIT(x)}</td><td class="nw">${fFecha(x.inicio)}</td><td class="nw">${fHora(x.inicio)}–${x.fin ? fHora(x.fin) : '<span class="tag p">en curso</span>'}</td><td>${esc(CH(x))}</td><td>${PLATE(v.patente)}</td><td>${esc(x.descripcion)}${tagEmp(x.empresa)}${x.tramo_libre && !x.recorrido_id ? ` <span class="tag libre">Tramo a mano</span> <button class="btn sm p" data-a="asignarVale" data-id="${x.id}">Asignar</button>` : ''}${tagAviso(x)}</td><td class="n">${nf(x.km)}</td><td>${(x.pasajeros || []).map(esc).join(', ')}</td><td>${x.foto ? `<button class="btn sm" data-a="foto" data-p="${esc(x.foto)}" data-t="Vale N° ${x.id}">Ver</button>` : x.fin ? '<span class="tag w">Falta</span>' : ''}</td><td>${x.fin ? `<button class="btn sm" data-a="pdfVale" data-id="${x.id}">PDF</button>` : ''}</td><td><div class="acts-c"><button class="btn sm" data-a="editVale" data-id="${x.id}">Editar</button> <button class="btn sm" data-a="borrarReg" data-tabla="vales" data-id="${x.id}">Borrar</button></div></td></tr>`; }).join('') || '<tr><td class="empty" colspan="11">No hay vales en este período.</td></tr>'}
  </tbody></table></div>${masBtn(tot)}`;
}
function pComb() {
  const D = A.per, l = D.cargas.slice().sort((a, b) => b.hora.localeCompare(a.hora));
  const tl = l.reduce((a, c) => a + Number(c.litros), 0), tp = l.reduce((a, c) => a + Number(c.importe), 0);
  return `<h2>Cargas de combustible</h2><p class="small muted">El chofer carga los litros y el precio por litro del surtidor; el total es litros × precio por litro. Cada carga se compara con el horario del turno de ese vehículo: si fue fuera del turno, aparece una alerta en Control.</p>
  <div class="kpis"><div class="kpi"><span class="small muted">Litros en el período</span><b>${nf(tl, 1)}</b><span class="small muted">${l.length} ${l.length === 1 ? 'carga' : 'cargas'}</span></div><div class="kpi"><span class="small muted">Total en pesos</span><b>$ ${nf(tp, 2)}</b><span class="small muted">${tl ? 'Promedio $ ' + nf(tp / tl, 2) + ' por litro' : ''}</span></div></div>
  <div class="scroll"><table class="stack"><thead><tr><th>Fecha</th><th>Vehículo</th><th>Chofer</th><th>Estación</th><th class="n">Litros</th><th class="n">Precio por litro</th><th class="n">Total</th><th class="n">Km tablero</th><th>Ticket</th><th>Horario</th><th>Ubicación</th><th></th></tr></thead><tbody>
  ${l.map(c => { const v = V(c.vehiculo_id); return `<tr><td class="nw">${fFecha(c.hora)} ${fHora(c.hora)}${EDIT(c)}</td><td>${PLATE(v.patente)}</td><td>${esc(CH(c))}</td><td>${esc(c.estacion)}</td><td class="n">${nf(c.litros, 2)}</td><td class="n">${c.precio_litro != null ? '$ ' + nf(c.precio_litro, 2) : c.litros ? '$ ' + nf(c.importe / c.litros, 2) : '—'}</td><td class="n"><strong>$ ${nf(c.importe, 2)}</strong></td><td class="n">${c.odometro ? nf(c.odometro) : '—'}</td><td>${c.foto ? `<button class="btn sm" data-a="foto" data-p="${esc(c.foto)}" data-t="Ticket ${fFecha(c.hora)} ${fHora(c.hora)}">Ver</button>` : '<span class="tag w">Falta</span>'}</td><td>${!enTurno(D, c) ? '<span class="tag w">Fuera del turno</span>' : enUso(D, c) ? '<span class="tag a">En uso declarado</span>' : '<span class="tag ok">Dentro del turno</span>'}</td><td>${c.lat ? `<a href="https://maps.google.com/?q=${c.lat},${c.lng}" target="_blank" rel="noopener">Ver mapa</a>` : '—'}</td><td><div class="acts-c"><button class="btn sm" data-a="editCarga" data-id="${c.id}">Editar</button> <button class="btn sm" data-a="borrarReg" data-tabla="cargas" data-id="${c.id}">Borrar</button></div></td></tr>`; }).join('') || '<tr><td class="empty" colspan="12">No hay cargas en este período.</td></tr>'}
  </tbody></table></div>`;
}
/* ---------- charlas de seguridad (ISO 9001) ---------- */
// CH_TIPOS está definido en app.js
const CH_EST = { programada: ['Programada', 'b'], realizada: ['Realizada', 'ok'], cancelada: ['Cancelada', ''] };
// Choferes convocados: los vehículos activos con chofer (todos, o los elegidos)
function convocadosDe(c) { const vs = A.cat.vehiculos.filter(v => v.activo !== false && v.chofer_nombre); return c.convocados ? vs.filter(v => c.convocados.includes(v.id)) : vs; }
const fechaCharla = c => `${['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][new Date(c.fecha).getDay()]} ${fFecha(c.fecha)} a las ${fHora(c.fecha)} hs`;
function textoCharla(c) {
  return `*GT Flota · ${CH_TIPOS[c.tipo] || 'Charla'}*\n*${c.tema}*\n📅 ${fechaCharla(c)} (${c.duracion_min} min)${c.lugar ? '\n📍 ' + c.lugar : ''}${c.disertante ? '\n👷 A cargo de ' + c.disertante : ''}${c.descripcion ? '\n\n' + c.descripcion : ''}\n\nEl día de la charla registrá tu asistencia en la app GT Flota: botón *Charlas de seguridad*, con una foto.`;
}
function textoCronograma(l) { return `*GT Flota · Cronograma de charlas de seguridad*\n\n${l.map(c => `• ${fechaCharla(c)}: *${c.tema}*${c.lugar ? ' (' + c.lugar + ')' : ''}`).join('\n')}\n\nLa asistencia se registra en la app GT Flota, botón *Charlas de seguridad*, con una foto.`; }
const waLink = t => 'https://wa.me/?text=' + encodeURIComponent(t);
function pCharlas() {
  const ahora = new Date().toISOString(), l = A.per.charlas.slice(), prox = l.filter(c => c.fecha >= ahora && c.estado !== 'cancelada').sort((a, b) => a.fecha.localeCompare(b.fecha));
  const mes = l.filter(c => c.fecha.slice(0, 7) === A.mes && c.fecha < ahora).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const hechas = mes.filter(c => c.estado !== 'cancelada'), pct = hechas.length ? Math.round(hechas.reduce((a, c) => a + (A.per.axc[c.id] || []).length / Math.max(1, convocadosDe(c).length), 0) / hechas.length * 100) : null;
  const fila = c => { const as = A.per.axc[c.id] || [], cv = convocadosDe(c), [et, ec] = CH_EST[c.estado] || ['', ''];
    return `<tr><td class="nw">${c.numero}</td><td class="nw">${fFecha(c.fecha)} ${fHora(c.fecha)}${EDIT(c)}</td><td><strong>${esc(c.tema)}</strong><div class="small muted">${esc(CH_TIPOS[c.tipo] || '')}${c.lugar ? ' · ' + esc(c.lugar) : ''}${c.disertante ? ' · ' + esc(c.disertante) : ''}</div></td><td>${c.convocados ? cv.length + ' choferes' : 'Todos (' + cv.length + ')'}</td><td class="n"><strong>${as.length}</strong> / ${cv.length}</td><td><span class="tag ${ec}">${et}</span></td>
    <td><div class="acts-c"><button class="btn sm p" data-a="verCharla" data-id="${c.id}">Asistencia</button> <a class="btn sm" href="${waLink(textoCharla(c))}" target="_blank" rel="noopener">WhatsApp</a> <button class="btn sm" data-a="pdfCharla" data-id="${c.id}">PDF</button> <button class="btn sm" data-a="formCharla" data-id="${c.id}">Editar</button> <button class="btn sm" data-a="borrarReg" data-tabla="charlas" data-id="${c.id}">Borrar</button></div></td></tr>`; };
  const head = '<thead><tr><th>N°</th><th>Fecha</th><th>Tema</th><th>Convocados</th><th class="n">Asistencia</th><th>Estado</th><th></th></tr></thead>';
  return `<div class="hdr"><h2>Charlas de seguridad y capacitaciones</h2><div class="rowacts"><a class="btn" href="${waLink(textoCronograma(prox))}" target="_blank" rel="noopener" ${prox.length ? '' : 'aria-disabled="true" style="pointer-events:none;opacity:.5"'}>Enviar cronograma por WhatsApp</a><button class="btn p" data-a="formCharla">Programar charla</button></div></div>
  <p class="small muted">Registro para ISO 9001. Programá la charla y mandá el aviso a los choferes. El día de la charla, cada chofer registra su asistencia en la app con una foto (desde una hora antes hasta 6 horas después de terminada). Vos podés cargar asistencias a mano, subir fotos del evento y descargar el registro en PDF.</p>
  <div class="kpis"><div class="kpi"><span class="small muted">Próximas</span><b>${prox.length}</b><span class="small muted">${prox[0] ? 'la próxima: ' + fFecha(prox[0].fecha) : 'sin programar'}</span></div><div class="kpi"><span class="small muted">Realizadas en ${esc(nombreMes(A.mes))}</span><b>${hechas.length}</b><span class="small muted">${hechas.filter(c => c.estado === 'programada').length ? hechas.filter(c => c.estado === 'programada').length + ' sin cerrar' : 'todas cerradas'}</span></div><div class="kpi ${pct != null && pct < 80 ? 'w' : ''}"><span class="small muted">Asistencia promedio</span><b>${pct != null ? pct + ' %' : '—'}</b><span class="small muted">de los convocados</span></div></div>
  <div class="box"><h3>Próximas</h3><div class="scroll"><table class="stack">${head}<tbody>${prox.map(fila).join('') || '<tr><td class="empty" colspan="7">No hay charlas programadas. Tocá "Programar charla".</td></tr>'}</tbody></table></div></div>
  <div class="box"><h3>Realizadas · ${esc(nombreMes(A.mes))}</h3><div class="scroll"><table class="stack">${head}<tbody>${mes.map(fila).join('') || '<tr><td class="empty" colspan="7">No hubo charlas en este período.</td></tr>'}</tbody></table></div></div>`;
}
function pAdic() {
  let l = A.per.adicionales.slice().sort((a, b) => b.inicio.localeCompare(a.inicio));
  if (A.f.veh) l = l.filter(x => x.vehiculo_id === A.f.veh);
  if (A.f.cli) l = l.filter(x => x.cliente === A.f.cli);
  const clis = [...new Set(A.per.adicionales.map(x => x.cliente))].sort((a, b) => a.localeCompare(b));
  const km = l.reduce((a, x) => a + kmAd(x), 0), pas = l.reduce((a, x) => a + (x.pasajeros || []).length, 0);
  const pc = {}; l.forEach(x => { const c = pc[x.cliente] = pc[x.cliente] || { n: 0, km: 0, pas: 0, veh: new Set() }; c.n++; c.km += kmAd(x); c.pas += (x.pasajeros || []).length; c.veh.add(V(x.vehiculo_id).patente); });
  return `<div class="hdr"><h2>Viajes adicionales · ${esc(nombreMes(A.mes))}</h2><button class="btn" data-a="copiarAdic">Copiar para Excel</button></div>
  <p class="small muted">Viajes para otros clientes (no Arauco) que registran los choferes durante el turno. Los km salen del odómetro al salir y al llegar, y se descuentan de la diferencia de km del turno.</p>
  <div class="filters"><div><label for="fveh">Vehículo</label>${selVeh('fveh', A.f.veh)}</div>
  <div><label for="fcli">Cliente</label><select id="fcli"><option value="">Todos los clientes</option>${clis.map(c => `<option${A.f.cli === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div></div>
  <div class="kpis"><div class="kpi"><span class="small muted">Viajes adicionales</span><b>${nf(l.length)}</b><span class="small muted">${l.filter(x => !x.fin).length ? l.filter(x => !x.fin).length + ' en curso' : 'todos finalizados'}</span></div><div class="kpi"><span class="small muted">Km</span><b>${nf(km)}</b><span class="small muted">según odómetro</span></div><div class="kpi"><span class="small muted">Pasajeros</span><b>${nf(pas)}</b><span class="small muted">cargados por los choferes</span></div><div class="kpi"><span class="small muted">Clientes</span><b>${Object.keys(pc).length}</b><span class="small muted">distintos</span></div></div>
  ${Object.keys(pc).length ? `<div class="box"><h3>Por cliente</h3><div class="scroll"><table class="stack"><thead><tr><th>Cliente</th><th class="n">Viajes</th><th class="n">Km</th><th class="n">Pasajeros</th><th>Vehículos</th></tr></thead><tbody>${Object.entries(pc).sort((a, b) => b[1].km - a[1].km).map(([c, o]) => `<tr><td><strong>${esc(c)}</strong></td><td class="n">${o.n}</td><td class="n">${nf(o.km)}</td><td class="n">${o.pas}</td><td>${[...o.veh].map(p => PLATE(p)).join(' ')}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
  <div class="scroll"><table class="stack"><thead><tr><th>N°</th><th>Fecha</th><th>Horario</th><th>Chofer</th><th>Vehículo</th><th>Cliente</th><th>Recorrido</th><th>Pasajeros</th><th class="n">Odómetro</th><th class="n">Km</th><th>Foto</th><th></th></tr></thead><tbody>
  ${l.slice(0, A.lim).map(x => { const v = V(x.vehiculo_id), fs = x.fotos || []; return `<tr><td class="nw">${x.numero}${EDIT(x)}</td><td class="nw">${fFecha(x.inicio)}</td><td class="nw">${fHora(x.inicio)}–${x.fin ? fHora(x.fin) : '<span class="tag p">en curso</span>'}</td><td>${esc(CH(x))}</td><td>${PLATE(v.patente)}</td><td><strong>${esc(x.cliente)}</strong></td><td>${esc(x.origen)} → ${esc(x.destino)}${x.observaciones ? `<div class="small muted">${esc(x.observaciones)}</div>` : ''}${x.lat_ini ? `<div class="small"><a href="https://maps.google.com/?q=${x.lat_ini},${x.lng_ini}" target="_blank" rel="noopener">Salida</a>${x.lat_fin ? ` · <a href="https://maps.google.com/?q=${x.lat_fin},${x.lng_fin}" target="_blank" rel="noopener">Llegada</a>` : ''}</div>` : ''}</td><td>${(x.pasajeros || []).map(esc).join(', ') || '—'}</td><td class="n nw">${nf(x.odo_ini)} → ${x.odo_fin != null ? nf(x.odo_fin) : '…'}</td><td class="n">${x.fin ? nf(kmAd(x)) : ''}</td><td>${fs.map(f => `<button class="btn sm" data-a="foto" data-p="${esc(f)}" data-t="Viaje adicional N° ${x.numero} · ${esc(x.cliente)}">Ver</button>`).join('') || '—'}</td><td><div class="acts-c">${x.fin ? `<button class="btn sm" data-a="recorridoAdic" data-id="${x.id}">Recorrido</button> ` : ''}<button class="btn sm" data-a="editAdic" data-id="${x.id}">Editar</button> <button class="btn sm" data-a="borrarReg" data-tabla="adicionales" data-id="${x.id}">Borrar</button></div></td></tr>`; }).join('') || '<tr><td class="empty" colspan="12">No hay viajes adicionales en este período.</td></tr>'}
  </tbody></table></div>${masBtn(l.length)}`;
}
/* ---------- relevos ---------- */
const horasRel = r => Math.max(0, ((r.fin ? new Date(r.fin) : new Date()) - new Date(r.inicio)) / 36e5);
const kmRel = r => r.odo_fin != null && r.odo_ini != null ? r.odo_fin - r.odo_ini : null;
const patRel = r => r.patente || V(r.vehiculo_id).patente;
// Alcance del informe: el mes elegido arriba o un semestre (se carga aparte)
function relevosAlcance() {
  const al = A.f.ralc || 'mes';
  if (al === 'mes') return { k: 'mes', tit: nombreMes(A.mes), l: A.per.relevos, desde: A.desde, hasta: A.hasta };
  const [y, s] = al.split('-').map(Number), desde = new Date(y, s === 1 ? 0 : 6, 1), hasta = new Date(y, s === 1 ? 6 : 12, 1);
  return { k: al, tit: `${s === 1 ? 'Primer' : 'Segundo'} semestre ${y}`, l: A.relSem && A.relSem.k === al ? A.relSem.l : null, desde, hasta };
}
async function cargarRelSem(R) {
  if (A.relSem && A.relSem.k === R.k && A.relSem.cargando) return;
  A.relSem = { k: R.k, cargando: true, l: null };
  try { A.relSem = { k: R.k, l: await A.db.relevos(R.desde.toISOString(), R.hasta.toISOString()) }; } catch (e) { A.relSem = null; toast(traducirError(e), 6000); }
  if (A.tab === 'relev') renderPanel();
}
const relevosDe = R => R.l.filter(r => !r.fin || (new Date(r.inicio) >= R.desde && new Date(r.inicio) < R.hasta)).filter(r => !A.f.veh || r.vehiculo_id === A.f.veh).sort((a, b) => b.inicio.localeCompare(a.inicio));
function resumenRelevos(l) {
  const g = (clave, nom, otro) => { const m = {}; l.forEach(r => { const k = normNom(r[clave]), x = m[k] = m[k] || { nombre: r[clave], n: 0, h: 0, otros: new Set(), veh: new Set() }; x.n++; x.h += horasRel(r); x.otros.add(r[otro]); x.veh.add(patRel(r)); }); return Object.values(m).sort((a, b) => b.n - a.n || b.h - a.h); };
  const pv = {}; l.forEach(r => { const x = pv[r.vehiculo_id] = pv[r.vehiculo_id] || { pat: patRel(r), mod: r.vehiculo_modelo || V(r.vehiculo_id).modelo, n: 0, h: 0, km: 0, ch: new Set() }; x.n++; x.h += horasRel(r); x.km += kmRel(r) || 0; x.ch.add(r.relevante_nombre); });
  return { relevados: g('relevado_nombre', 'relevado', 'relevante_nombre'), relevantes: g('relevante_nombre', 'relevante', 'relevado_nombre'), vehiculos: Object.values(pv).sort((a, b) => b.n - a.n), horas: l.reduce((a, r) => a + horasRel(r), 0) };
}
function pRelevos() {
  const R = relevosAlcance(), hoy = new Date(), sems = [];
  for (const y of [hoy.getFullYear(), hoy.getFullYear() - 1]) for (const s of [2, 1]) if (new Date(y, s === 1 ? 0 : 6, 1) <= hoy) sems.push([`${y}-${s}`, `${s === 1 ? 'Primer' : 'Segundo'} semestre ${y}`]);
  const sel = `<select id="fralc"><option value="mes"${R.k === 'mes' ? ' selected' : ''}>Mes elegido arriba (${esc(nombreMes(A.mes))})</option>${sems.map(([k, t]) => `<option value="${k}"${R.k === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  const cab = `<div class="hdr"><h2>Relevos · ${esc(R.tit)}</h2><div class="rowacts"><button class="btn" data-a="formRelevo">Registrar relevo</button><button class="btn" data-a="copiarRelevos">Copiar para Excel</button><button class="btn p" data-a="pdfRelevos">Descargar informe PDF</button></div></div>
  <p class="small muted">Cuando un chofer reemplaza a otro, lo registra en la app con "Iniciar relevo". Mientras dura el relevo, lo que se carga en ese vehículo queda a nombre de quien maneja.</p>
  <div class="filters"><div><label for="fralc">Período del informe</label>${sel}</div><div><label for="fveh">Vehículo</label>${selVeh('fveh', A.f.veh)}</div></div>`;
  if (!R.l) { cargarRelSem(R); return cab + '<p class="empty">Cargando los relevos del semestre…</p>'; }
  const l = relevosDe(R), S = resumenRelevos(l), abiertos = l.filter(r => !r.fin);
  const lista = (s) => [...s].map(esc).join(', ');
  return cab + `<div class="kpis"><div class="kpi"><span class="small muted">Relevos</span><b>${nf(l.length)}</b><span class="small muted">${abiertos.length ? abiertos.length + ' en curso' : 'todos terminados'}</span></div><div class="kpi"><span class="small muted">Horas de relevo</span><b>${nf(S.horas, 1)}</b></div><div class="kpi"><span class="small muted">Choferes relevados</span><b>${S.relevados.length}</b></div><div class="kpi"><span class="small muted">Vehículos usados</span><b>${S.vehiculos.length}</b></div></div>
  ${l.length ? `<div class="cols"><div class="box"><h3>Quiénes fueron relevados</h3><div class="scroll"><table><thead><tr><th>Chofer relevado</th><th class="n">Veces</th><th class="n">Horas</th><th>Lo relevaron</th></tr></thead><tbody>${S.relevados.map(x => `<tr><td><strong>${esc(x.nombre)}</strong></td><td class="n">${x.n}</td><td class="n">${nf(x.h, 1)}</td><td class="small">${lista(x.otros)}</td></tr>`).join('')}</tbody></table></div></div>
  <div class="box"><h3>Quiénes hicieron los relevos</h3><div class="scroll"><table><thead><tr><th>Chofer que relevó</th><th class="n">Veces</th><th class="n">Horas</th><th>Reemplazó a</th></tr></thead><tbody>${S.relevantes.map(x => `<tr><td><strong>${esc(x.nombre)}</strong></td><td class="n">${x.n}</td><td class="n">${nf(x.h, 1)}</td><td class="small">${lista(x.otros)}</td></tr>`).join('')}</tbody></table></div></div></div>
  <div class="box"><h3>Vehículos utilizados</h3><div class="scroll"><table><thead><tr><th>Patente</th><th>Vehículo</th><th class="n">Relevos</th><th class="n">Horas</th><th class="n">Km</th><th>Choferes que lo manejaron</th></tr></thead><tbody>${S.vehiculos.map(x => `<tr><td>${PLATE(x.pat)}</td><td>${esc(x.mod)}</td><td class="n">${x.n}</td><td class="n">${nf(x.h, 1)}</td><td class="n">${x.km ? nf(x.km) : '—'}</td><td class="small">${lista(x.ch)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
  <div class="scroll"><table class="stack"><thead><tr><th>N°</th><th>Inicio</th><th>Fin</th><th>Vehículo</th><th>Chofer que relevó</th><th>Chofer relevado</th><th>Motivo</th><th class="n">Horas</th><th class="n">Km</th><th>Observaciones</th><th></th></tr></thead><tbody>
  ${l.slice(0, A.lim).map(r => `<tr><td class="nw">${r.numero}${EDIT(r)}</td><td class="nw">${fFecha(r.inicio)} ${fHora(r.inicio)}</td><td class="nw">${r.fin ? `${diaKey(r.fin) !== diaKey(r.inicio) ? fFecha(r.fin) + ' ' : ''}${fHora(r.fin)}` : '<span class="tag p">en curso</span>'}</td><td>${PLATE(patRel(r))}</td><td><strong>${esc(r.relevante_nombre)}</strong></td><td>${esc(r.relevado_nombre)}</td><td>${esc(r.motivo || '—')}</td><td class="n">${nf(horasRel(r), 1)}</td><td class="n">${kmRel(r) != null ? nf(kmRel(r)) : '—'}</td><td class="small">${esc(r.observaciones || '')}</td><td><div class="rowacts"><button class="btn sm" data-a="formRelevo" data-id="${r.id}">Editar</button><button class="btn sm" data-a="borrarReg" data-tabla="relevos" data-id="${r.id}">Eliminar</button></div></td></tr>`).join('') || '<tr><td class="empty" colspan="11">No hubo relevos en este período.</td></tr>'}
  </tbody></table></div>${masBtn(l.length)}`;
}
function formRelevo(id) {
  const x = id ? [...(A.per.relevos || []), ...((A.relSem && A.relSem.l) || [])].find(r => String(r.id) === String(id)) : null;
  const vs = A.cat.vehiculos.map(v => [v.id, `${v.patente} · ${v.modelo}${v.chofer_nombre ? ' (' + v.chofer_nombre + ')' : ''}`]);
  formModal(x ? 'Editar relevo N° ' + x.numero : 'Registrar relevo', [{ k: 'vehiculo_id', label: 'Vehículo que se usó', type: 'select', opts: vs, full: 1 }, { k: 'relevante_nombre', label: 'Chofer que relevó (nombre y apellido)', req: 1 }, { k: 'relevado_nombre', label: 'Chofer relevado (nombre y apellido)', req: 1 }, { k: 'motivo', label: 'Motivo', type: 'select', opts: REL_MOTIVOS.map(m => [m, m]), def: 'Enfermedad' }, { k: 'inicio', label: 'Inicio', type: 'datetime-local' }, { k: 'fin', label: 'Fin (vacío = en curso)', type: 'datetime-local' }, { k: 'odo_ini', label: 'Odómetro al inicio', type: 'number' }, { k: 'odo_fin', label: 'Odómetro al final', type: 'number' }, { k: 'observaciones', label: 'Observaciones', type: 'textarea' }],
    x || { vehiculo_id: (A.cat.vehiculos[0] || {}).id, inicio: new Date().toISOString() }, async o => {
      if (normNom(o.relevante_nombre) === normNom(o.relevado_nombre)) throw new Error('El chofer que relevó y el relevado tienen que ser distintos.');
      if (!o.inicio) throw new Error('Falta la fecha y hora de inicio.');
      if (o.fin && o.fin < o.inicio) throw new Error('El fin no puede ser anterior al inicio.');
      if (o.odo_fin != null && o.odo_ini != null && o.odo_fin < o.odo_ini) throw new Error('El odómetro final no puede ser menor al inicial.');
      const busca = n => (A.cat.vehiculos.find(v => normNom(v.chofer_nombre) === normNom(n)) || {}).id || null;
      await A.db.guardar('relevos', { ...(x ? { id: x.id } : {}), ...o, relevante_vehiculo_id: busca(o.relevante_nombre), relevado_vehiculo_id: busca(o.relevado_nombre) });
      A.relSem = null;
    }, true);
}

function irTab(k) { A.tab = k; localStorage.setItem('gtflota-tab', k); A.lim = 60; A.f = {}; renderPanel(); window.scrollTo(0, 0); }
/* ---------- cambios de vehículo ---------- */
const cambiosDe = () => (A.per.cambios || []).filter(c => !A.f.veh || c.vehiculo_id === A.f.veh || c.vehiculo_propio_id === A.f.veh).sort((a, b) => b.inicio.localeCompare(a.inicio));
// Km hechos con el vehículo usado durante el cambio (turnos de ese vehículo en ese lapso)
const kmCambio = c => A.per.turnos.filter(t => t.vehiculo_id === c.vehiculo_id && t.inicio >= c.inicio && (!c.fin || t.inicio <= c.fin) && t.odo_fin != null).reduce((s, t) => s + (t.odo_fin - t.odo_ini), 0);
function pCambios() {
  const l = cambiosDe(), ab = l.filter(c => !c.fin), porCh = {};
  l.forEach(c => { const x = porCh[c.chofer_nombre] = porCh[c.chofer_nombre] || { n: 0, h: 0, km: 0, veh: new Set() }; x.n++; x.h += horasRel(c); x.km += kmCambio(c); x.veh.add(c.patente); });
  return `<div class="hdr"><h2>Cambios de vehículo · ${esc(nombreMes(A.mes))}</h2><div class="rowacts"><button class="btn" data-a="formCambio">Registrar cambio</button><button class="btn" data-a="copiarCambios">Copiar para Excel</button></div></div>
  <p class="small muted">Cuando un chofer usa por un tiempo un vehículo que no es el suyo (sin reemplazar a nadie). Lo inicia el chofer en la app con "Usar otro vehículo"; mientras dura, lo que carga queda en ese vehículo y a su nombre. Si además cubre el trabajo de otro chofer, eso es un relevo.</p>
  <div class="filters"><div><label for="fveh">Vehículo</label>${selVeh('fveh', A.f.veh)}</div></div>
  <div class="kpis"><div class="kpi"><span class="small muted">Cambios</span><b>${l.length}</b><span class="small muted">${ab.length ? ab.length + ' en curso' : 'todos terminados'}</span></div><div class="kpi"><span class="small muted">Horas</span><b>${nf(l.reduce((s, c) => s + horasRel(c), 0), 1)}</b></div><div class="kpi"><span class="small muted">Km con vehículos ajenos</span><b>${nf(l.reduce((s, c) => s + kmCambio(c), 0))}</b></div><div class="kpi"><span class="small muted">Choferes</span><b>${Object.keys(porCh).length}</b></div></div>
  ${ab.length ? `<div class="box"><h3>En curso ahora</h3>${ab.map(c => `<div class="cambio-fila">${PLATE(c.patente)}<div><strong>${esc(c.chofer_nombre)}</strong> está usando el vehículo de ${esc(c.titular_nombre || 'otro chofer')} <span class="small muted">· su vehículo: ${esc(c.patente_propia)} · desde el ${fFecha(c.inicio)} ${fHora(c.inicio)}${c.hasta_previsto ? ' · hasta ' + fFecha(c.hasta_previsto) + ' (previsto)' : ''} · ${esc(c.motivo)}</span></div><button class="btn sm" data-a="terminarCambioAdm" data-id="${c.id}">Terminar</button></div>`).join('')}</div>` : ''}
  ${Object.keys(porCh).length ? `<div class="box"><h3>Por chofer</h3><div class="scroll"><table><thead><tr><th>Chofer</th><th class="n">Cambios</th><th class="n">Horas</th><th class="n">Km</th><th>Vehículos que usó</th></tr></thead><tbody>${Object.entries(porCh).sort((a, b) => b[1].n - a[1].n).map(([n, x]) => `<tr><td><strong>${esc(n)}</strong></td><td class="n">${x.n}</td><td class="n">${nf(x.h, 1)}</td><td class="n">${x.km ? nf(x.km) : '—'}</td><td>${[...x.veh].map(p => PLATE(p)).join(' ')}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
  <div class="scroll"><table class="stack"><thead><tr><th>N°</th><th>Inicio</th><th>Fin</th><th>Chofer</th><th>Su vehículo</th><th>Vehículo usado</th><th>Titular</th><th>Motivo</th><th class="n">Km</th><th></th></tr></thead><tbody>
  ${l.slice(0, A.lim).map(c => `<tr><td class="nw">${c.numero}${EDIT(c)}</td><td class="nw">${fFecha(c.inicio)} ${fHora(c.inicio)}</td><td class="nw">${c.fin ? fFecha(c.fin) + ' ' + fHora(c.fin) : '<span class="tag p">en curso</span>'}</td><td><strong>${esc(c.chofer_nombre)}</strong></td><td>${PLATE(c.patente_propia)}</td><td>${PLATE(c.patente)}</td><td>${esc(c.titular_nombre || '—')}</td><td>${esc(c.motivo || '—')}${c.observaciones ? `<div class="small muted">${esc(c.observaciones)}</div>` : ''}</td><td class="n">${kmCambio(c) ? nf(kmCambio(c)) : '—'}</td><td><div class="rowacts"><button class="btn sm" data-a="formCambio" data-id="${c.id}">Editar</button><button class="btn sm" data-a="borrarReg" data-tabla="cambios_vehiculo" data-id="${c.id}">Eliminar</button></div></td></tr>`).join('') || '<tr><td class="empty" colspan="10">No hubo cambios de vehículo en este período.</td></tr>'}
  </tbody></table></div>${masBtn(l.length)}`;
}
function formCambio(id) {
  const x = id ? (A.per.cambios || []).find(c => c.id === id) : null;
  const vs = A.cat.vehiculos.map(v => [v.id, `${v.patente} · ${v.modelo}${v.chofer_nombre ? ' (' + v.chofer_nombre + ')' : ''}`]);
  formModal(x ? 'Editar cambio de vehículo N° ' + x.numero : 'Registrar cambio de vehículo', [{ k: 'vehiculo_propio_id', label: 'Chofer (su vehículo)', type: 'select', opts: vs, full: 1 }, { k: 'vehiculo_id', label: 'Vehículo que usó', type: 'select', opts: vs, full: 1 }, { k: 'motivo', label: 'Motivo', type: 'select', opts: CV_MOTIVOS.map(m => [m, m]), def: CV_MOTIVOS[0] }, { k: 'inicio', label: 'Inicio', type: 'datetime-local' }, { k: 'fin', label: 'Fin (vacío = en curso)', type: 'datetime-local' }, { k: 'hasta_previsto', label: 'Hasta (previsto)', type: 'datetime-local' }, { k: 'observaciones', label: 'Observaciones', type: 'textarea' }],
    x || { vehiculo_propio_id: (A.cat.vehiculos[0] || {}).id, vehiculo_id: (A.cat.vehiculos[1] || {}).id, inicio: new Date().toISOString() }, async o => {
      if (o.vehiculo_id === o.vehiculo_propio_id) throw new Error('El vehículo usado tiene que ser distinto al del chofer.');
      if (!o.inicio) throw new Error('Falta la fecha y hora de inicio.');
      if (o.fin && o.fin < o.inicio) throw new Error('El fin no puede ser anterior al inicio.');
      const vp = V(o.vehiculo_propio_id), v = V(o.vehiculo_id);
      await A.db.guardar('cambios_vehiculo', { ...(x ? { id: x.id } : {}), ...o, ...(x ? {} : {}), chofer_nombre: vp.chofer_nombre || '', patente_propia: vp.patente, patente: v.patente, vehiculo_modelo: v.modelo, titular_nombre: v.chofer_nombre || '' });
    }, true);
}
/* ---------- respuesta a las novedades ---------- */
// Aviso al chofer cuando se asigna un recorrido o servicio: mensaje corto opcional
const NOTA_ASIG = ['Asignado, todo OK.', 'Corregí los km según el recorrido.', 'La próxima elegilo de la lista.', 'Pasá por la oficina.'];
const notaAsigHTML = () => `<label class="field full"><span>Mensaje corto para el chofer (opcional)</span><textarea name="nota" maxlength="200" rows="2" placeholder="Ej.: Asignado, todo OK"></textarea></label>
    <div class="chips full" data-rap>${NOTA_ASIG.map(t => `<button type="button" class="chip-o sm" data-rt="${esc(t)}">${esc(t)}</button>`).join('')}</div>
    <p class="small muted full" style="margin:0">Al chofer le llega el aviso en la app. Cuando lo lea, acá vas a ver "Visto por el chofer".</p>`;
const notaAsigBind = f => { const r = f.querySelector('[data-rap]'); if (r) r.onclick = e => { const b = e.target.closest('[data-rt]'); if (b) f.nota.value = b.dataset.rt; }; };
function tagAviso(x) { if (!x.asignado) return ''; return x.aviso_visto ? ` <span class="tag ok" title="${fFecha(x.aviso_visto)} ${fHora(x.aviso_visto)}">Visto por el chofer</span>` : ' <span class="tag a">Aviso enviado</span>'; }
function tagResol(n) { const [t, c] = RESOL[n.resolucion || ''] || RESOL['']; return `<span class="tag ${c}">${t}</span>`; }
function formRespuesta(n) {
  const sel = n.resolucion || 'ok', v = V(n.vehiculo_id);
  modal(`<h3>Revisar y responder</h3><p class="small muted">${esc(novTipo(n.tipo))} · ${esc(v.patente)} · ${esc(CH(n))} · ${fFecha(n.hora)} ${fHora(n.hora)}</p><p style="white-space:pre-wrap;margin-top:0">${esc(n.descripcion || '')}</p>
  <div class="field"><span>Respuesta</span><div class="chips" id="rsChips">${Object.entries(RESOL).filter(([k]) => k).map(([k, [t]]) => `<button type="button" class="chip-o" data-rs="${k}" aria-pressed="${k === sel}">${t}</button>`).join('')}</div></div>
  <label class="field"><span>Mensaje corto para el chofer (opcional)</span><textarea id="rsNota" maxlength="200" rows="2" placeholder="Ej.: Revisé, está todo OK">${esc(n.nota_admin || '')}</textarea></label>
  <div class="chips" id="rsRap">${['Revisé, está todo OK.', 'Autorizado.', 'Pasá por la oficina.', 'Mandame la factura.', 'Llamame cuando puedas.'].map(t => `<button type="button" class="chip-o sm" data-rt="${esc(t)}">${esc(t)}</button>`).join('')}</div>
  <p class="small muted">Al chofer le llega el aviso en la app con esta respuesta. Cuando lo lea, acá vas a ver "Visto por el chofer".</p>
  <div class="rowacts"><button class="btn" data-cerrar>Cancelar</button><button class="btn p" id="rsOk">${n.revisada ? 'Guardar y avisar de nuevo' : 'Marcar revisada y avisar'}</button></div>`);
  let res = sel;
  $('#rsChips').onclick = e => { const b = e.target.closest('[data-rs]'); if (!b) return; res = b.dataset.rs; $('#rsChips').querySelectorAll('[data-rs]').forEach(x => x.setAttribute('aria-pressed', x === b)); };
  $('#rsRap').onclick = e => { const b = e.target.closest('[data-rt]'); if (b) $('#rsNota').value = b.dataset.rt; };
  $('#rsOk').onclick = async () => {
    try { cargando(true, 'Guardando…'); await A.db.guardar('novedades', { id: n.id, revisada: n.revisada || new Date().toISOString(), resolucion: res, nota_admin: $('#rsNota').value.trim().slice(0, 200) }); cerrarModal(); await cargarPeriodo(true); toast('Respuesta enviada al chofer.'); }
    catch (e) { toast(traducirError(e), 6000); } finally { cargando(false); }
  };
}
function pRadio() {
  return `<div class="hdr"><h2>Radio GT Flota</h2></div><p class="small muted">Un solo canal para todos los choferes y administración, como un handy: se toca una vez para hablar y otra para enviar. Los mensajes que llegan se escuchan solos mientras el panel está abierto.</p><div class="radio-panel">${GTRadio.html()}</div>`;
}

function pFuera() {
  const D = A.per, fv = x => !A.f.veh || x.vehiculo_id === A.f.veh;
  const st = Object.values(stats(D)).filter(o => (o.gap || o.usos || o.cfuera) && (!A.f.veh || o.v.id === A.f.veh));
  const gaps = D.turnos.filter(t => t.gap > 0 && fv(t)).sort((a, b) => b.inicio.localeCompare(a.inicio));
  const us = D.usos.filter(fv).sort((a, b) => b.inicio.localeCompare(a.inicio)), cf = D.cargas.filter(c => fv(c) && !enTurno(D, c));
  const tg = gaps.reduce((a, t) => a + t.gap, 0), td = gaps.reduce((a, t) => a + ((D.gdec[t.id] || {}).km || 0), 0), tsin = gaps.reduce((a, t) => a + ((D.gdec[t.id] || {}).sin ?? t.gap), 0);
  return `<div class="hdr"><h2>Fuera de turno · ${esc(nombreMes(A.mes))}</h2><button class="btn" data-a="copiarFuera">Copiar para Excel</button></div>
  <p class="small muted">Los km fuera de turno salen del odómetro: la diferencia entre el cierre de un turno y el inicio del siguiente. Si el chofer registra en la app el "Uso fuera de turno" (taller, lavado, traslado…), esos km quedan justificados.</p>
  <div class="filters"><div><label for="fveh">Vehículo</label>${selVeh('fveh', A.f.veh)}</div></div>
  <div class="kpis">
    <div class="kpi ${tg ? 'w' : ''}"><span class="small muted">Km fuera de turno (odómetro)</span><b>${nf(tg)}</b><span class="small muted">en ${gaps.length} ${gaps.length === 1 ? 'ocasión' : 'ocasiones'}</span></div>
    <div class="kpi"><span class="small muted">Declarados por el chofer</span><b>${nf(td)}</b><span class="small muted">${us.length} ${us.length === 1 ? 'uso fuera de turno registrado' : 'usos fuera de turno registrados'}</span></div>
    <div class="kpi ${tsin ? 'w' : ''}"><span class="small muted">Sin justificar</span><b>${nf(tsin)}</b><span class="small muted">km sin uso declarado</span></div>
    <div class="kpi ${cf.length ? 'w' : ''}"><span class="small muted">Cargas de combustible fuera de turno</span><b>${cf.length}</b><span class="small muted">sin turno ni uso declarado</span></div>
  </div>
  <div class="box"><h3>Por vehículo</h3><div class="scroll"><table class="stack"><thead><tr><th>Vehículo</th><th>Chofer</th><th class="n">Km fuera de turno</th><th class="n">Declarados</th><th class="n">Sin justificar</th><th class="n">Usos declarados</th><th class="n">Cargas fuera de turno</th></tr></thead><tbody>
  ${st.sort((a, b) => b.gapSin - a.gapSin).map(o => `<tr><td>${PLATE(o.v.patente)}</td><td>${esc(o.v.chofer_nombre)}</td><td class="n">${nf(o.gap)}</td><td class="n">${nf(o.gapDec)}</td><td class="n">${o.gapSin ? `<span class="tag w">${nf(o.gapSin)}</span>` : '<span class="tag ok">0</span>'}</td><td class="n">${o.usos}</td><td class="n">${o.cfuera ? `<span class="tag w">${o.cfuera}</span>` : '0'}</td></tr>`).join('') || '<tr><td class="empty" colspan="7">Sin km ni usos fuera de turno en este período.</td></tr>'}
  </tbody></table></div></div>
  <div class="box"><h3>Km fuera de turno detectados por el odómetro</h3><div class="scroll"><table class="stack"><thead><tr><th>Turno siguiente</th><th>Vehículo</th><th>Chofer</th><th class="n">Odómetro</th><th class="n">Km</th><th>Declarado por el chofer</th><th>Estado</th><th></th></tr></thead><tbody>
  ${gaps.slice(0, A.lim).map(t => { const g = D.gdec[t.id] || { km: 0, sin: t.gap, usos: [] }; return `<tr><td class="nw">${fFecha(t.inicio)} ${fHora(t.inicio)}</td><td>${PLATE(V(t.vehiculo_id).patente)}</td><td>${esc(CH(t))}</td><td class="n nw">${nf(t.odo_ini - t.gap)} → ${nf(t.odo_ini)}</td><td class="n">${nf(t.gap)}</td><td>${g.usos.map(u => `${esc(usoMotivo(u.motivo))} <span class="muted">(${nf(u.odo_fin - u.odo_ini)} km, ${fFecha(u.inicio)} ${fHora(u.inicio)})</span>`).join('<br>') || '<span class="muted">Nada</span>'}</td><td>${g.sin <= 2 ? '<span class="tag ok">Justificado</span>' : g.km ? `<span class="tag a">${nf(g.sin)} km sin justificar</span>` : '<span class="tag w">Sin justificar</span>'}</td><td><button class="btn sm" data-a="verTurno" data-id="${t.id}">Ver turno</button></td></tr>`; }).join('') || '<tr><td class="empty" colspan="8">No hubo km fuera de turno en este período.</td></tr>'}
  </tbody></table></div>${masBtn(gaps.length)}</div>
  <div class="box"><h3>Usos fuera de turno registrados por los choferes</h3><div class="scroll"><table class="stack"><thead><tr><th>Fecha</th><th>Vehículo</th><th>Chofer</th><th>Motivo</th><th>Horario</th><th class="n">Odómetro</th><th class="n">Km</th><th>Fotos</th><th>Ubicación</th><th></th></tr></thead><tbody>
  ${us.map(u => { const v = V(u.vehiculo_id), fs = u.fotos || []; return `<tr><td class="nw">${fFecha(u.inicio)}${EDIT(u)}</td><td>${PLATE(v.patente)}</td><td>${esc(CH(u))}</td><td>${esc(usoMotivo(u.motivo))}${u.detalle ? `<div class="small muted">${esc(u.detalle)}</div>` : ''}</td><td class="nw">${fHora(u.inicio)}–${u.fin ? fHora(u.fin) : '<span class="tag p">en curso</span>'}</td><td class="n nw">${nf(u.odo_ini)} → ${u.odo_fin != null ? nf(u.odo_fin) : '…'}</td><td class="n">${u.odo_fin != null ? nf(u.odo_fin - u.odo_ini) : ''}</td><td><div class="nov-fotos">${fs.map((f, i) => `<button class="btn sm" data-a="foto" data-p="${esc(f)}" data-t="Fuera de turno · ${esc(v.patente)} · ${i ? 'final' : 'inicio'}">${fs.length > 1 ? (i ? 'Final' : 'Inicio') : 'Ver'}</button>`).join('') || '—'}</div></td><td>${u.lat_ini ? `<a href="https://maps.google.com/?q=${u.lat_ini},${u.lng_ini}" target="_blank" rel="noopener">Inicio</a>` : ''}${u.lat_fin ? ` · <a href="https://maps.google.com/?q=${u.lat_fin},${u.lng_fin}" target="_blank" rel="noopener">Fin</a>` : ''}${!u.lat_ini && !u.lat_fin ? '—' : ''}</td><td><div class="acts-c">${u.fin ? `<button class="btn sm" data-a="recorridoUso" data-id="${u.id}">Recorrido</button> ` : ''}<button class="btn sm" data-a="editUso" data-id="${u.id}">Editar</button> <button class="btn sm" data-a="borrarReg" data-tabla="usos" data-id="${u.id}">Borrar</button></div></td></tr>`; }).join('') || '<tr><td class="empty" colspan="10">Los choferes no registraron usos fuera de turno en este período.</td></tr>'}
  </tbody></table></div></div>
  ${cf.length ? `<div class="box"><h3>Cargas de combustible fuera de turno</h3><div class="scroll"><table class="stack"><thead><tr><th>Fecha</th><th>Vehículo</th><th>Chofer</th><th>Estación</th><th class="n">Litros</th><th>Ticket</th></tr></thead><tbody>${cf.map(c => `<tr><td class="nw">${fFecha(c.hora)} ${fHora(c.hora)}</td><td>${PLATE(V(c.vehiculo_id).patente)}</td><td>${esc(CH(c))}</td><td>${esc(c.estacion)}</td><td class="n">${nf(c.litros, 1)}</td><td>${c.foto ? `<button class="btn sm" data-a="foto" data-p="${esc(c.foto)}" data-t="Ticket ${fFecha(c.hora)}">Ver</button>` : '<span class="tag w">Falta</span>'}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
}
function pNov() {
  let l = A.per.novedades.slice().sort((a, b) => b.hora.localeCompare(a.hora));
  if (A.f.veh) l = l.filter(n => n.vehiculo_id === A.f.veh);
  if (A.f.q === 'pend') l = l.filter(n => !n.revisada); if (A.f.q === 'emer') l = l.filter(n => n.emergencia);
  const tot = l.length, pend = A.per.novedades.filter(n => !n.revisada).length, tel = String(A.cat.config.telefono_emergencia || '');
  return `<div class="hdr"><h2>Novedades y emergencias</h2><button class="btn" data-a="copiarNov">Copiar para Excel</button></div>
  <p class="small muted">Percances que registran los choferes durante la jornada: pinchaduras, rayones, choques, fallas y otros. Quedan como antecedente. ${pend ? `<strong>${pend} sin revisar.</strong> ` : ''}Las sin revisar también aparecen en Control.</p>
  <div class="filters"><div><label for="fveh">Vehículo</label>${selVeh('fveh', A.f.veh)}</div>
  <div><label for="fq">Mostrar</label><select id="fq"><option value="">Todas</option><option value="pend"${A.f.q === 'pend' ? ' selected' : ''}>Sin revisar</option><option value="emer"${A.f.q === 'emer' ? ' selected' : ''}>Solo emergencias</option></select></div>
  <div><label for="telem">Teléfono de administración para emergencias</label><input id="telem" type="tel" inputmode="tel" placeholder="Ej.: 3751 123456" value="${esc(tel)}"></div></div>
  <div class="scroll"><table class="stack"><thead><tr><th>Fecha</th><th>Vehículo</th><th>Chofer</th><th>Qué pasó</th><th>Detalle</th><th class="n">Km</th><th>Fotos</th><th>Ubicación</th><th>Estado</th><th></th></tr></thead><tbody>
  ${l.slice(0, A.lim).map(n => { const v = V(n.vehiculo_id), fs = n.fotos || []; return `<tr><td class="nw">${fFecha(n.hora)} ${fHora(n.hora)}${EDIT(n)}</td><td>${PLATE(v.patente)}</td><td>${esc(CH(n))}</td><td>${n.emergencia ? '<span class="tag em">Emergencia</span> ' : ''}${esc(novTipo(n.tipo))}</td><td>${esc(n.descripcion)}${n.nota_admin ? `<div class="small muted">Administración: ${esc(n.nota_admin)}</div>` : ''}</td><td class="n">${n.odometro != null ? nf(n.odometro) : '—'}</td><td><div class="nov-fotos">${fs.map((f, i) => `<button class="btn sm" data-a="foto" data-p="${esc(f)}" data-t="${esc(novTipo(n.tipo))} · ${fFecha(n.hora)} ${fHora(n.hora)}">${fs.length > 1 ? 'Foto ' + (i + 1) : 'Ver'}</button>`).join('') || '—'}</div></td><td>${n.lat ? `<a href="https://maps.google.com/?q=${n.lat},${n.lng}" target="_blank" rel="noopener">Ver mapa</a>` : '—'}</td><td>${n.revisada ? `${tagResol(n)}<div class="small muted">${fFecha(n.revisada)} ${fHora(n.revisada)}</div>${n.nota_admin ? `<div class="small">"${esc(n.nota_admin)}"</div>` : ''}<div class="small ${n.respuesta_vista ? 'ok-t' : 'muted'}">${n.respuesta_vista ? '✓ Visto por el chofer ' + fFecha(n.respuesta_vista) + ' ' + fHora(n.respuesta_vista) : 'El chofer todavía no lo vio'}</div>` : `<span class="tag ${n.emergencia ? 'w' : 'a'}">Sin revisar</span>`}</td><td><div class="acts-c">${n.revisada ? `<button class="btn sm" data-a="revisarNov" data-id="${n.id}">Cambiar respuesta</button> ` : `<button class="btn sm p" data-a="revisarNov" data-id="${n.id}">Revisar y responder</button> `}<button class="btn sm" data-a="verNov" data-id="${n.id}">Ver</button> <button class="btn sm" data-a="editNov" data-id="${n.id}">Editar</button> <button class="btn sm" data-a="borrarReg" data-tabla="novedades" data-id="${n.id}">Borrar</button></div></td></tr>`; }).join('') || '<tr><td class="empty" colspan="10">No hay novedades en este período.</td></tr>'}
  </tbody></table></div>${masBtn(tot)}`;
}
function pServ() {
  const f = servFact(A.per);
  return `<h2>Servicios fijos · ${esc(nombreMes(A.mes))}</h2><p class="small muted">Lunes a viernes: ingreso y salida. Las salidas extra se cobran aparte. Los valores se editan en Configuración → Servicios.</p><div class="grid2">
  ${f.map(({ s, ing, sal, ex, km, total }) => { const v = s.vehiculo_id ? V(s.vehiculo_id) : null; return `<div class="box"><h3>${esc(s.empresa)}</h3><p class="small muted">${v ? PLATE(v.patente) + ' ' + esc(v.modelo) + ' · ' + esc(v.chofer_nombre) : 'Sin vehículo asignado'}</p>
    <table><tbody><tr><td>Ingresos / salidas</td><td class="n">${ing} / ${sal}</td></tr><tr><td>Salidas extra</td><td class="n">${ex}</td></tr><tr><td>Km del mes (${nf(s.km_por_servicio)} por servicio)</td><td class="n">${nf(km)}</td></tr><tr><td>Valor mensual</td><td class="n">${money(s.valor_mensual)}</td></tr><tr><td>Extras (${ex} × ${money(s.valor_extra)})</td><td class="n">${money(ex * s.valor_extra)}</td></tr></tbody><tfoot><tr><td>Total a facturar</td><td class="n">${money(total)}</td></tr></tfoot></table></div>`; }).join('') || '<p class="empty">No hay servicios fijos cargados.</p>'}</div>`;
}
function pLiq() {
  const { T, rows } = liq(A.per, A.hasta, A.base), sum = k => rows.reduce((a, r) => a + r[k], 0);
  if (!T) return '<h2>Liquidación Arauco</h2><p class="empty">Cargá una tarifa en Tarifario.</p>';
  return `<div class="hdr"><h2>Liquidación Arauco · autos · ${esc(nombreMes(A.mes))}</h2><div class="rowacts"><button class="btn" data-a="liqExcel">⬇ Descargar Excel</button><button class="btn" data-a="copiarLiq">Copiar para Excel</button><button class="btn p" data-a="pdfGeneralRapido">PDF del mes</button></div></div>
  ${(() => { const o = {}; A.per.vales.filter(x => x.fin && x.empresa && !/ARAUCO/i.test(x.empresa) && V(x.vehiculo_id).tipo === 'auto').forEach(x => { o[x.empresa] = (o[x.empresa] || 0) + (Number(x.km) || 0); }); const k = Object.keys(o); return k.length ? `<div class="ask" style="margin-bottom:12px"><strong>Ojo:</strong> este mes hay vales de otras empresas que están sumados en esta liquidación: ${k.map(e => `${esc(e)} ${nf(o[e])} km`).join(' · ')}. Revisalos en Vales (filtro por empresa).</div>` : ''; })()}
  <p class="small muted">Tarifa aplicada: <strong>${esc(T.nombre)}</strong> (vigente desde ${fFechaL(T.desde + 'T12:00')}) · ${esc(T.oc || '')}</p>
  <div class="filters" style="align-items:center"><span class="small">Km a facturar según:</span><div class="seg" style="flex:none"><button data-a="base" data-b="vales" aria-pressed="${A.base === 'vales'}">Km de los vales</button><button data-a="base" data-b="odo" aria-pressed="${A.base === 'odo'}">Km del odómetro</button></div></div>
  <div class="scroll"><table><thead><tr><th>Vehículo</th><th>Km y escala</th><th class="n">Importe km</th><th class="n">Horas<div class="small">norm. / 50 % / 100 %</div></th><th class="n">Viajes cortos<div class="small">cel. / Piray / gest.</div></th><th class="n">Total</th></tr></thead><tbody>
  ${rows.map(r => `<tr><td>${PLATE(r.v.patente)}<div class="small muted nw">${esc(r.v.chofer_nombre)}</div></td><td class="nw"><strong>${nf(r.km)} km</strong>${r.excede ? ' <span class="tag w">supera 5.000</span>' : ''}<div class="small muted">${ESC[r.tramo]} · ${money(T.km[r.tramo])}/km</div></td><td class="n">${money(r.imKm)}</td><td class="n">${money(r.imH)}<div class="small muted">${nf(r.hn, 1)} / ${nf(r.h50, 1)} / ${nf(r.h100, 1)} h</div></td><td class="n">${money(r.imC)}<div class="small muted">${r.ct.celulosa} / ${r.ct.piray} / ${r.ct.gestion}</div></td><td class="n"><strong>${money(r.total)}</strong></td></tr>`).join('') || '<tr><td class="empty" colspan="6">No hay turnos cerrados de autos en este período.</td></tr>'}
  </tbody><tfoot><tr><td>Total</td><td>${nf(sum('km'))} km</td><td class="n">${money(sum('imKm'))}</td><td class="n">${money(sum('imH'))}</td><td class="n">${money(sum('imC'))}</td><td class="n">${money(sum('total'))}</td></tr></tfoot></table></div>
  <div class="ask" style="margin-top:18px"><strong>Cómo se calcula:</strong> la escala de km se aplica por auto y por mes, al precio del tramo alcanzado. Horas: hasta 8 h por turno de lunes a viernes son normales, el excedente va al 50 % y sábados y domingos al 100 %. Los viajes cortos y gestiones se cobran por unidad.</div>`;
}
function pTar() {
  const L = A.cat.tarifas.slice().sort((a, b) => b.desde.localeCompare(a.desde)), cur = L[0], t = A.tarEdit || cur;
  if (!cur) return '<h2>Tarifario</h2><p class="empty">No hay tarifas cargadas.</p>';
  const row = (lab, k, i) => { const val = i == null ? t[k] : t.km[i], old = i == null ? cur[k] : cur.km[i], ch = Number(val) !== Number(old) ? `<span class="chg">antes ${money(old)}</span>` : ''; return `<tr><td>${lab}</td><td class="n"><input data-tk="${k}" ${i != null ? `data-ti="${i}"` : ''} type="number" step="0.01" min="0" value="${val}" aria-label="${lab}">${ch}</td></tr>`; };
  return `<h2>Tarifario</h2><p class="small muted">Cada actualización se guarda como una versión nueva con su fecha de vigencia. Los meses anteriores se siguen liquidando con la tarifa vigente en ese momento.</p>
  <div class="grid2"><div class="box tar"><h3>${esc(cur.nombre)}</h3><p class="small muted" style="margin-top:-6px">${esc(cur.oc || '')} · vigente desde ${fFechaL(cur.desde + 'T12:00')}</p>
  <table><thead><tr><th>Escala km (precio por km)</th><th class="n">Tarifa</th></tr></thead><tbody>${ESC.map((e, i) => row(e, 'km', i)).join('')}</tbody></table>
  <table style="margin-top:10px"><thead><tr><th>Horas y viajes</th><th class="n">Tarifa</th></tr></thead><tbody>${row('Horas normales', 'hn')}${row('Horas 50 %', 'h50')}${row('Horas 100 %', 'h100')}${row('Viajes cortos celulosa', 'celulosa')}${row('Viajes cortos Piray', 'piray')}${row('Gestiones · planta celulosa', 'gestion')}</tbody></table></div>
  <div><div class="box"><h3>Actualizar tarifa</h3><p class="small muted">Corregí cada valor en la tabla o aplicá el mismo porcentaje a todos.</p>
  <div class="filters"><div><label for="tpct">Ajuste polinómico (%)</label><input id="tpct" type="number" step="0.01" placeholder="Ej.: 7,85"></div><button class="btn" style="flex:none" data-a="aplicarPct">Aplicar a todos</button></div>
  <label class="field"><span>Nombre de la versión</span><input id="tnom" value="${esc(A.tarNom || cur.nombre.replace(/ \w+ \d{4}$/, ''))}"></label>
  <label class="field"><span>Orden de compra / referencia</span><input id="toc" value="${esc(A.tarOc ?? cur.oc ?? '')}"></label>
  <label class="field"><span>Vigente desde</span><input id="tdesde" type="date" value="${esc(A.tarDesde || A.mes + '-01')}"></label>
  <div class="rowacts"><button class="btn p" data-a="guardarTar">Guardar nueva versión</button>${A.tarEdit ? '<button class="btn" data-a="descartarTar">Descartar cambios</button>' : ''}</div></div>
  <div class="box"><h3>Historial de versiones</h3><table><thead><tr><th>Vigente desde</th><th>Versión</th><th class="n">0–3.000 km</th><th class="n">Hora normal</th></tr></thead><tbody>${L.map(x => `<tr><td>${fFechaL(x.desde + 'T12:00')}</td><td>${esc(x.nombre)}</td><td class="n">${money(x.km[0])}</td><td class="n">${money(x.hn)}</td></tr>`).join('')}</tbody></table></div></div></div>`;
}
function pInf() {
  const [d, h] = [A.desde, new Date(A.hasta - 864e5)];
  return `<h2>Informes PDF</h2><div class="grid2">
  <div class="box"><h3>Informe general</h3>
    <div class="form-grid"><label class="field"><span>Desde</span><input type="date" id="idesde" value="${diaKey(d)}"></label><label class="field"><span>Hasta</span><input type="date" id="ihasta" value="${diaKey(h)}"></label>
    <label class="field full"><span>Vehículo</span>${selVeh('iveh', '')}</label></div>
    <p class="small muted" style="margin:4px 0">Secciones</p>
    ${[['res', 'Resumen y alertas', 1], ['chk', 'Checks pre-uso (puntos que no cumplen y service)', 1], ['nov', 'Novedades y emergencias', 1], ['fuera', 'Fuera de turno (km detectados y usos declarados)', 1], ['adic', 'Viajes adicionales (por cliente y detalle)', 1], ['rel', 'Relevos de choferes', 1], ['camb', 'Cambios de vehículo', 1], ['cha', 'Charlas de seguridad y asistencia', 1], ['km', 'Km por vehículo (odómetro, vales, fuera de turno)', 1], ['vch', 'Vales y horas por chofer', 1], ['comb', 'Combustible, consumo y precio por litro de cada carga', 1], ['liq', 'Liquidación Arauco', 1], ['serv', 'Servicios fijos', 1], ['dv', 'Detalle de todos los vales', 0], ['dt', 'Detalle de todos los turnos', 0], ['dc', 'Detalle de cargas de combustible', 0]].map(([k, l, on]) => `<label class="chk"><input type="checkbox" data-sec="${k}" ${on ? 'checked' : ''}> ${l}</label>`).join('')}
    <button class="btn p" style="margin-top:12px" data-a="pdfGeneral">Generar PDF</button></div>
  <div><div class="box"><h3>Informe de un viaje</h3><p class="small muted">También podés generarlo desde la lista de Vales, con el botón PDF de cada fila.</p>
    <label class="field"><span>Número de vale</span><input id="ivale" inputmode="numeric" placeholder="Ej.: 1052"></label><button class="btn p" data-a="pdfValeN">Generar PDF del viaje</button></div>
  <div class="box"><h3>Para Excel</h3><p class="small muted">Copia la tabla para pegarla en Excel o Google Sheets.</p><div class="rowacts"><button class="btn" data-a="copiarKm">Km y consumo por vehículo</button><button class="btn" data-a="copiarLiq">Liquidación Arauco</button><button class="btn" data-a="copiarVales">Vales del mes</button></div></div></div></div>`;
}

/* ---------- configuración ---------- */
function tagDoc(v, D) {
  const e = estadoVence(v[D.vence]);
  if (!docCargado(v, D) && !e) return `<span class="tag g">${D.corto}: falta</span>`;
  if (!e) return `<span class="tag b">${D.corto}: sin vencimiento</span>`;
  return e.vencido ? `<span class="tag w">${D.corto} vencid${D.fem ? 'a' : 'o'}</span>` : e.pronto ? `<span class="tag a">${D.corto} vence ${fFecha(v[D.vence] + 'T12:00')}</span>` : `<span class="tag ok">${D.corto} al día</span>`;
}
const tagsDocs = v => `<span class="docs-tags">${DOCS.map(D => tagDoc(v, D)).join('')}</span>`;
function datosChoferHTML(v) {
  const caja = (k, tit) => `<div class="dch-foto">${v[k] ? `<button data-a="foto" data-p="${esc(v[k])}" data-t="${esc(tit + ' · ' + v.chofer_nombre + ' · ' + v.patente)}"><img data-path="${esc(v[k])}" alt="${esc(tit)}"></button>` : `<div class="dch-vacia">Sin foto</div>`}<div class="dch-pie"><strong>${tit}</strong><label class="btn sm">${v[k] ? 'Cambiar' : 'Subir'}<input type="file" accept="image/*" hidden data-dch="${k}"></label></div></div>`;
  const fila = D => { const e = estadoVence(v[D.vence]); return `<label class="field"><span>Vencimiento: ${D.corto}</span><input type="date" data-venc="${D.vence}" value="${esc(v[D.vence] || '')}"></label><div class="field"><span>Estado</span><div style="padding-top:8px">${tagDoc(v, D)}${e ? ` <span class="small muted">${e.vencido ? 'hace ' + -e.d + ' días' : 'faltan ' + e.d + ' días'}</span>` : ''}${v[D.act] ? `<br><span class="small muted">El chofer lo cargó el ${fFecha(v[D.act])}</span>` : ''}</div></div>`; };
  return `<h3>${esc(v.chofer_nombre || 'Chofer')} · ${esc(v.patente)}</h3>
  <div class="dch">${caja('chofer_foto', 'Foto del chofer')}${caja('carnet_frente', 'Carnet: frente')}${caja('carnet_dorso', 'Carnet: dorso')}${caja('vtv_foto', 'VTV')}${caja('seguro_foto', 'Seguro')}</div>
  <div class="form-grid" style="margin-top:12px">${DOCS.map(fila).join('')}
  <label class="field full"><span>Compañía de seguros</span><input id="dchCia" maxlength="80" value="${esc(v.seguro_compania || '')}"></label></div>
  <p class="small muted">El chofer carga su foto y estos documentos desde la app, tocando su nombre en la pantalla de inicio.</p>
  <div class="rowacts"><button class="btn" data-cerrar>Cerrar</button><button class="btn p" id="dchGuardar">Guardar vencimientos</button></div>`;
}
function abrirDatosChofer(id) {
  const v = A.cat.vehiculos.find(x => x.id === id); if (!v) return;
  modal(datosChoferHTML(v)); fotosRemotas($('#mbody'));
  const recargar = async () => { A.cat = await A.db.catalogos('admin'); renderPanel(); abrirDatosChofer(id); };
  $('#mbody').querySelectorAll('input[data-dch]').forEach(inp => inp.onchange = async () => {
    if (!inp.files[0]) return;
    try { cargando(true, 'Subiendo foto…'); const { blob } = await leerFoto(inp.files[0]); const path = await A.db.subirFoto(v.id, blob, inp.dataset.dch.replace('_', '-')); await A.db.guardar('vehiculos', { id: v.id, [inp.dataset.dch]: path }); await recargar(); toast('Foto guardada.'); }
    catch (e) { toast(traducirError(e), 5000); } finally { cargando(false); }
  });
  $('#dchGuardar').onclick = async () => {
    const o = { id: v.id, seguro_compania: $('#dchCia').value.trim() || null };
    $('#mbody').querySelectorAll('input[data-venc]').forEach(i => o[i.dataset.venc] = i.value || null);
    try { cargando(true, 'Guardando…'); await A.db.guardar('vehiculos', o); await recargar(); toast('Guardado.'); }
    catch (e) { toast(traducirError(e), 5000); } finally { cargando(false); }
  };
}
function pCfgV() {
  return `<div class="hdr"><h2>Vehículos y choferes</h2><button class="btn p" data-a="editVeh">Agregar vehículo</button></div>
  <p class="small muted">Cada vehículo tiene un chofer fijo, que entra a la app con la patente y un PIN.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Patente</th><th>Modelo</th><th>Tipo</th><th>Combustible</th><th class="n">Km/L ref.</th><th>Chofer</th><th>Acceso</th><th>Estado</th><th></th></tr></thead><tbody>
  ${A.cat.vehiculos.map(v => `<tr><td>${PLATE(v.patente)}</td><td>${esc(v.modelo)}</td><td>${v.tipo}</td><td>${v.combustible}</td><td class="n">${nf(v.consumo_ref, 1)}</td><td><button class="chofer-cel" data-a="datosChofer" data-id="${v.id}" title="Foto y documentos del chofer">${avatarChofer(v)}<span>${esc(v.chofer_nombre) || '<span class="muted">Sin chofer</span>'}${tagsDocs(v)}</span></button></td><td id="acc-${v.id}"><span class="muted small">…</span></td><td>${v.activo ? '<span class="tag ok">Activo</span>' : '<span class="tag g">Inactivo</span>'}</td><td><div class="rowacts"><button class="btn sm" data-a="editVeh" data-id="${v.id}">Editar</button><button class="btn sm" data-a="pin" data-id="${v.id}">PIN</button><button class="btn sm" data-a="borrarChofer" data-id="${v.id}">Borrar chofer</button><button class="btn sm" data-a="borrarVeh" data-id="${v.id}">Eliminar</button></div></td></tr>`).join('') || '<tr><td class="empty" colspan="9">Todavía no hay vehículos.</td></tr>'}
  </tbody></table></div>`;
}
async function cargarAccesos() {
  try { const ch = await A.db.choferes(); A.accesos = new Set(ch.map(c => c.vehiculo_id)); A.cat.vehiculos.forEach(v => { const el = document.getElementById('acc-' + v.id); if (el) el.innerHTML = A.accesos.has(v.id) ? '<span class="tag ok">Con acceso</span>' : '<span class="tag a">Sin acceso</span>'; }); } catch (e) { console.warn(e); }
}
function pCfgR() {
  const TT = { km: 'Recorrido (por km)', celulosa: 'Viaje corto celulosa', piray: 'Viaje corto Piray', gestion: 'Gestión planta celulosa' };
  const sinEmp = A.cat.recorridos.filter(r => r.activo && !r.empresa).length, sinKm = A.cat.recorridos.filter(r => r.activo && r.tipo === 'km' && !Number(r.km)).length;
  return `<div class="hdr"><h2>Recorridos</h2><div class="rowacts">${botonesExcel('recorridos')}<button class="btn p" data-a="editRec">Agregar recorrido</button></div></div><p class="small muted">Lo que el chofer elige al iniciar un viaje. Los km y la empresa se cargan acá y salen solos en cada vale (también en los vales ya hechos con ese recorrido, si estaban vacíos).</p>
  ${sinEmp || sinKm ? `<p class="small"><span class="tag a">Para completar</span> ${[sinEmp ? `${sinEmp} recorrido${sinEmp > 1 ? 's' : ''} sin empresa` : '', sinKm ? `${sinKm} sin km` : ''].filter(Boolean).join(' · ')}</p>` : ''}
  <div class="scroll"><table class="stack"><thead><tr><th>Origen</th><th>Destino</th><th>Empresa</th><th class="n">Km</th><th>Tipo</th><th class="n">Orden</th><th>Estado</th><th></th></tr></thead><tbody>
  ${A.cat.recorridos.map(r => `<tr><td>${esc(r.origen)}</td><td>${esc(r.destino)}</td><td>${r.empresa ? esc(r.empresa) : '<span class="tag a">Sin empresa</span>'}</td><td class="n">${nf(r.km, 1)}</td><td>${TT[r.tipo]}</td><td class="n">${r.orden}</td><td>${r.activo ? '<span class="tag ok">Activo</span>' : '<span class="tag g">Inactivo</span>'}</td><td><button class="btn sm" data-a="editRec" data-id="${r.id}">Editar</button></td></tr>`).join('')}
  </tbody></table></div>`;
}
// Empresas: para quién se hace cada recorrido o tramo
const EMPS = () => A.cat.empresas || [];
const optsEmp = (actual, vacio = 'Sin empresa') => { const l = EMPS().filter(e => e.activo || e.nombre === actual).map(e => [e.nombre, e.nombre]); if (actual && !l.some(x => x[0] === actual)) l.push([actual, actual + ' (no está en la lista)']); return [['', vacio], ...l]; };
const tagEmp = e => e ? ` <span class="tag emp">${esc(e)}</span>` : '';
function pCfgE() {
  const l = EMPS(), uso = n => A.cat.recorridos.filter(r => r.empresa === n).length;
  return `<div class="hdr"><h2>Empresas</h2><div class="rowacts">${botonesExcel('empresas')}<button class="btn p" data-a="editEmp">Agregar empresa</button></div></div><p class="small muted">Para quién se hace cada viaje. Se elige en cada recorrido (Configuración → Recorridos) y el chofer la elige cuando escribe un tramo que no está en la lista.</p>
  <div class="scroll"><table class="stack"><thead><tr><th>Empresa</th><th class="n">Recorridos</th><th class="n">Orden</th><th>Estado</th><th></th></tr></thead><tbody>
  ${l.map(e => `<tr><td><strong>${esc(e.nombre)}</strong></td><td class="n">${uso(e.nombre)}</td><td class="n">${e.orden}</td><td>${e.activo ? '<span class="tag ok">Activa</span>' : '<span class="tag g">Inactiva</span>'}</td><td><button class="btn sm" data-a="editEmp" data-id="${e.id}">Editar</button></td></tr>`).join('') || '<tr><td class="empty" colspan="5">No hay empresas cargadas.</td></tr>'}
  </tbody></table></div>`;
}
function pCfgS() {
  return `<div class="hdr"><h2>Servicios fijos</h2><div class="rowacts">${botonesExcel('servicios')}<button class="btn p" data-a="editSrv">Agregar servicio</button></div></div>
  <div class="box" style="max-width:520px"><h3>Control de diferencias</h3><div class="filters"><div><label for="umbral">Alertar si los km reales superan a los de vales en más de (%)</label><input id="umbral" type="number" min="5" max="100" value="${umbral()}"></div></div></div>
  <div class="scroll"><table class="stack"><thead><tr><th>Empresa</th><th>Vehículo</th><th class="n">Km por servicio</th><th class="n">Valor mensual</th><th class="n">Valor extra</th><th>Estado</th><th></th></tr></thead><tbody>
  ${A.cat.servicios.map(s => `<tr><td>${esc(s.empresa)}</td><td>${s.vehiculo_id ? PLATE(V(s.vehiculo_id).patente) : '—'}</td><td class="n">${nf(s.km_por_servicio)}</td><td class="n">${money(s.valor_mensual)}</td><td class="n">${money(s.valor_extra)}</td><td>${s.activo ? '<span class="tag ok">Activo</span>' : '<span class="tag g">Inactivo</span>'}</td><td><button class="btn sm" data-a="editSrv" data-id="${s.id}">Editar</button></td></tr>`).join('') || '<tr><td class="empty" colspan="7">No hay servicios cargados.</td></tr>'}
  </tbody></table></div>`;
}
const aLocal = iso => { if (!iso) return ''; const d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
function formModal(titulo, campos, val, onSave, recargar) {
  modal(`<h3>${esc(titulo)}</h3><form id="fm" class="form-grid" novalidate>${campos.map(c => {
    const v = val[c.k] ?? c.def ?? '';
    if (c.type === 'check') return `<label class="chk full"><input type="checkbox" name="${c.k}" ${v ? 'checked' : ''}> ${esc(c.label)}</label>`;
    if (c.type === 'textarea') return `<label class="field full"><span>${esc(c.label)}</span><textarea name="${c.k}" rows="${c.rows || 3}">${esc(v)}</textarea></label>`;
    if (c.type === 'datetime-local') return `<label class="field${c.full ? ' full' : ''}"><span>${esc(c.label)}</span><input name="${c.k}" type="datetime-local" value="${aLocal(v)}"></label>`;
    if (c.type === 'select') return `<label class="field${c.full ? ' full' : ''}"><span>${esc(c.label)}</span><select name="${c.k}">${c.opts.map(([o, l]) => `<option value="${esc(o)}"${String(v) === String(o) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
    return `<label class="field${c.full ? ' full' : ''}"><span>${esc(c.label)}</span><input name="${c.k}" type="${c.type || 'text'}" ${c.step ? `step="${c.step}"` : ''} ${c.type === 'number' ? 'inputmode="decimal"' : ''} value="${esc(v)}" ${c.req ? 'required' : ''}></label>`;
  }).join('')}<p class="err full" id="fmerr"></p><div class="rowacts full"><button type="button" class="btn" data-cerrar>Cancelar</button><button class="btn p" type="submit">Guardar</button></div></form>`);
  $('#fm').onsubmit = async e => {
    e.preventDefault(); const o = {};
    for (const c of campos) { const el = e.target.elements[c.k]; o[c.k] = c.type === 'check' ? el.checked : c.type === 'number' ? (el.value === '' ? null : Number(el.value)) : c.type === 'datetime-local' ? (el.value ? new Date(el.value).toISOString() : null) : el.value.trim(); if (c.req && (o[c.k] === '' || o[c.k] == null)) { $('#fmerr').textContent = 'Completá: ' + c.label; return; } }
    try { cargando(true, 'Guardando…'); await onSave(o); cerrarModal(); if (recargar) await cargarPeriodo(true); else { A.cat = await A.db.catalogos('admin'); renderPanel(); } toast('Guardado.'); }
    catch (err) { $('#fmerr').textContent = traducirError(err); } finally { cargando(false); }
  };
}

/* ---------- acciones del panel ---------- */
async function copiar(t) { try { await navigator.clipboard.writeText(t); toast('Copiado. Pegalo en Excel o Google Sheets.'); } catch (e) { modal(`<p>Seleccioná y copiá:</p><textarea style="width:100%;height:260px">${esc(t)}</textarea><button class="btn p" data-cerrar style="width:100%;margin-top:8px">Cerrar</button>`); } }
function tsvKm(D) { const st = Object.values(stats(D)); return ['Patente\tModelo\tChofer\tCombustible\tTurnos\tHoras\tKm odómetro\tKm vales\tKm fuera de turno\tLitros\tImporte\tKm/L real\tKm/L referencia', ...st.map(o => [o.v.patente, o.v.modelo, o.v.chofer_nombre, o.v.combustible, o.turnos, nf(o.horas, 1), o.kmO, o.kmV, o.gap, nf(o.lt, 1), nf(o.imp, 2), o.kml ? nf(o.kml, 1) : '', nf(o.v.consumo_ref, 1)].join('\t'))].join('\n'); }
function tsvLiq(D, hasta) { const { rows } = liq(D, hasta, A.base); return ['Patente\tChofer\tKm\tEscala\tImporte km\tHoras normales\tHoras 50%\tHoras 100%\tImporte horas\tCortos celulosa\tCortos Piray\tGestiones\tImporte cortos\tTotal', ...rows.map(r => [r.v.patente, r.v.chofer_nombre, r.km, ESC[r.tramo], nf(r.imKm, 2), nf(r.hn, 1), nf(r.h50, 1), nf(r.h100, 1), nf(r.imH, 2), r.ct.celulosa, r.ct.piray, r.ct.gestion, nf(r.imC, 2), nf(r.total, 2)].join('\t'))].join('\n'); }
function guardarTarCampos() {
  const L = A.cat.tarifas.slice().sort((a, b) => b.desde.localeCompare(a.desde)), t = JSON.parse(JSON.stringify(A.tarEdit || L[0]));
  document.querySelectorAll('[data-tk]').forEach(el => { const v = parseFloat(el.value); if (!(v >= 0)) return; if (el.dataset.ti != null) t.km[+el.dataset.ti] = v; else t[el.dataset.tk] = v; });
  if ($('#tnom')) A.tarNom = $('#tnom').value; if ($('#toc')) A.tarOc = $('#toc').value; if ($('#tdesde')) A.tarDesde = $('#tdesde').value;
  if (JSON.stringify(t) !== JSON.stringify(L[0])) A.tarEdit = t;
}
const accPanel = {
  formRelevo: d => formRelevo(d.id),
  formCambio: d => formCambio(d.id),
  terminarCambioAdm: async d => { const c = A.per.cambios.find(x => x.id === d.id); if (!c) return; try { cargando(true, 'Guardando…'); await A.db.guardar('cambios_vehiculo', { id: c.id, fin: new Date().toISOString() }); await cargarPeriodo(true); toast('Cambio de vehículo terminado.'); } catch (e) { toast(traducirError(e), 6000); } finally { cargando(false); } },
  copiarCambios: () => copiar(['N°\tInicio\tFin\tHoras\tChofer\tSu vehículo\tVehículo usado\tTitular del vehículo usado\tMotivo\tKm\tObservaciones', ...cambiosDe().map(c => [c.numero, fFechaL(c.inicio) + ' ' + fHora(c.inicio), c.fin ? fFechaL(c.fin) + ' ' + fHora(c.fin) : 'en curso', nf(horasRel(c), 1), c.chofer_nombre, c.patente_propia, c.patente, c.titular_nombre, c.motivo, kmCambio(c) || '', (c.observaciones || '').replace(/\s+/g, ' ')].join('\t'))].join('\n')),
  pdfRelevos: () => { const R = relevosAlcance(); if (R.l) pdfRelevos(R); },
  copiarRelevos: () => { const R = relevosAlcance(); if (!R.l) return; copiar(['N°\tInicio\tFin\tHoras\tPatente\tVehículo\tChofer que relevó\tChofer relevado\tMotivo\tKm\tObservaciones', ...relevosDe(R).map(r => [r.numero, fFechaL(r.inicio) + ' ' + fHora(r.inicio), r.fin ? fFechaL(r.fin) + ' ' + fHora(r.fin) : 'en curso', nf(horasRel(r), 1), patRel(r), r.vehiculo_modelo || V(r.vehiculo_id).modelo, r.relevante_nombre, r.relevado_nombre, r.motivo, kmRel(r) ?? '', (r.observaciones || '').replace(/\s+/g, ' ')].join('\t'))].join('\n')); },
  datosChofer: d => abrirDatosChofer(d.id),
  asignarVale: d => {
    const v = A.per.vales.find(x => String(x.id) === String(d.id)); if (!v) return;
    const [o0, d0] = String(v.descripcion).split('→').map(z => z.trim()), recs = A.cat.recorridos.filter(r => r.activo).slice().sort((a, b) => recNombre(a).localeCompare(recNombre(b)));
    modal(`<h3>Asignar recorrido · vale N° ${v.id}</h3><p class="small">El chofer escribió <strong>${esc(v.descripcion)}</strong>${Number(v.km) > 0 ? ` y cargó <strong>${nf(v.km)} km</strong>` : ''}${v.empresa ? ` para <strong>${esc(v.empresa)}</strong>` : ''} (${fFecha(v.inicio)} ${fHora(v.inicio)} · ${esc(v.chofer_nombre || '')}).</p>
    <form id="fav" class="form-grid" novalidate><label class="field full"><span>Elegí un recorrido existente</span><select name="rec"><option value="">— Crear uno nuevo con este tramo —</option>${recs.map(r => `<option value="${r.id}">${esc(recNombre(r))}${r.empresa ? ' · ' + esc(r.empresa) : ''} · ${nf(r.km)} km</option>`).join('')}</select></label>
    <div id="favNuevo" class="full form-grid"><label class="field"><span>Origen</span><input name="origen" value="${esc(o0 || '')}"></label><label class="field"><span>Destino</span><input name="destino" value="${esc(d0 || '')}"></label><label class="field"><span>Km del recorrido</span><input name="km" type="number" step="0.1" min="0" value="${Number(v.km) > 0 ? v.km : ''}"></label><label class="field"><span>Empresa</span><select name="empresa">${optsEmp(v.empresa, '— Elegí la empresa —').map(([k, t]) => `<option value="${esc(k)}"${k === (v.empresa || '') ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label><p class="small muted full" style="margin:0">Se agrega a la lista de recorridos: la próxima vez el chofer lo encuentra.</p></div>
    ${notaAsigHTML()}
    <p class="err full" id="fmerr"></p><div class="rowacts full"><button type="button" class="btn" data-cerrar>Cancelar</button><button class="btn p" type="submit">Asignar</button></div></form>`);
    const f = $('#fav'); f.rec.onchange = () => { $('#favNuevo').hidden = !!f.rec.value; }; notaAsigBind(f);
    f.onsubmit = async e => { e.preventDefault(); try {
      let r = f.rec.value ? A.cat.recorridos.find(x => x.id === f.rec.value) : null;
      if (!r) { const km = Number(f.km.value); if (!f.origen.value.trim() || !f.destino.value.trim()) throw new Error('Completá origen y destino.'); if (!(km > 0)) throw new Error('Cargá los km del recorrido.'); if (!f.empresa.value) throw new Error('Elegí para qué empresa es el recorrido.');
        cargando(true, 'Guardando…'); if (!EMPS().some(x => x.nombre === f.empresa.value)) await A.db.guardar('empresas', { nombre: f.empresa.value, orden: EMPS().length + 1, activo: true });
        r = await A.db.guardar('recorridos', { origen: f.origen.value.trim().toUpperCase(), destino: f.destino.value.trim().toUpperCase(), km, tipo: 'km', activo: true, orden: 0, empresa: f.empresa.value }); A.cat = await A.db.catalogos('admin'); }
      const km = Number(r.km) > 0 ? r.km : Number(v.km) || 0;
      cargando(true, 'Guardando…'); await A.db.guardar('vales', { id: v.id, recorrido_id: r.id, descripcion: recNombre(r), tipo: r.tipo, km, empresa: r.empresa || v.empresa || '', asignado: new Date().toISOString(), nota_admin: f.nota.value.trim().slice(0, 200) }); cerrarModal(); await cargarPeriodo(true); toast(`Vale N° ${v.id}: ${recNombre(r)} · ${nf(km)} km. Se avisó al chofer.`);
    } catch (err) { $('#fmerr').textContent = traducirError(err); } finally { cargando(false); } };
  },
  asignarMarca: d => {
    const m = A.per.marcas.find(x => String(x.id) === String(d.id)); if (!m) return; const vv = V(m.vehiculo_id), ss = A.cat.servicios.filter(x => x.activo).sort((a, b) => (b.vehiculo_id === m.vehiculo_id) - (a.vehiculo_id === m.vehiculo_id) || a.empresa.localeCompare(b.empresa));
    modal(`<h3>Asignar servicio · ${esc(vv.patente)}</h3><p class="small">El chofer marcó <strong>${esc(m.tipo)}</strong> en <strong>${esc(m.tramo || 'un tramo sin nombre')}</strong>${Number(m.km) > 0 ? ` (${nf(m.km)} km)` : ''}${m.empresa ? ` para <strong>${esc(m.empresa)}</strong>` : ''} (${fFecha(m.hora)} ${fHora(m.hora)} · ${esc(m.chofer_nombre || '')}).</p>
    <form id="fam" class="form-grid" novalidate><label class="field full"><span>Elegí un servicio fijo</span><select name="srv"><option value="">— Crear uno nuevo para ${esc(vv.patente)} —</option>${ss.map(x => `<option value="${x.id}">${esc(x.empresa)}${x.vehiculo_id ? ' · ' + esc(V(x.vehiculo_id).patente) : ''}</option>`).join('')}</select></label>
    <div id="famNuevo" class="full form-grid"><label class="field full"><span>Nombre del servicio</span><input name="empresa" value="${esc(m.tramo || '')}"></label><label class="field"><span>Km por servicio</span><input name="km" type="number" step="0.1" min="0" value="${Number(m.km) > 0 ? m.km : 0}"></label><p class="small muted full" style="margin:0">Los valores en pesos se cargan después en Servicios (config.).</p></div>
    ${notaAsigHTML()}
    <p class="err full" id="fmerr"></p><div class="rowacts full"><button type="button" class="btn" data-cerrar>Cancelar</button><button class="btn p" type="submit">Asignar</button></div></form>`);
    const f = $('#fam'); f.srv.onchange = () => { $('#famNuevo').hidden = !!f.srv.value; }; notaAsigBind(f);
    f.onsubmit = async e => { e.preventDefault(); try {
      let sv = f.srv.value ? A.cat.servicios.find(x => x.id === f.srv.value) : null;
      if (!sv) { if (!f.empresa.value.trim()) throw new Error('Escribí el nombre del servicio.'); cargando(true, 'Guardando…'); sv = await A.db.guardar('servicios', { empresa: f.empresa.value.trim(), vehiculo_id: m.vehiculo_id, km_por_servicio: Number(f.km.value) || 0, valor_mensual: 0, valor_extra: 0, activo: true }); A.cat = await A.db.catalogos('admin'); }
      const km = Number(sv.km_por_servicio) > 0 ? sv.km_por_servicio : Number(m.km) || 0;
      cargando(true, 'Guardando…'); await A.db.guardar('marcas', { id: m.id, servicio_id: sv.id, km, asignado: new Date().toISOString(), nota_admin: f.nota.value.trim().slice(0, 200) }); cerrarModal(); await cargarPeriodo(true); toast('Marca asignada a ' + sv.empresa + '. Se avisó al chofer.');
    } catch (err) { $('#fmerr').textContent = traducirError(err); } finally { cargando(false); } };
  },
  formCharla: d => {
    const c = d.id ? A.per.charlas.find(x => x.id === d.id) : null, vs = A.cat.vehiculos.filter(v => v.activo !== false && v.chofer_nombre);
    const def = new Date(); def.setDate(def.getDate() + 3); def.setHours(17, 0, 0, 0);
    const v = c || { tipo: 'charla', tema: '', descripcion: '', fecha: def.toISOString(), duracion_min: 45, lugar: 'Base GT', disertante: (A.per.charlas.slice(-1)[0] || {}).disertante || '', convocados: null };
    modal(`<h3>${c ? 'Editar' : 'Programar'} charla${c ? ' N° ' + c.numero : ''}</h3><form id="fch" class="form-grid" novalidate>
      <label class="field"><span>Tipo</span><select name="tipo">${Object.entries(CH_TIPOS).map(([k, l]) => `<option value="${k}"${v.tipo === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field"><span>Fecha y hora</span><input name="fecha" type="datetime-local" value="${aLocal(v.fecha)}"></label>
      <label class="field full"><span>Tema</span><input name="tema" maxlength="200" value="${esc(v.tema)}" placeholder="Ej.: Manejo defensivo en ruta"></label>
      <label class="field full"><span>Temario o descripción (opcional)</span><textarea name="descripcion" rows="3" maxlength="2000">${esc(v.descripcion)}</textarea></label>
      <label class="field"><span>Duración (minutos)</span><input name="duracion_min" type="number" min="5" max="600" value="${v.duracion_min}"></label>
      <label class="field"><span>Lugar</span><input name="lugar" maxlength="200" value="${esc(v.lugar)}"></label>
      <label class="field full"><span>A cargo de (prevencionista o disertante)</span><input name="disertante" maxlength="120" value="${esc(v.disertante)}"></label>
      ${c ? `<label class="field"><span>Estado</span><select name="estado">${Object.entries(CH_EST).map(([k, [l]]) => `<option value="${k}"${c.estado === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
      <div class="field full"><span>Convocados</span><label class="chk"><input type="checkbox" id="chTodos" ${v.convocados ? '' : 'checked'}> Todos los choferes</label>
      <div id="chLista" class="ch-lista" ${v.convocados ? '' : 'hidden'}>${vs.map(x => `<label class="chk"><input type="checkbox" name="conv" value="${x.id}" ${!v.convocados || v.convocados.includes(x.id) ? 'checked' : ''}> ${esc(x.chofer_nombre)} <span class="muted">· ${esc(x.patente)}</span></label>`).join('')}</div></div>
      <p class="err full" id="fmerr"></p><div class="rowacts full"><button type="button" class="btn" data-cerrar>Cancelar</button><button class="btn p" type="submit">Guardar</button></div></form>`);
    $('#chTodos').onchange = e => { $('#chLista').hidden = e.target.checked; };
    $('#fch').onsubmit = async e => {
      e.preventDefault(); const f = e.target.elements, o = { tipo: f.tipo.value, tema: f.tema.value.trim(), descripcion: f.descripcion.value.trim(), fecha: f.fecha.value ? new Date(f.fecha.value).toISOString() : null, duracion_min: Number(f.duracion_min.value) || 0, lugar: f.lugar.value.trim(), disertante: f.disertante.value.trim() };
      if (c) o.estado = f.estado.value;
      o.convocados = $('#chTodos').checked ? null : [...document.querySelectorAll('#chLista input:checked')].map(x => x.value);
      try {
        if (!o.tema) throw new Error('Escribí el tema de la charla.'); if (!o.fecha) throw new Error('Elegí la fecha y la hora.');
        if (!(o.duracion_min >= 5 && o.duracion_min <= 600)) throw new Error('La duración va de 5 a 600 minutos.');
        if (o.convocados && !o.convocados.length) throw new Error('Elegí al menos un chofer, o marcá "Todos los choferes".');
        cargando(true, 'Guardando…'); const g = await A.db.guardar('charlas', c ? { id: c.id, ...o } : o); cerrarModal(); await cargarPeriodo(true);
        if (!c) modal(`<h3>Charla programada</h3><p>${esc(g.tema)}<br><span class="muted">${fechaCharla(g)}</span></p><p class="small">Los choferes convocados ya la ven en la app. ¿Querés mandarles el aviso por WhatsApp?</p><div class="rowacts"><button class="btn" data-cerrar>Ahora no</button><a class="btn p" href="${waLink(textoCharla(g))}" target="_blank" rel="noopener" data-cerrar>Enviar por WhatsApp</a></div>`);
        else toast('Guardado.');
      } catch (err) { $('#fmerr').textContent = traducirError(err); } finally { cargando(false); }
    };
  },
  verCharla: d => {
    const c = A.per.charlas.find(x => x.id === d.id); if (!c) return; const as = A.per.axc[c.id] || [], cv = convocadosDe(c), [et, ec] = CH_EST[c.estado] || ['', ''];
    const ausentes = cv.filter(v => !as.some(a => a.vehiculo_id === v.id));
    modal(`<h3>${esc(CH_TIPOS[c.tipo] || 'Charla')} N° ${c.numero} <span class="tag ${ec}">${et}</span></h3><p><strong>${esc(c.tema)}</strong><br><span class="muted">${fechaCharla(c)} · ${c.duracion_min} min${c.lugar ? ' · ' + esc(c.lugar) : ''}${c.disertante ? '<br>A cargo de ' + esc(c.disertante) : ''}</span></p>
    <h4 style="margin:12px 0 4px">Presentes (${as.length} de ${cv.length})</h4><table class="stack"><thead><tr><th>Chofer</th><th>Vehículo</th><th>Registro</th><th>Foto</th><th></th></tr></thead><tbody>
    ${as.slice().sort((a, b) => a.hora.localeCompare(b.hora)).map(a => `<tr><td>${esc(a.chofer_nombre || V(a.vehiculo_id).chofer_nombre)}</td><td>${PLATE(V(a.vehiculo_id).patente)}</td><td class="nw">${fHora(a.hora)} · ${a.origen === 'admin' ? 'cargada por administración' : 'desde la app'}${a.observaciones ? `<div class="small muted">${esc(a.observaciones)}</div>` : ''}${a.lat ? ` <a class="small" href="https://maps.google.com/?q=${a.lat},${a.lng}" target="_blank" rel="noopener">ubicación</a>` : ''}</td><td>${a.foto ? `<button class="btn sm" data-a="foto" data-p="${esc(a.foto)}" data-t="${esc(a.chofer_nombre || '')} · ${esc(c.tema)}">Ver</button>` : '—'}</td><td><button class="btn sm" data-a="quitarAsis" data-id="${a.id}" data-c="${c.id}">Quitar</button></td></tr>`).join('') || '<tr><td class="empty" colspan="5">Todavía nadie registró asistencia.</td></tr>'}</tbody></table>
    ${ausentes.length ? `<h4 style="margin:14px 0 4px">Sin registro (${ausentes.length})</h4><div class="ch-aus">${ausentes.map(v => `<div><span>${esc(v.chofer_nombre)} <span class="muted">· ${esc(v.patente)}</span></span><button class="btn sm" data-a="presenteAdmin" data-v="${v.id}" data-c="${c.id}">Marcar presente</button></div>`).join('')}</div>` : ''}
    <h4 style="margin:14px 0 4px">Fotos del evento</h4><div class="nov-fotos">${(c.fotos || []).map((f, i) => `<button class="btn sm" data-a="foto" data-p="${esc(f)}" data-t="${esc(c.tema)} · foto ${i + 1}">Foto ${i + 1}</button>`).join('')}<label class="btn sm">Subir foto<input type="file" accept="image/*" id="chFoto" data-c="${c.id}" hidden></label></div>
    <div class="rowacts" style="margin-top:14px;flex-wrap:wrap">${c.estado === 'programada' ? `<button class="btn p" data-a="realizadaCharla" data-id="${c.id}">Marcar como realizada</button>` : ''}<button class="btn" data-a="pdfCharla" data-id="${c.id}">Registro PDF</button><a class="btn" href="${waLink(textoCharla(c))}" target="_blank" rel="noopener">WhatsApp</a><button class="btn" data-cerrar>Cerrar</button></div>`);
  },
  presenteAdmin: d => { const c = A.per.charlas.find(x => x.id === d.c), v = V(d.v); formModal('Marcar presente · ' + v.chofer_nombre, [{ k: 'observaciones', label: 'Observación (ej.: firmó la planilla en papel)', type: 'textarea' }], { observaciones: 'Firmó la planilla en papel' }, async o => { await A.db.guardar('asistencias', { charla_id: c.id, vehiculo_id: v.id, origen: 'admin', hora: c.fecha, observaciones: o.observaciones }); }, true); },
  quitarAsis: d => { modal(`<h3>¿Quitar esta asistencia?</h3><p>Se borra el registro de asistencia de ese chofer a la charla. No se puede deshacer.</p><div class="rowacts"><button class="btn" data-cerrar>Cancelar</button><button class="btn p" id="okq">Quitar</button></div>`); $('#okq').onclick = async () => { try { cargando(true); await A.db.borrar('asistencias', d.id); cerrarModal(); await cargarPeriodo(true); accPanel.verCharla({ id: d.c }); } catch (e) { toast(traducirError(e)); } finally { cargando(false); } }; },
  realizadaCharla: async d => { try { cargando(true); await A.db.guardar('charlas', { id: d.id, estado: 'realizada' }); cerrarModal(); await cargarPeriodo(true); toast('Charla marcada como realizada.'); } catch (e) { toast(traducirError(e)); } finally { cargando(false); } },
  pdfCharla: d => pdfCharla(A.per.charlas.find(x => x.id === d.id)),
  editAdic: d => { const x = A.per.adicionales.find(a => String(a.id) === String(d.id)); if (!x) return; formModal('Editar viaje adicional N° ' + x.numero, [{ k: 'cliente', label: 'Cliente', full: 1, req: 1 }, { k: 'origen', label: 'Origen' }, { k: 'destino', label: 'Destino' }, { k: 'inicio', label: 'Salida', type: 'datetime-local' }, { k: 'fin', label: 'Llegada (vacío = en curso)', type: 'datetime-local' }, { k: 'odo_ini', label: 'Odómetro al salir', type: 'number', req: 1 }, { k: 'odo_fin', label: 'Odómetro al llegar', type: 'number' }, { k: 'pasajeros', label: 'Pasajeros (uno por línea)', type: 'textarea' }, { k: 'observaciones', label: 'Observaciones', type: 'textarea' }], { ...x, pasajeros: (x.pasajeros || []).join('\n') }, o => { if (!o.inicio) throw new Error('Falta la hora de salida.'); if (!!o.fin !== (o.odo_fin != null)) throw new Error('Para finalizarlo, cargá la hora de llegada y el odómetro al llegar (o dejá los dos vacíos).'); if (o.odo_fin != null && o.odo_fin < o.odo_ini) throw new Error('El odómetro al llegar no puede ser menor al de salida.'); return A.db.guardar('adicionales', { id: x.id, ...o, pasajeros: o.pasajeros.split('\n').map(z => z.trim()).filter(Boolean) }); }, true); },
  recorridoAdic: async d => { const x = A.per.adicionales.find(a => String(a.id) === String(d.id)); if (!x) return; A.tab = 'mapa'; localStorage.setItem('gtflota-tab', 'mapa'); renderPanel(); await new Promise(r => setTimeout(r, 300)); recorridoRango(x.vehiculo_id, x.inicio, x.fin, 'Viaje adicional N° ' + x.numero); },
  copiarAdic: () => copiar(['N°\tFecha\tSalida\tLlegada\tPatente\tChofer\tCliente\tOrigen\tDestino\tPasajeros\tOdómetro salida\tOdómetro llegada\tKm\tObservaciones', ...A.per.adicionales.map(x => [x.numero, fFechaL(x.inicio), fHora(x.inicio), x.fin ? fHora(x.fin) : 'en curso', V(x.vehiculo_id).patente, CH(x), x.cliente, x.origen, x.destino, (x.pasajeros || []).join(', '), x.odo_ini, x.odo_fin ?? '', x.fin ? kmAd(x) : '', (x.observaciones || '').replace(/\s+/g, ' ')].join('\t'))].join('\n')),
  editUso: d => { const u = A.per.usos.find(x => String(x.id) === String(d.id)); if (!u) return; formModal('Editar uso fuera de turno · ' + V(u.vehiculo_id).patente, [{ k: 'motivo', label: 'Motivo', type: 'select', full: 1, opts: USO_MOTIVOS }, { k: 'detalle', label: 'Detalle', full: 1 }, { k: 'inicio', label: 'Inicio', type: 'datetime-local' }, { k: 'fin', label: 'Fin (vacío = en curso)', type: 'datetime-local' }, { k: 'odo_ini', label: 'Odómetro al empezar', type: 'number', req: 1 }, { k: 'odo_fin', label: 'Odómetro al terminar', type: 'number' }], u, o => { if (!o.inicio) throw new Error('Falta la fecha de inicio.'); if (!!o.fin !== (o.odo_fin != null)) throw new Error('Para terminarlo, cargá la hora de fin y el odómetro final (o dejá los dos vacíos).'); if (o.odo_fin != null && o.odo_fin < o.odo_ini) throw new Error('El odómetro final no puede ser menor al inicial.'); return A.db.guardar('usos', { id: u.id, ...o }); }, true); },
  recorridoUso: async d => { const u = A.per.usos.find(x => String(x.id) === String(d.id)); if (!u) return; A.tab = 'mapa'; localStorage.setItem('gtflota-tab', 'mapa'); renderPanel(); await new Promise(r => setTimeout(r, 300)); recorridoRango(u.vehiculo_id, u.inicio, u.fin, 'Uso fuera de turno · ' + usoMotivo(u.motivo)); },
  copiarFuera: () => copiar(['Fecha\tPatente\tChofer\tMotivo\tDetalle\tInicio\tFin\tOdómetro inicio\tOdómetro fin\tKm', ...A.per.usos.map(u => [fFechaL(u.inicio), V(u.vehiculo_id).patente, CH(u), usoMotivo(u.motivo), (u.detalle || '').replace(/\s+/g, ' '), fHora(u.inicio), u.fin ? fHora(u.fin) : 'en curso', u.odo_ini, u.odo_fin ?? '', u.odo_fin != null ? u.odo_fin - u.odo_ini : ''].join('\t')), '', 'Km fuera de turno detectados', 'Turno siguiente\tPatente\tChofer\tOdómetro desde\tOdómetro hasta\tKm\tDeclarados\tSin justificar', ...A.per.turnos.filter(t => t.gap > 0).map(t => { const g = A.per.gdec[t.id] || { km: 0, sin: t.gap }; return [fFechaL(t.inicio) + ' ' + fHora(t.inicio), V(t.vehiculo_id).patente, CH(t), t.odo_ini - t.gap, t.odo_ini, t.gap, g.km, g.sin].join('\t'); })].join('\n')),
  verNov: d => {
    const n = A.per.novedades.find(x => String(x.id) === String(d.id)); if (!n) return; const v = V(n.vehiculo_id), t = n.turno_id && A.per.turnos.find(x => x.id === n.turno_id), fs = n.fotos || [];
    modal(`<h3>${n.emergencia ? '<span class="tag em">Emergencia</span> ' : ''}${esc(novTipo(n.tipo))} · ${esc(v.patente)}</h3><p>${fFechaL(n.hora)} ${fHora(n.hora)} · ${esc(CH(n))}${n.odometro != null ? ' · ' + nf(n.odometro) + ' km' : ''}${t ? `<br><span class="small muted">Durante el turno de las ${fHora(t.inicio)}${t.fin ? '–' + fHora(t.fin) : ' (abierto)'}</span>` : ''}${EDIT(n)}</p>
    <p style="white-space:pre-wrap">${esc(n.descripcion)}</p>${n.revisada ? `<p class="small">${tagResol(n)} ${fFechaL(n.revisada)} ${fHora(n.revisada)}${n.nota_admin ? ' · "' + esc(n.nota_admin) + '"' : ''}<br><span class="${n.respuesta_vista ? 'ok-t' : 'muted'}">${n.respuesta_vista ? '✓ Visto por el chofer el ' + fFechaL(n.respuesta_vista) + ' a las ' + fHora(n.respuesta_vista) : 'El chofer todavía no vio la respuesta'}</span></p>` : ''}
    <div class="rowacts" style="margin-top:12px;flex-wrap:wrap">${fs.map((f, i) => `<button class="btn" data-a="foto" data-p="${esc(f)}" data-t="${esc(novTipo(n.tipo))} · ${esc(v.patente)}">Foto ${fs.length > 1 ? i + 1 : ''}</button>`).join('')}${n.lat ? `<a class="btn" href="https://maps.google.com/?q=${n.lat},${n.lng}" target="_blank" rel="noopener">Ver en el mapa</a>` : ''}${n.revisada ? '' : `<button class="btn p" data-a="revisarNov" data-id="${n.id}">Revisar y responder</button>`}<button class="btn" data-cerrar>Cerrar</button></div>`);
  },
  revisarNov: d => { const n = A.per.novedades.find(x => String(x.id) === String(d.id)); if (!n) return; formRespuesta(n); },
  editNov: d => { const n = A.per.novedades.find(x => String(x.id) === String(d.id)); if (!n) return; formModal('Editar novedad · ' + V(n.vehiculo_id).patente, [{ k: 'tipo', label: 'Qué pasó', type: 'select', full: 1, opts: NOV_TIPOS }, { k: 'emergencia', label: 'Fue una emergencia', type: 'check' }, { k: 'hora', label: 'Fecha y hora', type: 'datetime-local' }, { k: 'odometro', label: 'Km del tablero', type: 'number' }, { k: 'descripcion', label: 'Detalle', type: 'textarea', rows: 4 }, { k: 'nota_admin', label: 'Nota de administración', type: 'textarea' }], n, o => { if (!o.hora) throw new Error('Falta la fecha.'); return A.db.guardar('novedades', { id: n.id, ...o }); }, true); },
  copiarNov: () => copiar(['Fecha\tHora\tPatente\tChofer\tQué pasó\tEmergencia\tDetalle\tKm\tFotos\tUbicación\tRevisada\tNota de administración', ...A.per.novedades.map(n => [fFechaL(n.hora), fHora(n.hora), V(n.vehiculo_id).patente, CH(n), novTipo(n.tipo), n.emergencia ? 'Sí' : 'No', (n.descripcion || '').replace(/\s+/g, ' '), n.odometro ?? '', (n.fotos || []).length, n.lat ? n.lat + ', ' + n.lng : '', n.revisada ? fFechaL(n.revisada) : 'No', (n.nota_admin || '').replace(/\s+/g, ' ')].join('\t'))].join('\n')),
  revisar: async d => { if (String(d.k).startsWith('nov:')) return accPanel.revisarNov({ id: d.k.slice(4) }); try { await A.db.revisar(d.k); A.per.revisadas.push(d.k); renderPanel(); } catch (e) { toast(traducirError(e)); } },
  valesSinFoto: () => { A.tab = 'vales'; A.f = { q: 'sinfoto' }; A.lim = 60; renderPanel(); },
  verTurno: async d => {
    const t = A.per.turnos.find(x => x.id === d.id); if (!t) return; const v = V(t.vehiculo_id), x = difTurno(A.per, t), vs = A.per.vxt[t.id] || [];
    modal(`<h3>Turno del ${fFecha(t.inicio)} · ${esc(v.patente)}</h3><p>${esc(v.chofer_nombre)} · ${fHora(t.inicio)}–${t.fin ? fHora(t.fin) : 'abierto'}<br>Odómetro ${ODO(t.odo_ini)} → ${t.fin ? ODO(t.odo_fin) : '…'}</p>${t.gap > 0 ? `<p><span class="tag w">${t.gap} km fuera de turno antes de abrir</span></p>` : ''}<table><tbody>${vs.map(v => `<tr><td>${fHora(v.inicio)}</td><td>${esc(v.descripcion)}</td><td class="n">${nf(v.km)} km</td></tr>`).join('')}</tbody><tfoot><tr><td></td><td>Km en vales</td><td class="n">${nf(x.kv)}</td></tr>${x.ka ? `<tr><td></td><td>Km en viajes adicionales</td><td class="n">${nf(x.ka)}</td></tr>` : ''}${t.fin ? `<tr><td></td><td>Km reales</td><td class="n">${nf(x.kr)}</td></tr>` : ''}</tfoot></table>${(A.per.axt[t.id] || []).map(a => `<p class="small"><span class="tag ad">Viaje adicional N° ${a.numero}</span> ${fHora(a.inicio)} ${esc(a.cliente)}: ${esc(a.origen)} → ${esc(a.destino)} · ${a.fin ? nf(kmAd(a)) + ' km' : 'en curso'}</p>`).join('')}${(A.per.nxt[t.id] || []).map(n => `<p class="small"><span class="tag ${n.emergencia ? 'em' : 'a'}">${n.emergencia ? 'Emergencia' : 'Novedad'}</span> ${fHora(n.hora)} ${esc(novTipo(n.tipo))}: ${esc(n.descripcion)}</p>`).join('')}<button class="btn p" data-cerrar style="width:100%;margin-top:12px">Cerrar</button>`);
  },
  verCarga: d => { const c = A.per.cargas.find(x => x.id === d.id); if (c) verFoto(c.foto, `Ticket ${fFecha(c.hora)} ${fHora(c.hora)} · ${nf(c.litros, 1)} L`); },
  foto: d => verFoto(d.p, d.t),
  mas: () => { A.lim += 100; renderPanel(); },
  base: d => { A.base = d.b; localStorage.setItem('gtflota-base', d.b); renderPanel(); },
  abrirSitrack: () => abrirSitrack(),
  verEnMapa: d => { A.tab = 'mapa'; A.selVeh = d.id; try { localStorage.setItem('gtflota-tab', 'mapa'); } catch (e) { } renderPanel(); window.scrollTo(0, 0); setTimeout(() => accPanel.mapVeh(d), 500); },
  mapVeh: d => { A.selVeh = d.id; const u = A.ubic[d.id]; mapaLista(); if (u && A.map) { A.map.setView([u.lat, u.lng], 15); A.mk[d.id] && A.mk[d.id].openPopup(); } else toast('Este vehículo todavía no envió su ubicación.'); },
  recorridoHoy: d => recorridoHoy(d.id),
  aplicarPct: () => { const p = parseFloat(String($('#tpct').value).replace(',', '.')); if (!(p > -50 && p < 200 && p)) { toast('Ingresá un porcentaje válido.'); return; } guardarTarCampos(); const L = A.cat.tarifas.slice().sort((a, b) => b.desde.localeCompare(a.desde)), c = L[0], f = 1 + p / 100, r2 = x => Math.round(x * f * 100) / 100; A.tarEdit = { ...c, km: c.km.map(r2), hn: r2(c.hn), h50: r2(c.h50), h100: r2(c.h100), celulosa: r2(c.celulosa), piray: r2(c.piray), gestion: r2(c.gestion) }; renderPanel(); toast('Revisá los valores y guardá la nueva versión.'); },
  guardarTar: () => ocupado(async () => {
    guardarTarCampos(); const L = A.cat.tarifas.slice().sort((a, b) => b.desde.localeCompare(a.desde)), t = A.tarEdit || L[0], desde = A.tarDesde;
    if (!desde) throw new Error('Elegí la fecha de vigencia.'); if (desde <= L[0].desde) throw new Error('La fecha tiene que ser posterior a la versión actual (' + fFechaL(L[0].desde + 'T12:00') + ').');
    await A.db.guardarTarifa({ desde, nombre: A.tarNom || 'Tarifa', oc: A.tarOc ?? L[0].oc, km: t.km.map(Number), hn: +t.hn, h50: +t.h50, h100: +t.h100, celulosa: +t.celulosa, piray: +t.piray, gestion: +t.gestion });
    A.tarEdit = null; A.tarNom = null; A.tarOc = null; A.tarDesde = null; A.cat = await A.db.catalogos('admin'); renderPanel(); toast('Nueva tarifa guardada, vigente desde ' + fFechaL(desde + 'T12:00') + '.');
  }),
  descartarTar: () => { A.tarEdit = null; renderPanel(); },
  copiarLiq: () => copiar(tsvLiq(A.per, A.hasta)),
  copiarKm: () => copiar(tsvKm(A.per)),
  copiarVales: () => copiar(['N°\tFecha\tInicio\tFin\tPatente\tChofer\tRecorrido\tTipo\tKm\tPasajeros\tFoto', ...A.per.vales.map(x => [x.id, fFechaL(x.inicio), fHora(x.inicio), fHora(x.fin), V(x.vehiculo_id).patente, V(x.vehiculo_id).chofer_nombre, x.descripcion, x.tipo, x.km, (x.pasajeros || []).join(', '), x.foto ? 'Sí' : 'No'].join('\t'))].join('\n')),
  pdfVale: d => { const v = A.per.vales.find(x => String(x.id) === String(d.id)); if (v) pdfVale(v); },
  pdfValeN: async () => { const n = ($('#ivale').value || '').trim(); const v = A.per.vales.find(x => String(x.id) === n); if (v) return pdfVale(v); toast('No encontré ese vale en el período elegido. Cambiá el mes arriba y volvé a intentar.'); },
  pdfGeneral: () => { const sec = {}; document.querySelectorAll('[data-sec]').forEach(c => sec[c.dataset.sec] = c.checked); pdfGeneral({ desde: $('#idesde').value, hasta: $('#ihasta').value, veh: $('#iveh').value, sec }); },
  pdfGeneralRapido: () => pdfGeneral({ desde: diaKey(A.desde), hasta: diaKey(new Date(A.hasta - 864e5)), veh: '', sec: { res: 1, nov: 1, fuera: 1, adic: 1, cha: 1, km: 1, vch: 1, comb: 1, liq: 1, serv: 1 } }),
  editVeh: d => { const v = d.id ? A.cat.vehiculos.find(x => x.id === d.id) : {}; formModal(d.id ? 'Editar vehículo' : 'Agregar vehículo', [{ k: 'patente', label: 'Patente', req: 1 }, { k: 'modelo', label: 'Modelo' }, { k: 'tipo', label: 'Tipo', type: 'select', opts: [['auto', 'Auto'], ['combi', 'Combi'], ['colectivo', 'Colectivo']], def: 'auto' }, { k: 'combustible', label: 'Combustible', type: 'select', opts: [['nafta', 'Nafta'], ['gasoil', 'Gasoil']], def: 'nafta' }, { k: 'consumo_ref', label: 'Consumo de referencia (km por litro)', type: 'number', step: '0.1', def: 13, req: 1 }, { k: 'chofer_nombre', label: 'Chofer' }, { k: 'activo', label: 'Activo', type: 'check', def: true }], v, o => A.db.guardar('vehiculos', { ...(d.id ? { id: d.id } : {}), ...o, patente: o.patente.toUpperCase().trim() })); },
  pin: d => {
    const v = A.cat.vehiculos.find(x => x.id === d.id), tiene = A.accesos && A.accesos.has(d.id);
    modal(`<h3>${tiene ? 'Cambiar PIN' : 'Crear acceso'} · ${esc(v.patente)}</h3><p class="small muted">El chofer entra con la patente <strong>${esc(v.patente)}</strong> y este PIN.</p><label class="field"><span>PIN (4 a 8 números)</span><input id="npin" inputmode="numeric" maxlength="8"></label><p class="err" id="perr"></p><div class="rowacts"><button class="btn" data-cerrar>Cancelar</button><button class="btn p" id="okPin">${tiene ? 'Cambiar PIN' : 'Crear acceso'}</button></div>`);
    $('#okPin').onclick = async () => { const p = $('#npin').value.trim(); if (!/^\d{4,8}$/.test(p)) { $('#perr').textContent = 'El PIN debe tener entre 4 y 8 números.'; return; } try { cargando(true, 'Guardando…'); if (tiene) await A.db.cambiarPin(v.id, p); else await A.db.crearAccesoChofer(v, p); cerrarModal(); toast(tiene ? 'PIN actualizado.' : 'Acceso creado. El chofer ya puede entrar.'); cargarAccesos(); } catch (e) { $('#perr').textContent = traducirError(e); } finally { cargando(false); } };
  },
  verCheck: d => {
    const c = A.per.checks.find(x => String(x.id) === String(d.id)); if (!c) return; const v = V(c.vehiculo_id);
    modal(`<h3>Check pre-uso · ${esc(v.patente)}</h3><p>${fFechaL(c.hora)} ${fHora(c.hora)} · ${esc(CH(c))} · ${esc(c.turno_laboral)}<br>Km ${c.km != null ? nf(c.km) : '—'} · último service ${c.km_service ? nf(c.km_service) : '—'} · próximo ${c.km_proximo_service ? nf(c.km_proximo_service) : '—'}</p>
    <table><tbody>${CHECK_ITEMS.map(([k, l]) => { const r = (c.items || {})[k]; return `<tr><td>${esc(l)}</td><td class="n">${r === true ? '<span class="tag ok">Cumple</span>' : r === false ? '<span class="tag w">No cumple</span>' : '<span class="tag g">Sin dato</span>'}</td></tr>`; }).join('')}</tbody></table>
    ${c.observaciones ? `<p><strong>Observaciones:</strong> ${esc(c.observaciones)}</p>` : ''}<div class="rowacts" style="margin-top:12px">${c.foto ? `<button class="btn" data-a="foto" data-p="${esc(c.foto)}" data-t="Check ${fFecha(c.hora)}">Ver foto</button>` : ''}<button class="btn p" data-cerrar>Cerrar</button></div>`);
  },
  editTurno: d => { const t = A.per.turnos.find(x => x.id === d.id); formModal('Editar turno · ' + V(t.vehiculo_id).patente, [{ k: 'inicio', label: 'Inicio', type: 'datetime-local' }, { k: 'fin', label: 'Cierre (vacío = abierto)', type: 'datetime-local' }, { k: 'odo_ini', label: 'Odómetro al iniciar', type: 'number', req: 1 }, { k: 'odo_fin', label: 'Odómetro al cerrar', type: 'number' }], t, o => { if (o.fin && o.odo_fin == null) throw new Error('Para cerrar el turno cargá el odómetro de cierre.'); if (o.odo_fin != null && o.odo_fin < o.odo_ini) throw new Error('El odómetro de cierre no puede ser menor al de inicio.'); if (!o.inicio) throw new Error('Falta la fecha de inicio.'); return A.db.guardar('turnos', { id: t.id, ...o }); }, true); },
  editEmp: d => { const e = d.id ? EMPS().find(x => x.id === d.id) : {}; formModal(d.id ? 'Editar empresa' : 'Agregar empresa', [{ k: 'nombre', label: 'Nombre', req: 1, full: 1 }, { k: 'orden', label: 'Orden en la lista', type: 'number', def: (EMPS().length || 0) + 1 }, { k: 'activo', label: 'Activa (los choferes la pueden elegir)', type: 'check', def: true }], e, async o => {
    const nombre = o.nombre.replace(/\s+/g, ' ').trim().toUpperCase().slice(0, 80); if (EMPS().some(x => x.id !== d.id && x.nombre.toUpperCase() === nombre)) throw new Error('Ya existe una empresa con ese nombre.');
    await A.db.guardar('empresas', { ...(d.id ? { id: d.id } : {}), nombre, orden: o.orden || 0, activo: o.activo });
    if (d.id && e.nombre !== nombre) for (const r of A.cat.recorridos.filter(r => r.empresa === e.nombre)) await A.db.guardar('recorridos', { id: r.id, empresa: nombre });
  }); },
  editVale: d => { const x = A.per.vales.find(v => String(v.id) === String(d.id)); formModal('Editar vale N° ' + x.id, [{ k: 'recorrido_id', label: 'Recorrido', type: 'select', full: 1, opts: [['', '(sin cambiar: ' + x.descripcion + ')'], ...A.cat.recorridos.map(r => [r.id, recNombre(r) + ' · ' + nf(r.km) + ' km'])] }, { k: 'km', label: 'Km', type: 'number', req: 1 }, { k: 'empresa', label: 'Empresa', type: 'select', opts: optsEmp(x.empresa) }, { k: 'inicio', label: 'Inicio', type: 'datetime-local' }, { k: 'fin', label: 'Fin', type: 'datetime-local' }, { k: 'pasajeros', label: 'Pasajeros (uno por línea)', type: 'textarea' }], { ...x, recorrido_id: '', pasajeros: (x.pasajeros || []).join('\n') }, o => { const r = o.recorrido_id ? A.cat.recorridos.find(z => z.id === o.recorrido_id) : null; const upd = { id: x.id, km: o.km, empresa: o.empresa || '', inicio: o.inicio, fin: o.fin, pasajeros: o.pasajeros.split('\n').map(z => z.trim()).filter(Boolean) }; if (r) Object.assign(upd, { recorrido_id: r.id, descripcion: recNombre(r), tipo: r.tipo }, r.empresa ? { empresa: r.empresa } : {}); return A.db.guardar('vales', upd); }, true); },
  editCarga: d => { const c = A.per.cargas.find(x => x.id === d.id); formModal('Editar carga de combustible', [{ k: 'hora', label: 'Fecha y hora', type: 'datetime-local' }, { k: 'estacion', label: 'Estación' }, { k: 'litros', label: 'Litros', type: 'number', step: '0.01', req: 1 }, { k: 'precio_litro', label: 'Precio por litro ($)', type: 'number', step: '0.01', req: 1 }, { k: 'odometro', label: 'Km del tablero', type: 'number' }], { ...c, precio_litro: c.precio_litro ?? (c.litros ? Math.round(c.importe / c.litros * 100) / 100 : null) }, o => { if (!(o.litros > 0)) throw new Error('Los litros tienen que ser mayores a cero.'); if (!(o.precio_litro >= 100 && o.precio_litro < 10000)) throw new Error('Revisá el precio por litro (por ejemplo 2695, sin puntos).'); return A.db.guardar('cargas', { id: c.id, ...o, importe: Math.round(o.litros * o.precio_litro * 100) / 100 }); }, true); },
  editCheck: d => { const c = A.per.checks.find(x => x.id === d.id); formModal('Editar check pre-uso', [{ k: 'turno_laboral', label: 'Turno laboral' }, { k: 'km', label: 'Km', type: 'number' }, { k: 'km_service', label: 'Km del último service', type: 'number' }, { k: 'km_proximo_service', label: 'Próximo service (km)', type: 'number' }, { k: 'observaciones', label: 'Observaciones', type: 'textarea' }], c, o => A.db.guardar('checks', { id: c.id, ...o }), true); },
  borrarReg: d => {
    const N = { turnos: 'el turno (y su check pre-uso)', vales: 'el vale N° ' + d.id, cargas: 'la carga de combustible', checks: 'el check pre-uso', novedades: 'la novedad', usos: 'el uso fuera de turno', adicionales: 'el viaje adicional', relevos: 'el relevo', cambios_vehiculo: 'el cambio de vehículo', charlas: 'la charla y toda su asistencia' }[d.tabla];
    modal(`<h3>¿Eliminar ${N}?</h3><p>Se borra definitivamente del sistema y no se puede deshacer.</p><div class="rowacts"><button class="btn" data-cerrar>Cancelar</button><button class="btn p" id="okBorrar" style="background:#d9480f;border-color:#d9480f">Eliminar</button></div>`);
    $('#okBorrar').onclick = async () => { try { cargando(true, 'Eliminando…'); await A.db.borrar(d.tabla, d.tabla === 'vales' ? Number(d.id) : d.id); if (d.tabla === 'relevos') A.relSem = null; cerrarModal(); await cargarPeriodo(true); toast('Eliminado.'); } catch (e) { toast(traducirError(e), 6000); } finally { cargando(false); } };
  },
  borrarChofer: d => {
    const v = A.cat.vehiculos.find(x => x.id === d.id);
    modal(`<h3>¿Borrar el chofer de ${esc(v.patente)}?</h3><p>${esc(v.chofer_nombre || 'El chofer')} ya no va a poder entrar a la app y se deja de recibir su ubicación. Sus turnos, vales y cargas quedan en el historial con su nombre.</p><p class="small muted">Después podés cargar el nombre del nuevo chofer en "Editar" y crearle un PIN.</p><div class="rowacts"><button class="btn" data-cerrar>Cancelar</button><button class="btn p" id="okBorrarCh" style="background:#d9480f;border-color:#d9480f">Borrar chofer</button></div>`);
    $('#okBorrarCh').onclick = async () => { try { cargando(true, 'Borrando…'); await A.db.borrarChofer(v.id); cerrarModal(); A.cat = await A.db.catalogos('admin'); renderPanel(); toast('Chofer borrado.'); } catch (e) { toast(traducirError(e), 6000); } finally { cargando(false); } };
  },
  borrarVeh: d => {
    const v = A.cat.vehiculos.find(x => x.id === d.id);
    modal(`<h3>¿Eliminar el vehículo ${esc(v.patente)}?</h3><p>Solo se puede eliminar si no tiene turnos, vales ni cargas; si tiene chofer, también se borra su acceso. Si ya tiene historial, desactivalo desde "Editar".</p><div class="rowacts"><button class="btn" data-cerrar>Cancelar</button><button class="btn p" id="okBorrarV" style="background:#d9480f;border-color:#d9480f">Eliminar</button></div>`);
    $('#okBorrarV').onclick = async () => { try { cargando(true, 'Eliminando…'); await A.db.borrar('vehiculos', v.id); cerrarModal(); A.cat = await A.db.catalogos('admin'); renderPanel(); toast('Vehículo eliminado.'); } catch (e) { cerrarModal(); toast(traducirError(e), 7000); } finally { cargando(false); } };
  },
  copiarChecks: () => copiar(['Fecha\tHora\tVehículo\tChofer\tTurno laboral\tKm\tKm último service\tPróximo service\t' + CHECK_ITEMS.map(i => i[1]).join('\t') + '\tObservaciones', ...A.per.checks.map(c => [fFechaL(c.hora), fHora(c.hora), V(c.vehiculo_id).patente, CH(c), c.turno_laboral, c.km ?? '', c.km_service ?? '', c.km_proximo_service ?? '', ...CHECK_ITEMS.map(([k]) => (c.items || {})[k] === true ? 'Cumple' : (c.items || {})[k] === false ? 'No cumple' : ''), (c.observaciones || '').replace(/\s+/g, ' ')].join('\t'))].join('\n')),
  editRec: d => { const r = d.id ? A.cat.recorridos.find(x => x.id === d.id) : {}; formModal(d.id ? 'Editar recorrido' : 'Agregar recorrido', [{ k: 'origen', label: 'Origen', req: 1 }, { k: 'destino', label: 'Destino' }, { k: 'empresa', label: 'Empresa (para quién se hace)', type: 'select', full: 1, opts: optsEmp(r.empresa, '— Elegí la empresa —') }, { k: 'km', label: 'Km', type: 'number', step: '0.1', req: 1, def: 0 }, { k: 'tipo', label: 'Tipo', type: 'select', opts: [['km', 'Recorrido (por km)'], ['celulosa', 'Viaje corto celulosa'], ['piray', 'Viaje corto Piray'], ['gestion', 'Gestión planta celulosa']], def: 'km' }, { k: 'orden', label: 'Orden en la lista', type: 'number', def: 0 }, { k: 'activo', label: 'Activo', type: 'check', def: true }], r, o => A.db.guardar('recorridos', { ...(d.id ? { id: d.id } : {}), ...o, orden: o.orden || 0 })); },
  editSrv: d => { const s = d.id ? A.cat.servicios.find(x => x.id === d.id) : {}; formModal(d.id ? 'Editar servicio' : 'Agregar servicio', [{ k: 'empresa', label: 'Empresa', req: 1 }, { k: 'vehiculo_id', label: 'Vehículo', type: 'select', opts: [['', 'Sin asignar'], ...A.cat.vehiculos.filter(v => v.tipo !== 'auto').map(v => [v.id, v.patente + ' · ' + v.modelo])] }, { k: 'km_por_servicio', label: 'Km por servicio', type: 'number', step: '0.1', def: 0 }, { k: 'valor_mensual', label: 'Valor mensual ($)', type: 'number', step: '0.01', def: 0 }, { k: 'valor_extra', label: 'Valor por salida extra ($)', type: 'number', step: '0.01', def: 0 }, { k: 'activo', label: 'Activo', type: 'check', def: true }], s, o => A.db.guardar('servicios', { ...(d.id ? { id: d.id } : {}), ...o, vehiculo_id: o.vehiculo_id || null })); },
};
document.addEventListener('click', e => {
  if (!A.perfil || A.perfil.rol !== 'admin') return;
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); document.querySelectorAll('.dd[open]').forEach(x => x.open = false); A.tab = g.dataset.go; localStorage.setItem('gtflota-tab', A.tab); A.lim = 60; A.f = {}; renderPanel(); window.scrollTo(0, 0); return; }
  const m = e.target.closest('[data-mes]');
  if (m) { const [y, mm] = A.mes.split('-').map(Number), d = new Date(y, mm - 1 + Number(m.dataset.mes), 1); A.mes = d.getFullYear() + '-' + pad(d.getMonth() + 1); cargarPeriodo(); return; }
  const b = e.target.closest('[data-a]');
  if (b && accPanel[b.dataset.a]) { e.preventDefault(); accPanel[b.dataset.a]({ ...b.dataset }); return; }
  document.querySelectorAll('.dd[open]').forEach(x => { if (!x.contains(e.target)) x.open = false; });
});
document.addEventListener('change', async e => {
  if (!A.perfil || A.perfil.rol !== 'admin') return;
  const t = e.target;
  if (t.id === 'fveh') { A.f.veh = t.value; A.lim = 60; renderPanel(); }
  else if (t.id === 'fq') { A.f.q = t.value; A.lim = 60; renderPanel(); }
  else if (t.id === 'femp') { A.f.emp = t.value; A.lim = 60; renderPanel(); }
  else if (t.id === 'chFoto' && t.files && t.files[0]) {
    const c = A.per.charlas.find(x => x.id === t.dataset.c); if (!c) return;
    try { cargando(true, 'Subiendo foto…'); const { blob } = await leerFoto(t.files[0]); const path = await A.db.subirFoto('charlas', blob, 'charla'); await A.db.guardar('charlas', { id: c.id, fotos: [...(c.fotos || []), path] }); await cargarPeriodo(true); accPanel.verCharla({ id: c.id }); toast('Foto agregada.'); }
    catch (err) { toast(traducirError(err)); } finally { cargando(false); }
  }
  else if (t.id === 'fralc') { A.f.ralc = t.value; A.lim = 60; renderPanel(); }
  else if (t.id === 'fcli') { A.f.cli = t.value; A.lim = 60; renderPanel(); }
  else if (t.id === 'fn') { A.f.n = t.value.trim(); renderPanel(); }
  else if (t.id === 'telem') { const v = t.value.trim(); if (v && !/^[\d\s+()-]{6,20}$/.test(v)) { toast('Revisá el teléfono: solo números, espacios y +.'); return; } try { await A.db.guardarConfig('telefono_emergencia', v); A.cat.config.telefono_emergencia = v; toast(v ? 'Teléfono guardado. Los choferes lo ven al marcar una emergencia.' : 'Teléfono borrado.'); } catch (err) { toast(traducirError(err)); } }
  else if (t.id === 'umbral') { const v = parseInt(t.value, 10); if (v >= 5 && v <= 100) { try { await A.db.guardarConfig('umbral_diferencia', v); A.cat.config.umbral_diferencia = v; renderPanel(); } catch (err) { toast(traducirError(err)); } } }
  else if (t.dataset.tk != null || ['tnom', 'toc', 'tdesde'].includes(t.id)) { guardarTarCampos(); if (t.dataset.tk != null) renderPanel(); }
});
