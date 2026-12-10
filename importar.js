// GT Flota · Importar y descargar Excel de Empresas, Recorridos y Servicios (solo administración)
// La librería de Excel (lib/xlsx.full.min.js) se carga recién cuando se usa, para no hacer más pesada la app del chofer.

let XLSXlista = null;
function cargarXLSX() {
  if (window.XLSX) return Promise.resolve();
  return XLSXlista || (XLSXlista = new Promise((ok, mal) => { const s = document.createElement('script'); s.src = 'lib/xlsx.full.min.js'; s.onload = ok; s.onerror = () => { XLSXlista = null; mal(new Error('No se pudo cargar el lector de Excel. Revisá la conexión.')); }; document.head.appendChild(s); }));
}
const IMP = {
  clave: s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''),
  txt: v => String(v ?? '').replace(/\s+/g, ' ').trim(),
  num: v => { if (v === '' || v == null) return null; if (typeof v === 'number') return v; let s = String(v).trim().replace(/[$\s]/g, ''); if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); const n = Number(s); return isNaN(n) ? NaN : n; },
  si: v => { if (v === '' || v == null) return null; if (typeof v === 'boolean') return v; const k = IMP.clave(v); if (['si', 's', 'x', '1', 'true', 'activo', 'activa', 'verdadero'].includes(k)) return true; if (['no', 'n', '0', 'false', 'inactivo', 'inactiva', 'falso'].includes(k)) return false; return NaN; },
  pat: s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
};
const conDef = (o, d) => ({ ...o, ...Object.fromEntries(Object.entries(d).filter(([k]) => !(k in o))) });
const TIPOS_REC = [['km', 'Recorrido (por km)'], ['celulosa', 'Viaje corto celulosa'], ['piray', 'Viaje corto Piray'], ['gestion', 'Gestión planta celulosa']];
const tipoRec = v => { const k = IMP.clave(v); if (!k) return null; const t = TIPOS_REC.find(([c, l]) => IMP.clave(c) === k || IMP.clave(l) === k || IMP.clave(l).includes(k)); return t ? t[0] : NaN; };

// Columnas de cada planilla: clave interna, título en el Excel, otros nombres aceptados
const PLANILLAS = {
  empresas: { tit: 'Empresas', cols: [['nombre', 'Empresa', ['nombre', 'cliente', 'razonsocial']], ['orden', 'Orden', []], ['activo', 'Activa', ['activo', 'estado']]],
    filas: () => (A.cat.empresas || []).map(e => [e.nombre, e.orden, e.activo ? 'Sí' : 'No']) },
  recorridos: { tit: 'Recorridos', cols: [['origen', 'Origen', ['desde']], ['destino', 'Destino', ['hasta']], ['empresa', 'Empresa', ['cliente']], ['km', 'Km', ['kilometros', 'kms', 'distancia']], ['tipo', 'Tipo', []], ['orden', 'Orden', []], ['activo', 'Activo', ['activa', 'estado']]],
    filas: () => A.cat.recorridos.map(r => [r.origen, r.destino, r.empresa || '', Number(r.km) || 0, (TIPOS_REC.find(t => t[0] === r.tipo) || [0, r.tipo])[1], r.orden, r.activo ? 'Sí' : 'No']) },
  servicios: { tit: 'Servicios', cols: [['empresa', 'Servicio', ['empresa', 'nombre', 'cliente']], ['patente', 'Patente', ['vehiculo', 'dominio']], ['km_por_servicio', 'Km por servicio', ['km', 'kms']], ['valor_mensual', 'Valor mensual', ['mensual', 'abono']], ['valor_extra', 'Valor salida extra', ['extra', 'valorextra', 'valorporsalidaextra']], ['activo', 'Activo', ['activa', 'estado']]],
    filas: () => A.cat.servicios.map(s => [s.empresa, s.vehiculo_id ? V(s.vehiculo_id).patente : '', Number(s.km_por_servicio) || 0, Number(s.valor_mensual) || 0, Number(s.valor_extra) || 0, s.activo ? 'Sí' : 'No']) }
};

