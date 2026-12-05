// GT Flota · Estrellas del mes: reconocimiento a los choferes que cargan todo bien
// Los datos de cada chofer salen de estrellas_datos() (servidor) o del modo demo; las reglas están acá, una sola vez.

const ESTR = {
  pct: (a, b) => b ? a / b : 0,
  plural: (n, s, p) => n === 1 ? s : (p || s + 's'),
  mesTxt: d => new Date(d || Date.now()).toLocaleDateString('es-AR', { month: 'long' }),
  rango: d => { const x = new Date(d || Date.now()); return [new Date(x.getFullYear(), x.getMonth(), 1), new Date(x.getFullYear(), x.getMonth() + 1, 1)]; }
};

// Las 5 estrellas: cada una dice si se ganó, qué se contó y qué falta
function estrellasDe(c) {
  const hoy = diaKey(new Date()), vig = d => !!d && String(d).slice(0, 10) >= hoy, combi = c.tipo && c.tipo !== 'auto', P = ESTR.plural;
  const fp = [];
  if (!c.perfil_foto) fp.push('tu foto');
  [['carnet', 'carnet_vence', 'el carnet (frente y dorso)', 'el carnet'], ['vtv', 'vtv_vence', 'la VTV', 'la VTV'], ['seguro', 'seguro_vence', 'el seguro', 'el seguro']].forEach(([k, v, falta, nom]) => {
    if (!c[k]) fp.push(falta); else if (!c[v]) fp.push('la fecha de vencimiento de ' + nom); else if (!vig(c[v])) fp.push(nom + ' vigente (está vencido)');
  });
  const prob = [];
  if (c.turnos_largos) prob.push(`${c.turnos_largos} ${P(c.turnos_largos, 'turno')} que ${c.turnos_largos === 1 ? 'quedó' : 'quedaron'} abierto${c.turnos_largos === 1 ? '' : 's'} más de 16 horas`);
  if (c.avisos_sin_leer) prob.push(`${c.avisos_sin_leer} ${P(c.avisos_sin_leer, 'aviso')} de administración sin leer`);
  if (c.tramos_sin_km) prob.push(`${c.tramos_sin_km} ${P(c.tramos_sin_km, 'tramo')} escrito${c.tramos_sin_km === 1 ? '' : 's'} a mano sin km`);
  const items = [
    { k: 'perfil', ico: '🪪', tit: 'Perfil completo', ok: !fp.length, det: fp.length ? 'Te falta: ' + fp.join(', ') + '.' : 'Foto, carnet, VTV y seguro cargados y al día.', ir: 'perfil' },
    { k: 'turnos', ico: '📸', tit: 'Turnos prolijos', ok: c.turnos > 0 && ESTR.pct(c.turnos_fotos, c.turnos) >= .9 && ESTR.pct(c.turnos_check, c.turnos) >= .9,
      det: c.turnos ? `${c.turnos_fotos} de ${c.turnos} turnos con foto del odómetro al abrir y al cerrar · ${c.turnos_check} de ${c.turnos} con check pre-uso.` : 'Todavía no cerraste turnos este mes.', meta: 'Hace falta 9 de cada 10.' },
    combi
      ? { k: 'viajes', ico: '🚐', tit: 'Servicios marcados', ok: c.turnos > 0 && ESTR.pct(c.turnos_con_marca, c.turnos) >= .8, det: c.turnos ? `${c.turnos_con_marca} de ${c.turnos} turnos con ingresos y salidas marcados.` : 'Todavía no cerraste turnos este mes.', meta: 'Hace falta 8 de cada 10.' }
      : { k: 'viajes', ico: '🧾', tit: 'Viajes completos', ok: c.vales > 0 && ESTR.pct(c.vales_foto, c.vales) >= .9, det: c.vales ? `${c.vales_foto} de ${c.vales} viajes con la foto del vale.` : 'Todavía no terminaste viajes este mes.', meta: 'Hace falta 9 de cada 10.' },
    { k: 'comb', ico: '⛽', tit: 'Combustible con ticket', ok: c.turnos > 0 && c.cargas_ok >= c.cargas, det: c.cargas ? `${c.cargas_ok} de ${c.cargas} ${P(c.cargas, 'carga')} con foto del ticket y kilometraje.` : c.turnos ? 'Sin cargas este mes. Cuando cargues, sacale foto al ticket.' : 'Se gana trabajando: cerrá tu primer turno del mes.' },
    { k: 'aldia', ico: '✅', tit: 'Al día', ok: c.turnos > 0 && !prob.length, det: prob.length ? 'Hay ' + prob.join(', ') + '.' : c.turnos ? 'Turnos cerrados a tiempo, avisos leídos y tramos con km.' : 'Se gana trabajando: cerrá tu primer turno del mes.' }
  ];
  const extras = [];
  if (c.novedades) extras.push(`📣 ${c.novedades} ${P(c.novedades, 'novedad', 'novedades')} ${c.novedades === 1 ? 'reportada' : 'reportadas'}${c.emergencias ? ` (${c.emergencias} ${P(c.emergencias, 'emergencia')})` : ''}: ¡gracias por avisar!`);
  return { n: items.filter(i => i.ok).length, items, extras, c };
}
// Lo que le falta a un chofer, contado para administración
const estrFalta = x => { const p = x.items[0]; if (!x.c.turnos) return 'Sin turnos cerrados en el mes' + (p.ok ? '.' : ' · ' + p.det.replace('Te falta: ', 'Falta: ')); return x.items.filter(it => !it.ok).map(it => it.tit + ': ' + it.det.replace('Te falta: ', 'falta ')).join(' · ') || '¡Nada! Todo completo.'; };
const estrellasTxt = n => '★'.repeat(n) + '☆'.repeat(5 - n);
const estrellasHTML = (n, cls) => `<span class="estrellas${cls ? ' ' + cls : ''}" aria-label="${n} de 5 estrellas">${[0, 1, 2, 3, 4].map(i => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</span>`;
const estrellasTitulo = n => n === 5 ? '¡5 estrellas! Sos ejemplo de la flota' : n === 4 ? '¡Muy bien! Te falta una' : n >= 2 ? 'Vas bien, seguí sumando' : 'Sumá estrellas cargando todo bien';

