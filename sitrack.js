// GT Flota · Comparación con Sitrack (solo administración)
// Se pega o se sube el reporte "Odómetro" de Sitrack. Entre dos lecturas de la misma patente se comparan los km del GPS
// con los km que dicen los odómetros cargados en GT.

const SIT = {
  tol: 0.03,                              // diferencia aceptable entre GPS y GT (3 %)
  pat: s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''),
  num: s => { s = String(s || '').trim().replace(/\s/g, ''); if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); return Number(s); },
  // "2026-12-10 14:29:22" o "10/12/2026 14:29:22" → fecha de Argentina (UTC-3)
  fecha: s => { s = String(s || '').trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/); if (!m) { const k = s.match(/^(\d{2})\/(\d{2})\/(\d{4})[ T](\d{2}):(\d{2})(?::(\d{2}))?/); if (k) m = [0, k[3], k[2], k[1], k[4], k[5], k[6]]; } if (!m) return null; const d = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}-03:00`); return isNaN(d) ? null : d.toISOString(); }
};

// Lee el reporte: texto copiado de "Ver en tabla", o un archivo CSV / TXT / XLS (tabla HTML)
function sitrackLeer(txt) {
  txt = String(txt || '');
  let filas;
  if (/<table/i.test(txt)) { const d = new DOMParser().parseFromString(txt, 'text/html'); filas = [...d.querySelectorAll('tr')].map(tr => [...tr.cells].map(c => c.textContent.trim())); }
  else filas = txt.split(/\r?\n/).map(l => l.split(l.includes('\t') ? '\t' : l.includes(';') ? ';' : ',').map(c => c.trim().replace(/^"|"$/g, '')));
  // Texto pegado sin tabulaciones (una celda por línea): se reagrupa buscando la fecha
  if (filas.every(f => f.length < 3)) {
    const c = txt.split(/\r?\n/).map(x => x.trim()).filter(Boolean), out = [];
    c.forEach((x, i) => { if (SIT.fecha(x) && i >= 2 && i + 1 < c.length) out.push([c[i - 3] || '', c[i - 2], c[i - 1], x, c[i + 1]]); });
    filas = out;
  }
  const res = [], vistos = new Set();
  filas.forEach(f => {
    const iF = f.findIndex(c => SIT.fecha(c)); if (iF < 1) return;
    const odo = SIT.num(f[iF + 1]); if (!(odo >= 0 && odo < 1e7)) return;
    const holder = f[iF - 2] || '', m = String(holder).match(/([A-Za-z]{2,3}\s?\d{3}\s?[A-Za-z]{0,3})\s*$/), patente = SIT.pat(m ? m[1] : holder);
    if (patente.length < 5 || patente.length > 12) return;
    const fecha = SIT.fecha(f[iF]), k = patente + fecha; if (vistos.has(k)) return; vistos.add(k);
    res.push({ patente, holder: String(holder).slice(0, 120), equipo: String(f[iF - 1] || '').slice(0, 30), fecha, odometro: odo });
  });
  return res;
}

/* ---------- datos ---------- */
async function cargarSitrack(forzar) {
  if (!forzar && A.sit && Date.now() - A.sit.t < 60e3) return;
  try { A.sit = { t: Date.now(), l: await A.db.sitrackResumen() }; } catch (e) { A.sit = { t: Date.now(), l: [], err: traducirError(e) }; }
  if (A.tab === 'sitrack') renderPanel();
}
// Por patente: lecturas ordenadas y, entre cada par, km del GPS contra km de GT
function sitrackTramos() {
  const g = {}; (A.sit.l || []).forEach(x => (g[x.patente] = g[x.patente] || []).push(x));
  return Object.entries(g).map(([pat, l]) => {
    l.sort((a, b) => a.fecha.localeCompare(b.fecha));
    const v = A.cat.vehiculos.find(z => SIT.pat(z.patente) === pat), u = l[l.length - 1];
    const tr = []; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], kmS = b.odometro - a.odometro, kmG = a.odo_gt != null && b.odo_gt != null ? b.odo_gt - a.odo_gt : null; tr.push({ a, b, kmS, kmG, dif: kmG == null ? null : kmG - kmS }); }
    const t = tr[tr.length - 1] || null, est = !t ? 'una' : t.kmG == null ? 'singt' : Math.abs(t.dif) <= Math.max(15, Math.abs(t.kmS) * SIT.tol) ? 'ok' : 'mal';
    return { pat, v, l, u, tr, t, est, offset: u.odo_gt != null ? u.odometro - u.odo_gt : null };
  }).sort((a, b) => ({ mal: 0, singt: 1, ok: 2, una: 3 }[a.est] - { mal: 0, singt: 1, ok: 2, una: 3 }[b.est]) || a.pat.localeCompare(b.pat));
}

/* ---------- pantalla ---------- */
function pSitrack() {
  if (!A.sit) { cargarSitrack(true); return '<h2>📡 Sitrack</h2><p class="muted">Cargando…</p>'; }
  if (A.sit.err) return `<h2>📡 Sitrack</h2><p class="err">${esc(A.sit.err)}</p>`;
  const P = sitrackTramos(), mal = P.filter(p => p.est === 'mal').length, ult = A.sit.l.reduce((m, x) => x.fecha > m ? x.fecha : m, '');
  const estTag = p => ({ ok: '<span class="tag ok">Coincide</span>', mal: '<span class="tag w">No coincide</span>', singt: '<span class="tag a">Sin datos en GT</span>', una: '<span class="tag g">Falta otra lectura</span>' }[p.est]);
  return `<div class="hdr"><h2>📡 Comparación con Sitrack</h2><button class="btn p" data-a="sitImportar">Cargar reporte de Sitrack</button></div>
  <p class="small muted">Se compara lo que midió el GPS de Sitrack entre dos lecturas con lo que suman los odómetros cargados por los choferes en GT en el mismo período. El número del odómetro de Sitrack no es el del tablero (cuenta desde que se instaló el equipo), por eso se comparan <strong>los km recorridos</strong>, no los números. Cargá el reporte "Odómetro" de Sitrack seguido (por ejemplo, cada lunes) para ver los km de cada semana.</p>
  <p class="small">${ult ? `Última lectura: <strong>${fFecha(ult)} ${fHora(ult)}</strong> · ` : ''}${P.length} vehículos${mal ? ` · <span class="tag w">${mal} no ${mal === 1 ? 'coincide' : 'coinciden'}</span>` : ''}</p>
  <div class="scroll"><table><thead><tr><th>Patente</th><th>Chofer</th><th>Período comparado</th><th class="n">Km GPS (Sitrack)</th><th class="n">Km GT (odómetros)</th><th class="n">Diferencia</th><th>Estado</th><th class="n">Odómetro Sitrack</th><th class="n">Odómetro GT</th><th></th></tr></thead><tbody>
  ${P.map(p => `<tr><td>${p.v ? PLATE(p.v.patente) : `<strong>${esc(p.pat)}</strong><div class="small muted">no está en GT</div>`}</td><td>${esc(p.v ? p.v.chofer_nombre || '' : p.u.holder)}</td>
    <td class="small">${p.t ? `${fFecha(p.t.a.fecha)} ${fHora(p.t.a.fecha)} → ${fFecha(p.t.b.fecha)} ${fHora(p.t.b.fecha)}` : `Una sola lectura (${fFecha(p.u.fecha)})`}</td>
    <td class="n">${p.t ? nf(p.t.kmS, 0) : '—'}</td><td class="n">${p.t && p.t.kmG != null ? nf(p.t.kmG) : '—'}</td><td class="n">${p.t && p.t.dif != null ? `<strong>${p.t.dif > 0 ? '+' : ''}${nf(p.t.dif)}</strong>` : '—'}</td><td>${estTag(p)}</td>
    <td class="n">${nf(p.u.odometro, 0)}</td><td class="n">${p.u.odo_gt != null ? nf(p.u.odo_gt) : '—'}</td><td>${p.tr.length > 1 || p.l.length > 1 ? `<button class="btn sm" data-a="sitVer" data-id="${esc(p.pat)}">Historial</button>` : ''}</td></tr>`).join('') || '<tr><td class="empty" colspan="10">Todavía no se cargó ningún reporte de Sitrack.</td></tr>'}
  </tbody></table></div>
  <p class="small muted">"No coincide" = la diferencia es mayor a 15 km o al ${SIT.tol * 100} % de lo que midió el GPS: puede ser un odómetro mal cargado, un turno que no se registró o uso del vehículo sin turno.</p>`;
}
Object.assign(accPanel, {
  sitImportar: () => {
    modal(`<h3>Cargar reporte de Sitrack</h3><form id="fsit" class="form-grid" novalidate>
    <p class="small full" style="margin:0">En Sitrack: <strong>Consultas → Reportes → Odómetro</strong>, elegí el cliente y tocá <strong>Ver en tabla</strong>. Seleccioná la tabla con el mouse, copiala (Ctrl+C) y pegala acá (Ctrl+V). También podés subir el archivo de <strong>Ver en Archivo</strong>.</p>
    <label class="field full"><span>Pegá la tabla</span><textarea name="txt" rows="8" placeholder="Cliente  Holder  Equipo  Fecha  Odómetro"></textarea></label>
    <label class="field full"><span>…o subí el archivo</span><input name="arch" type="file" accept=".csv,.txt,.xls,.htm,.html"></label>
    <p class="small full" id="sitPrev" style="margin:0"></p><p class="err full" id="fmerr"></p>
    <div class="rowacts full"><button type="button" class="btn" data-cerrar>Cancelar</button><button class="btn p">Guardar lecturas</button></div></form>`);
    const f = $('#fsit'), prev = () => { const l = sitrackLeer(f.txt.value); $('#sitPrev').innerHTML = l.length ? `Se leyeron <strong>${l.length}</strong> lecturas: ${l.slice(0, 12).map(x => esc(x.patente)).join(', ')}${l.length > 12 ? '…' : ''}` : ''; return l; };
    f.txt.oninput = prev;
    f.arch.onchange = async () => { const a = f.arch.files[0]; if (!a) return; if (/\.xlsx$/i.test(a.name)) { $('#fmerr').textContent = 'Ese archivo es .xlsx: abrilo, copiá la tabla y pegala arriba.'; return; } f.txt.value = await a.text(); prev(); };
    f.onsubmit = async e => {
      e.preventDefault(); const l = prev();
      if (!l.length) { $('#fmerr').textContent = 'No encontré lecturas. Pegá la tabla completa, con las columnas Holder, Equipo, Fecha y Odómetro.'; return; }
      try { cargando(true, 'Guardando…'); const n = await A.db.sitrackImportar(l); cerrarModal(); await cargarSitrack(true); toast(`Listo: ${n} ${n === 1 ? 'lectura nueva' : 'lecturas nuevas'} de Sitrack${l.length > n ? ` (${l.length - n} ya estaban cargadas)` : ''}.`, 6000); }
      catch (err) { $('#fmerr').textContent = traducirError(err); } finally { cargando(false); }
    };
  },
  sitVer: d => {
    const p = sitrackTramos().find(x => x.pat === d.id); if (!p) return;
    modal(`<h3>Historial Sitrack · ${esc(p.pat)}</h3><div class="scroll"><table><thead><tr><th>Desde</th><th>Hasta</th><th class="n">Km GPS</th><th class="n">Km GT</th><th class="n">Diferencia</th></tr></thead><tbody>
    ${p.tr.slice().reverse().map(t => `<tr><td>${fFecha(t.a.fecha)} ${fHora(t.a.fecha)}</td><td>${fFecha(t.b.fecha)} ${fHora(t.b.fecha)}</td><td class="n">${nf(t.kmS, 0)}</td><td class="n">${t.kmG != null ? nf(t.kmG) : '—'}</td><td class="n">${t.dif != null ? (t.dif > 0 ? '+' : '') + nf(t.dif) : '—'}</td></tr>`).join('') || '<tr><td colspan="5" class="empty">Hace falta una segunda lectura.</td></tr>'}
    </tbody></table></div><div class="rowacts"><button class="btn" data-cerrar>Cerrar</button></div>`);
  }
});