async function descargarExcel(tipo) {
  try {
    cargando(true, 'Armando el Excel…'); await cargarXLSX();
    const P = PLANILLAS[tipo], ws = XLSX.utils.aoa_to_sheet([P.cols.map(c => c[1]), ...P.filas()]);
    ws['!cols'] = P.cols.map(c => ({ wch: Math.max(12, c[1].length + 4, c[0] === 'empresa' || c[0] === 'nombre' ? 34 : 0) }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, P.tit);
    if (tipo === 'recorridos') XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Tipos válidos'], ...TIPOS_REC.map(t => [t[1]])]), 'Tipos');
    XLSX.writeFile(wb, `GT-Flota-${tipo}-${diaKey(new Date())}.xlsx`);
  } catch (e) { toast('No se pudo armar el Excel: ' + traducirError(e), 6000); } finally { cargando(false); }
}

// Lee la primera hoja y arma el plan: qué filas son nuevas, cuáles cambian algo, cuáles quedan igual y cuáles tienen errores
function planImport(tipo, filas) {
  const P = PLANILLAS[tipo]; if (!filas.length) throw new Error('La planilla está vacía.');
  const heads = Object.keys(filas[0]), col = {};
  P.cols.forEach(([k, t, alias]) => { const h = heads.find(h => [k, t, ...alias].map(IMP.clave).includes(IMP.clave(h))); if (h) col[k] = h; });
  const req = { empresas: ['nombre'], recorridos: ['origen', 'destino'], servicios: ['empresa'] }[tipo].filter(k => !col[k]);
  if (req.length) throw new Error(`Falta la columna ${req.map(k => '"' + P.cols.find(c => c[0] === k)[1] + '"').join(' y ')}. Usá "Descargar Excel" para tener la planilla con los títulos correctos.`);
  const out = [], vistos = new Set(), empNuevas = new Set(), EMP = (A.cat.empresas || []);
  const empLista = n => { const e = EMP.find(x => IMP.clave(x.nombre) === IMP.clave(n)); return e ? e.nombre : null; };
  filas.forEach((f, i) => {
    const g = k => col[k] ? f[col[k]] : '', fila = i + 2, errs = []; let o = {}, ex = null, clave;
    if (Object.values(f).every(v => IMP.txt(v) === '')) return;
    const act = IMP.si(g('activo')); if (Number.isNaN(act)) errs.push('Activo: poné Sí o No');
    const orden = IMP.num(g('orden')); if (Number.isNaN(orden)) errs.push('Orden no es un número');
    if (tipo === 'empresas') {
      const nombre = IMP.txt(g('nombre')).toUpperCase().slice(0, 80); if (!nombre) return;
      clave = IMP.clave(nombre); ex = EMP.find(x => IMP.clave(x.nombre) === clave);
      o = { nombre: ex ? ex.nombre : nombre }; if (orden != null && !Number.isNaN(orden)) o.orden = Math.round(orden); if (act != null && !Number.isNaN(act)) o.activo = act;
      if (!ex) o = conDef(o, { orden: EMP.length + out.length + 1, activo: true });
    } else if (tipo === 'recorridos') {
      const origen = IMP.txt(g('origen')).toUpperCase().slice(0, 120), destino = IMP.txt(g('destino')).toUpperCase().slice(0, 120); if (!origen && !destino) return;
      if (!origen) errs.push('Falta el origen');
      clave = IMP.clave(origen) + '|' + IMP.clave(destino); ex = A.cat.recorridos.find(r => IMP.clave(r.origen) + '|' + IMP.clave(r.destino) === clave);
      o = { origen: ex ? ex.origen : origen, destino: ex ? ex.destino : destino };
      const km = IMP.num(g('km')); if (Number.isNaN(km) || (km != null && (km < 0 || km > 5000))) errs.push('Km tiene que ser un número entre 0 y 5.000'); else if (km != null) o.km = km;
      const tp = tipoRec(g('tipo')); if (Number.isNaN(tp)) errs.push('Tipo no válido (mirá la hoja "Tipos")'); else if (tp) o.tipo = tp;
      const em = IMP.txt(g('empresa')).slice(0, 80); if (em) { o.empresa = empLista(em) || em.toUpperCase(); if (!empLista(em)) empNuevas.add(o.empresa); }
      if (orden != null && !Number.isNaN(orden)) o.orden = Math.round(orden); if (act != null && !Number.isNaN(act)) o.activo = act;
      if (!ex) o = conDef(o, { empresa: '', km: 0, tipo: 'km', orden: 0, activo: true });
    } else {
      const empresa = IMP.txt(g('empresa')).slice(0, 120); if (!empresa) return;
      const pat = IMP.pat(g('patente')); let vid = null;
      if (pat) { const v = A.cat.vehiculos.find(v => IMP.pat(v.patente) === pat); if (!v) errs.push(`La patente ${pat} no está en GT`); else vid = v.id; }
      clave = IMP.clave(empresa) + '|' + (vid || ''); ex = A.cat.servicios.find(s => IMP.clave(s.empresa) === IMP.clave(empresa) && (s.vehiculo_id || '') === (vid || ''));
      o = { empresa: ex ? ex.empresa : empresa, vehiculo_id: vid };
      [['km_por_servicio', 0, 5000], ['valor_mensual', 0, 1e10], ['valor_extra', 0, 1e9]].forEach(([k, a, b]) => { const n = IMP.num(g(k)); if (Number.isNaN(n) || (n != null && (n < a || n > b))) errs.push(P.cols.find(c => c[0] === k)[1] + ' no es un número válido'); else if (n != null) o[k] = n; });
      if (act != null && !Number.isNaN(act)) o.activo = act;
      if (!ex) o = conDef(o, { km_por_servicio: 0, valor_mensual: 0, valor_extra: 0, activo: true });
    }
    if (vistos.has(clave)) errs.push('Repetida en la planilla'); vistos.add(clave);
    const cambia = ex ? Object.keys(o).filter(k => String(o[k] ?? '') !== String(ex[k] ?? '')) : [];
    out.push({ fila, o, ex, errs, accion: errs.length ? 'error' : !ex ? 'nuevo' : cambia.length ? 'cambia' : 'igual', cambia });
  });
  return { l: out, empNuevas: [...empNuevas] };
}

function importarExcel(tipo) {
  const P = PLANILLAS[tipo];
  modal(`<h3>Importar ${P.tit.toLowerCase()} desde Excel</h3>
  <p class="small">1. Tocá <strong>Descargar Excel</strong>: baja la planilla con lo que ya está cargado. 2. Agregá o cambiá filas en Excel (no hace falta borrar las que no cambian). 3. Subila acá. Antes de guardar vas a ver qué se agrega y qué se modifica. <strong>No se borra nada</strong>: para dar de baja algo, poné "No" en la columna ${tipo === 'empresas' ? 'Activa' : 'Activo'}.</p>
  <p class="small muted">Columnas: ${P.cols.map(c => c[1]).join(' · ')}${tipo === 'servicios' ? '. Los valores en pesos solo los ve administración.' : ''}</p>
  <div class="rowacts" style="justify-content:flex-start;margin:8px 0"><button class="btn" data-a="excelBajar" data-t="${tipo}">⬇ Descargar Excel</button><label class="btn p" style="cursor:pointer">⬆ Elegir archivo<input id="impArch" type="file" accept=".xlsx,.xls,.csv,.ods" hidden></label></div>
  <div id="impPrev"></div><p class="err" id="fmerr"></p>
  <div class="rowacts"><button type="button" class="btn" data-cerrar>Cancelar</button><button class="btn p" id="impOk" hidden>Importar</button></div>`);
  let plan = null;
  $('#impArch').onchange = async () => {
    const a = $('#impArch').files[0]; if (!a) return; $('#fmerr').textContent = ''; $('#impOk').hidden = true;
    try {
      cargando(true, 'Leyendo el Excel…'); await cargarXLSX();
      const wb = XLSX.read(await a.arrayBuffer(), { type: 'array' }), ws = wb.Sheets[wb.SheetNames[0]];
      plan = planImport(tipo, XLSX.utils.sheet_to_json(ws, { defval: '', raw: true }));
      const c = k => plan.l.filter(x => x.accion === k).length, n = c('nuevo'), m = c('cambia'), e = c('error'), ig = c('igual');
      const ver = plan.l.filter(x => x.accion !== 'igual');
      $('#impPrev').innerHTML = `<p><strong>${esc(a.name)}</strong>: ${n} ${n === 1 ? 'nueva' : 'nuevas'} · ${m} con cambios · ${ig} sin cambios${e ? ` · <span class="tag w">${e} con errores (no se importan)</span>` : ''}</p>
        ${plan.empNuevas.length ? `<p class="small">Empresas nuevas que se agregan a la lista: <strong>${plan.empNuevas.map(esc).join(', ')}</strong></p>` : ''}
        ${ver.length ? `<div class="scroll" style="max-height:340px"><table><thead><tr><th>Fila</th><th>Qué pasa</th><th>Datos</th></tr></thead><tbody>${ver.slice(0, 200).map(x => `<tr><td class="n">${x.fila}</td><td>${x.accion === 'nuevo' ? '<span class="tag ok">Nueva</span>' : x.accion === 'cambia' ? '<span class="tag b">Cambia</span>' : '<span class="tag w">Error</span>'}</td><td class="small">${x.accion === 'error' ? esc(x.errs.join(' · ')) + ' — ' : ''}${esc(Object.entries(x.o).filter(([k]) => k !== 'vehiculo_id').map(([k, v]) => `${(P.cols.find(c => c[0] === k) || [0, k])[1]}: ${typeof v === 'boolean' ? (v ? 'Sí' : 'No') : v}${x.cambia.includes(k) ? ` (antes ${x.ex[k] === true ? 'Sí' : x.ex[k] === false ? 'No' : x.ex[k] ?? '—'})` : ''}`).join(' · '))}${x.o.vehiculo_id ? ' · Patente: ' + esc(V(x.o.vehiculo_id).patente) : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No hay nada nuevo para importar.</p>'}`;
      const tot = n + m; $('#impOk').hidden = !tot; $('#impOk').textContent = `Importar ${tot} ${tot === 1 ? 'fila' : 'filas'}`;
    } catch (err) { $('#impPrev').innerHTML = ''; $('#fmerr').textContent = err.message || traducirError(err); } finally { cargando(false); $('#impArch').value = ''; }
  };
  $('#impOk').onclick = async () => {
    const l = plan.l.filter(x => x.accion === 'nuevo' || x.accion === 'cambia'); let ok = 0; const fallas = [];
    try {
      cargando(true, 'Importando…');
      for (const e of plan.empNuevas) { if (!(A.cat.empresas || []).some(x => IMP.clave(x.nombre) === IMP.clave(e))) { try { await A.db.guardar('empresas', { nombre: e, orden: (A.cat.empresas || []).length + 1, activo: true }); } catch (err) { fallas.push(`Empresa ${e}: ${traducirError(err)}`); } } }
      for (const x of l) {
        cargando(true, `Importando… ${ok + fallas.length + 1} de ${l.length}`);
        try { await A.db.guardar(tipo, x.ex ? { id: x.ex.id, ...Object.fromEntries(x.cambia.map(k => [k, x.o[k]])) } : x.o); ok++; } catch (err) { fallas.push(`Fila ${x.fila}: ${traducirError(err)}`); }
      }
      A.cat = await A.db.catalogos('admin'); cerrarModal(); renderPanel();
      if (fallas.length) modal(`<h3>Importación terminada</h3><p>Se guardaron ${ok} de ${l.length} filas. Estas no se pudieron guardar:</p><ul class="small">${fallas.map(f => `<li>${esc(f)}</li>`).join('')}</ul><div class="rowacts"><button class="btn p" data-cerrar>Entendido</button></div>`);
      else toast(`Listo: ${ok} ${ok === 1 ? 'fila importada' : 'filas importadas'}.`, 6000);
    } catch (err) { $('#fmerr').textContent = traducirError(err); } finally { cargando(false); }
  };
}
Object.assign(accPanel, { excelImportar: d => importarExcel(d.t), excelBajar: d => descargarExcel(d.t) });
const botonesExcel = t => `<button class="btn" data-a="excelBajar" data-t="${t}">⬇ Descargar Excel</button><button class="btn" data-a="excelImportar" data-t="${t}">⬆ Importar Excel</button>`;