/* ---------- app del chofer ---------- */
async function cargarEstrellas(forzar) {
  if (!A.perfil || A.perfil.rol !== 'chofer' || !A.db.estrellasDatos) return;
  if (!forzar && A.estrT && Date.now() - A.estrT < 120e3) return;
  A.estrT = Date.now();
  try {
    const [d, h] = ESTR.rango(), l = await A.db.estrellasDatos(d.toISOString(), h.toISOString()), c = l && l[0]; if (!c) return;
    A.estr = estrellasDe(c);
    const k = 'gtflota-estrellas-' + diaKey(d).slice(0, 7), antes = Number(localStorage.getItem(k) || -1);
    localStorage.setItem(k, String(A.estr.n));
    if (antes >= 0 && A.estr.n > antes) {
      toast(A.estr.n === 5 ? '⭐ ¡Llegaste a las 5 estrellas del mes! Gracias por cargar todo bien.' : `⭐ ¡Ganaste una estrella! Ya tenés ${A.estr.n} de 5.`, 6000);
      try { navigator.vibrate && navigator.vibrate([60, 40, 60, 40, 120]); } catch (e) { }
    }
    if (['home', 'estr'].includes(A.pant)) renderChofer();
  } catch (e) { console.warn('estrellas', e); }
}
function estrellasCard() {
  const E = A.estr; if (!E) return '';
  const falta = E.items.find(i => !i.ok);
  return `<button class="vcard estr-card${E.n === 5 ? ' top' : ''}" data-ch="estr"><span class="estr-mes">Tus estrellas de ${ESTR.mesTxt()}</span>${estrellasHTML(E.n)}<span class="small">${E.n === 5 ? '¡Completaste las 5! 🎉' : falta ? 'Próxima: ' + falta.tit.toLowerCase() + ' ›' : ''}</span></button>`;
}
function estrellasPantalla(back) {
  const E = A.estr;
  if (!E) { cargarEstrellas(true); return `${back}<h3>Tus estrellas</h3><p class="muted">Cargando…</p>`; }
  return `${back}<div class="estr-hero${E.n === 5 ? ' top' : ''}"><div class="small">Estrellas de ${ESTR.mesTxt()}</div>${estrellasHTML(E.n, 'xl')}<strong>${estrellasTitulo(E.n)}</strong></div>
  ${E.items.map(i => `<div class="vcard estr-item ${i.ok ? 'ok' : ''}"><span class="estr-ico">${i.ok ? '⭐' : i.ico}</span><div><strong>${esc(i.tit)}</strong>${i.ok ? ' <span class="tag ok">Ganada</span>' : ''}<div class="small">${esc(i.det)}</div>${!i.ok && i.meta ? `<div class="small muted">${esc(i.meta)}</div>` : ''}${!i.ok && i.ir ? `<button class="btn sm" data-ch="${i.ir}" style="margin-top:6px">Completar ahora</button>` : ''}</div></div>`).join('')}
  ${E.extras.map(x => `<p class="small estr-extra">${esc(x)}</p>`).join('')}
  <p class="small muted">Las estrellas se cuentan por mes: el 1° arrancás de cero. Administración ve las de todos los choferes.</p>`;
}

/* ---------- panel: pestaña Reconocimientos ---------- */
async function cargarEstrellasPanel() {
  const k = A.mes; if (A.estrP && A.estrP.mes === k && Date.now() - A.estrP.t < 60e3) return;
  try {
    const l = await A.db.estrellasDatos(A.desde.toISOString(), A.hasta.toISOString());
    A.estrP = { mes: k, t: Date.now(), l: (l || []).map(estrellasDe) };
  } catch (e) { A.estrP = { mes: k, t: Date.now(), l: [], err: traducirError(e) }; }
  if (A.tab === 'estr') renderPanel();
}
function pEstr() {
  const P = A.estrP;
  if (!P || P.mes !== A.mes) { cargarEstrellasPanel(); return '<h2>⭐ Reconocimientos</h2><p class="muted">Calculando las estrellas…</p>'; }
  if (P.err) return `<h2>⭐ Reconocimientos</h2><p class="err">${esc(P.err)}</p>`;
  const l = P.l.slice().sort((a, b) => b.n - a.n || b.c.turnos - a.c.turnos || String(a.c.nombre).localeCompare(b.c.nombre)), top = l.filter(x => x.n === 5), cinco = top.length;
  const podio = l.filter(x => x.c.turnos > 0).slice(0, 3);
  return `<div class="hdr"><h2>⭐ Reconocimientos · ${esc(nombreMes(A.mes))}</h2><button class="btn" data-a="copiarEstr">Copiar para Excel</button></div>
  <p class="small muted">Cada chofer ve sus estrellas en la app. Se ganan por: <strong>perfil completo</strong> (foto, carnet, VTV y seguro al día), <strong>turnos prolijos</strong> (foto del odómetro al abrir y cerrar y check pre-uso en 9 de cada 10), <strong>viajes completos</strong> (foto del vale en 9 de cada 10; en combis, servicios marcados en 8 de cada 10 turnos), <strong>combustible con ticket</strong> (todas las cargas con foto y km) y <strong>al día</strong> (sin turnos abiertos más de 16 h, avisos leídos y tramos con km).</p>
  ${podio.length ? `<div class="estr-podio">${podio.map((x, i) => `<div class="kpi estr-p${i}"><span class="small muted">${['🥇', '🥈', '🥉'][i]} ${i === 0 ? 'Chofer del mes' : i + 1 + '° lugar'}</span><b style="font-size:20px;white-space:normal">${esc(x.c.nombre)}</b>${estrellasHTML(x.n)}<span class="small muted">${x.c.patente ? esc(x.c.patente) + ' · ' : ''}${x.c.turnos} turnos</span></div>`).join('')}</div>` : ''}
  <p class="small">${cinco ? `<strong>${cinco} ${ESTR.plural(cinco, 'chofer', 'choferes')} con 5 estrellas.</strong> ` : ''}Desempate: más turnos en el mes.</p>
  <div class="scroll"><table><thead><tr><th>#</th><th>Chofer</th><th>Estrellas</th>${['🪪 Perfil', '📸 Turnos', '🧾 Viajes', '⛽ Combustible', '✅ Al día'].map(t => `<th class="c">${t}</th>`).join('')}<th>Lo que falta</th><th class="n">Turnos</th><th class="n">Novedades</th></tr></thead><tbody>
  ${l.map((x, i) => `<tr><td class="n">${i + 1}</td><td class="nw"><strong>${esc(x.c.nombre)}</strong><div class="small muted">${x.c.patente ? esc(x.c.patente) : 'sin vehículo'}${x.c.tipo && x.c.tipo !== 'auto' ? ' · combi' : ''}</div></td><td class="nw">${estrellasHTML(x.n)}</td>${x.items.map(it => `<td class="c" title="${esc(it.det)}">${it.ok ? '<span class="estr-si">✔</span>' : '<span class="estr-no">✘</span>'}</td>`).join('')}<td class="small">${esc(estrFalta(x))}</td><td class="n">${x.c.turnos}</td><td class="n">${x.c.novedades || ''}</td></tr>`).join('') || '<tr><td class="empty" colspan="12">No hay choferes.</td></tr>'}
  </tbody></table></div>`;
}
Object.assign(accPanel, {
  copiarEstr: () => { const l = ((A.estrP && A.estrP.l) || []).slice().sort((a, b) => b.n - a.n); copiar(['Chofer\tPatente\tEstrellas\tPerfil\tTurnos\tViajes\tCombustible\tAl día\tTurnos del mes\tNovedades\tLo que falta', ...l.map(x => [x.c.nombre, x.c.patente || '', x.n, ...x.items.map(i => i.ok ? 'Sí' : 'No'), x.c.turnos, x.c.novedades, estrFalta(x)].join('\t'))].join('\n')); }
});
