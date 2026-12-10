'use strict';
/* GT Flota 1.0.0 · capa de datos.
   SupaDB: servidor real (Supabase). DemoDB: datos de ejemplo guardados en el navegador. */

const PIN_CLAVE = pin => 'GTF-' + pin + '-flota';
const normPat = p => String(p || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const emailPatente = p => 'v-' + normPat(p) + '@gtflota.app';
const uid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
const clone = o => JSON.parse(JSON.stringify(o));

function traducirError(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e);
  if (/turnos_un_abierto/.test(m)) return 'Ya hay un turno abierto para este vehículo.';
  if (/vales_un_en_curso/.test(m)) return 'Ya hay un viaje en curso para este vehículo.';
  if (/row-level security|permission denied/i.test(m)) return 'No tenés permiso para esta acción.';
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'Sin conexión con el servidor. Revisá internet e intentá de nuevo.';
  if (/turnos_check/.test(m)) return 'El kilometraje de cierre no puede ser menor al de inicio.';
  if (/coerce the result to a single JSON object/i.test(m)) return 'No se pudo guardar: no se encontró el registro o no tenés permiso. Tocá Actualizar y probá de nuevo.';
  if (/empresas_nombre_unico/i.test(m)) return 'Ya existe una empresa con ese nombre.';
  if (/_odo_6|checks_km_6/i.test(m)) return 'El kilometraje tiene como máximo 6 números (hasta 999.999). Revisá que no sobre ningún número.';
  if (/relevos_uno_abierto/i.test(m)) return 'Ya hay un relevo en curso en ese vehículo.';
  if (/cambios_uno_por_vehiculo/i.test(m)) return 'Ese vehículo ya lo está usando otro chofer.';
  if (/cambios_uno_por_chofer/i.test(m)) return 'Ya estás usando otro vehículo. Primero volvé al tuyo.';
  if (/duplicate key.*patente/i.test(m)) return 'Ya existe un vehículo con esa patente.';
  if (/duplicate key.*desde/i.test(m)) return 'Ya existe una tarifa con esa fecha de vigencia.';
  if (/foreign key|violates.*constraint.*_fkey/i.test(m)) return 'No se puede eliminar porque tiene registros asociados (turnos, vales o cargas). Desactivalo en su lugar.';
  return m;
}

/* ===================================================================== */
class SupaDB {
  constructor(url, key) {
    this.demo = false; this.url = url; this.key = key; this.urls = {};
    this.sb = supabase.createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'gtflota-auth' } });
  }
  _d(r) { if (r.error) throw new Error(traducirError(r.error)); return r.data; }
  async _all(mk) {
    const out = []; let i = 0;
    for (;;) { const r = await mk().range(i, i + 999); const d = this._d(r); out.push(...d); if (d.length < 1000) break; i += 1000; }
    return out;
  }
  async sesion() { const { data } = await this.sb.auth.getSession(); return data.session; }
  async loginChofer(patente, pin) {
    const { error } = await this.sb.auth.signInWithPassword({ email: emailPatente(patente), password: PIN_CLAVE(pin) });
    if (error) throw new Error(/fetch|network/i.test(error.message) ? traducirError(error) : 'Patente o PIN incorrectos.');
  }
  async loginAdmin(email, password) {
    const { error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw new Error(/fetch|network/i.test(error.message) ? traducirError(error) : 'Correo o contraseña incorrectos.');
  }
  async logout() { await this.sb.auth.signOut(); }
  async perfil() {
    const { data: { user } } = await this.sb.auth.getUser();
    if (!user) return null;
    const p = this._d(await this.sb.from('perfiles').select('*').eq('id', user.id).maybeSingle());
    if (p && p.rol === 'chofer') {
      // Si está usando otro vehículo (cambio de vehículo), la app trabaja con ese
      const c = this._d(await this.sb.from('cambios_vehiculo').select('*').eq('usuario_id', user.id).is('fin', null).maybeSingle());
      p.vehiculo_propio = p.vehiculo_id; if (c) { p.vehiculo_id = c.vehiculo_id; p.cambio = c; }
    }
    return p;
  }
  async catalogos(rol) {
    const f = t => this.sb.from(t).select('*');
    if (rol !== 'admin') {
      // Chofer: sin tarifas ni valores monetarios (el servidor tampoco se los entrega).
      const [vehiculos, recorridos, servicios, config, empresas] = await Promise.all([
        f('vehiculos').order('patente'), f('recorridos').eq('activo', true).order('orden').order('origen'),
        this.sb.rpc('mi_servicio'), f('config'), f('empresas').eq('activo', true).order('orden').order('nombre')].map(p => p.then(r => this._d(r))));
      const cfg = {}; config.forEach(c => cfg[c.clave] = c.valor);
      return { vehiculos, recorridos, servicios, tarifas: [], config: cfg, empresas: empresas || [] };
    }
    const [vehiculos, recorridos, servicios, tarifas, config, empresas] = await Promise.all([
      f('vehiculos').order('patente'), f('recorridos').order('orden').order('origen'), f('servicios').order('empresa'),
      f('tarifas').order('desde'), f('config'), f('empresas').order('orden').order('nombre')].map(p => p.then(r => this._d(r))));
    const cfg = {}; config.forEach(c => cfg[c.clave] = c.valor);
    return { vehiculos, recorridos, servicios, tarifas, config: cfg, empresas: empresas || [] };
  }
  async periodo(desde, hasta) {
    const q = `and(inicio.gte."${desde}",inicio.lt."${hasta}"),fin.is.null`;
    const ahora = new Date().toISOString();
    const [turnos, vales, marcas, cargas, revisadas, checks, novedades, usos, adicionales, charlas, relevos, cambios] = await Promise.all([
      this._all(() => this.sb.from('turnos').select('*').or(q).order('inicio')),
      this._all(() => this.sb.from('vales').select('*').or(q).order('inicio')),
      this._all(() => this.sb.from('marcas').select('*').gte('hora', desde).lt('hora', hasta).order('hora')),
      this._all(() => this.sb.from('cargas').select('*').gte('hora', desde).lt('hora', hasta).order('hora')),
      this._all(() => this.sb.from('alertas_revisadas').select('clave')),
      this._all(() => this.sb.from('checks').select('*').gte('hora', desde).lt('hora', hasta).order('hora')),
      this._all(() => this.sb.from('novedades').select('*').or(`and(hora.gte."${desde}",hora.lt."${hasta}"),revisada.is.null`).order('hora')),
      this._all(() => this.sb.from('usos').select('*').or(q).order('inicio')),
      this._all(() => this.sb.from('adicionales').select('*').or(q).order('inicio')),
      this._all(() => this.sb.from('charlas').select('*').or(`and(fecha.gte."${desde}",fecha.lt."${hasta}"),fecha.gte."${ahora}"`).order('fecha')),
      this._all(() => this.sb.from('relevos').select('*').or(q).order('inicio')),
      this._all(() => this.sb.from('cambios_vehiculo').select('*').or(q).order('inicio'))]);
    const ids = charlas.map(c => c.id), asistencias = ids.length ? await this._all(() => this.sb.from('asistencias').select('*').in('charla_id', ids).order('hora')) : [];
    return { turnos, vales, marcas, cargas, checks, novedades, usos, adicionales, charlas, asistencias, relevos, cambios, revisadas: revisadas.map(r => r.clave) };
  }
  // Relevos de un rango cualquiera (por ejemplo, un semestre)
  async relevos(desde, hasta) { return this._all(() => this.sb.from('relevos').select('*').or(`and(inicio.gte."${desde}",inicio.lt."${hasta}"),fin.is.null`).order('inicio')); }
  async iniciarRelevo(o) { return this._d(await this.sb.from('relevos').insert(o).select().single()); }
  async iniciarCambio(o) { return this._d(await this.sb.from('cambios_vehiculo').insert(o).select().single()); }
  async estrellasDatos(desde, hasta) { return this._d(await this.sb.rpc('estrellas_datos', { p_desde: desde, p_hasta: hasta })) || []; }
  async sitrackResumen() { return this._d(await this.sb.rpc('sitrack_resumen')) || []; }
  async sitrackImportar(l) { const r = this._d(await this.sb.from('sitrack_lecturas').upsert(l, { onConflict: 'patente,fecha', ignoreDuplicates: true }).select('id')); return (r || []).length; }
  async avisoVisto(clase, id) { this._d(await this.sb.rpc('aviso_visto', { p_clase: clase || 'novedad', p_id: String(id) })); }
  // Se manda la hora de fin (el servidor pone la suya): un pedido sin datos no actualiza nada
  async terminarCambio(id, o) { return this._d(await this.sb.from('cambios_vehiculo').update({ fin: new Date().toISOString(), ...(o || {}) }).eq('id', id).select().single()); }
  async terminarRelevo(id, o) { return this._d(await this.sb.from('relevos').update(o).eq('id', id).select().single()); }
  async miEstado(vid) {
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0); const h = hoy.toISOString();
    const s = this.sb;
    const [turno, cierre, vale, vales, cargas, marcas, ultimoCheck, novedades, uso, ultimoUso, usos, adicional, adicionales, relevo, relevos, cambios, respuestas] = await Promise.all([
      s.from('turnos').select('*').eq('vehiculo_id', vid).is('fin', null).maybeSingle(),
      s.from('turnos').select('*').eq('vehiculo_id', vid).not('fin', 'is', null).order('fin', { ascending: false }).limit(1).maybeSingle(),
      s.from('vales').select('*').eq('vehiculo_id', vid).is('fin', null).maybeSingle(),
      s.from('vales').select('*').eq('vehiculo_id', vid).gte('inicio', h).order('inicio'),
      s.from('cargas').select('*').eq('vehiculo_id', vid).gte('hora', h).order('hora'),
      s.from('marcas').select('*').eq('vehiculo_id', vid).gte('hora', h).order('hora'),
      s.from('checks').select('turno_laboral,km_service,km_proximo_service').eq('vehiculo_id', vid).order('hora', { ascending: false }).limit(1).maybeSingle(),
      s.from('novedades').select('id,hora,tipo,emergencia,revisada,resolucion,nota_admin').eq('vehiculo_id', vid).gte('hora', h).order('hora'),
      s.from('usos').select('*').eq('vehiculo_id', vid).is('fin', null).maybeSingle(),
      s.from('usos').select('*').eq('vehiculo_id', vid).not('fin', 'is', null).order('fin', { ascending: false }).limit(1).maybeSingle(),
      s.from('usos').select('*').eq('vehiculo_id', vid).gte('inicio', h).order('inicio'),
      s.from('adicionales').select('*').eq('vehiculo_id', vid).is('fin', null).maybeSingle(),
      s.from('adicionales').select('*').eq('vehiculo_id', vid).gte('inicio', h).order('inicio'),
      s.from('relevos').select('*').is('fin', null).order('inicio'),
      s.from('relevos').select('*').gte('inicio', h).order('inicio'),
      s.from('cambios_vehiculo').select('*').is('fin', null),
      s.rpc('mis_avisos')].map(p => p.then(r => this._d(r))));
    return { turno, cierre, vale, ultimoCheck, uso, ultimoUso, adicional, cambios: cambios || [], respuestas: (respuestas || []).map(avisoNorm), ...elegirRelevo(relevo || [], vid), hoy: { vales, cargas, marcas, novedades, usos, adicionales, relevos } };
  }
  async valesDeTurno(turnoId) { return this._d(await this.sb.from('vales').select('*').eq('turno_id', turnoId).order('inicio')); }
  async abrirTurno(o) {
    return this._d(await this.sb.rpc('abrir_turno', { p_vehiculo: o.vehiculo_id, p_odo: o.odo_ini, p_foto: o.foto_ini || null, p_lat: o.lat_ini ?? null, p_lng: o.lng_ini ?? null, p_check: o.check || null }));
  }
  async cerrarTurno(id, o) { return this._d(await this.sb.from('turnos').update(o).eq('id', id).select().single()); }
  async iniciarVale(o) { return this._d(await this.sb.from('vales').insert(o).select().single()); }
  async finalizarVale(id, o) { return this._d(await this.sb.from('vales').update(o).eq('id', id).select().single()); }
  async marcar(o) { return this._d(await this.sb.from('marcas').insert(o).select().single()); }
  // Recorridos que más usó este vehículo en los últimos 45 días (para mostrarlos primero)
  async frecuentes(vid) {
    const d = new Date(Date.now() - 45 * 864e5).toISOString(), r = this._d(await this.sb.from('vales').select('recorrido_id').eq('vehiculo_id', vid).gte('inicio', d).not('recorrido_id', 'is', null).limit(500)) || [];
    const c = {}; r.forEach(x => c[x.recorrido_id] = (c[x.recorrido_id] || 0) + 1); return Object.entries(c).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  }
  async cargar(o) { return this._d(await this.sb.from('cargas').insert(o).select().single()); }
  async novedad(o) { return this._d(await this.sb.from('novedades').insert(o).select().single()); }
  // Charlas de seguridad del chofer: las próximas y las de los últimos 60 días, con su asistencia
  async misCharlas(vid) {
    const d = new Date(Date.now() - 60 * 864e5).toISOString();
    const charlas = this._d(await this.sb.from('charlas').select('*').gte('fecha', d).neq('estado', 'cancelada').order('fecha'));
    const ids = charlas.map(c => c.id), asistencias = ids.length ? this._d(await this.sb.from('asistencias').select('*').eq('vehiculo_id', vid).in('charla_id', ids)) : [];
    return { charlas, asistencias };
  }
  async asistir(o) { return this._d(await this.sb.from('asistencias').insert(o).select().single()); }
  async clientesAdicionales() { return [...new Set((this._d(await this.sb.from('adicionales').select('cliente').order('inicio', { ascending: false }).limit(200)) || []).map(r => r.cliente))]; }
  async iniciarAdicional(o) { return this._d(await this.sb.from('adicionales').insert(o).select().single()); }
  async finalizarAdicional(id, o) { return this._d(await this.sb.from('adicionales').update(o).eq('id', id).select().single()); }
  async iniciarUso(o) { return this._d(await this.sb.from('usos').insert(o).select().single()); }
  async terminarUso(id, o) { return this._d(await this.sb.from('usos').update(o).eq('id', id).select().single()); }
  async subirFoto(vid, blob, tipo) {
    const d = new Date(), path = `${vid}/${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}/${tipo}-${Date.now()}.jpg`;
    this._d(await this.sb.storage.from('fotos').upload(path, blob, { contentType: 'image/jpeg', upsert: false }));
    return path;
  }
  async fotoURL(path) {
    if (!path) return null;
    if (/^(data:|https?:)/.test(path)) return path;
    const c = this.urls[path]; if (c && c.exp > Date.now()) return c.url;
    const d = this._d(await this.sb.storage.from('fotos').createSignedUrl(path, 3600));
    this.urls[path] = { url: d.signedUrl, exp: Date.now() + 3300e3 };
    return d.signedUrl;
  }
  async registrarDispositivo() { return this._d(await this.sb.rpc('registrar_dispositivo')); }
  // El chofer carga su foto y su carnet (solo de su vehículo; lo controla el servidor)
  async actualizarMisDatos(o) {
    return this._d(await this.sb.rpc('actualizar_mis_datos', { p_foto: o.foto || null, p_frente: o.frente || null, p_dorso: o.dorso || null, p_vence: o.vence || null,
      p_vtv_foto: o.vtv_foto || null, p_vtv_vence: o.vtv_vence || null, p_seguro_foto: o.seguro_foto || null, p_seguro_compania: o.seguro_compania || null, p_seguro_vence: o.seguro_vence || null }));
  }
  async reportarUbicacion(token, lat, lng, vel, prec) {
    return this._d(await this.sb.rpc('reportar_ubicacion', { p_token: token, p_lat: lat, p_lng: lng, p_vel: vel, p_prec: prec }));
  }
  async ubicaciones() { return this._d(await this.sb.from('ubicaciones').select('*')); }
  async posiciones(vid, desde, hasta) {
    return this._all(() => this.sb.from('posiciones').select('lat,lng,velocidad,hora').eq('vehiculo_id', vid).gte('hora', desde).lte('hora', hasta).order('hora'));
  }
  onUbicacion(cb) {
    this.sb.channel('gt-ubic').on('postgres_changes', { event: '*', schema: 'public', table: 'ubicaciones' }, p => p.new && cb(p.new)).subscribe();
  }
  onCambios(cb) {
    const ch = this.sb.channel('gt-cambios');
    ['turnos', 'vales', 'cargas', 'marcas', 'checks', 'novedades', 'usos', 'adicionales', 'charlas', 'asistencias', 'relevos', 'cambios_vehiculo'].forEach(t => ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => cb(t)));
    ch.subscribe();
  }
  async revisar(clave) { this._d(await this.sb.from('alertas_revisadas').upsert({ clave })); }
  // ---------- radio (un solo canal: GT Flota) ----------
  async radioEstado() {
    const [canal, mensajes] = await Promise.all([this.sb.from('radio_canal').select('*').eq('id', 'gt-flota').maybeSingle(), this.sb.from('radio_mensajes').select('*').eq('canal', 'gt-flota').order('creado', { ascending: false }).limit(50)].map(p => p.then(r => this._d(r))));
    return { canal, mensajes };
  }
  async radioTomar() { return this._d(await this.sb.rpc('radio_tomar', { p_canal: 'gt-flota' })); }
  async radioSoltar() { return this._d(await this.sb.rpc('radio_soltar', { p_canal: 'gt-flota' })); }
  async radioEnviar(datos, mime, duracion) { return this._d(await this.sb.rpc('radio_enviar', { p_audio: datos, p_mime: mime, p_duracion: duracion, p_canal: 'gt-flota' })); }
  async radioAudio(id) { const r = this._d(await this.sb.from('radio_audio').select('datos').eq('id', id).maybeSingle()); return r && r.datos; }
  radioSuscribir(cb) {
    if (this._radioCh) this.sb.removeChannel(this._radioCh);
    const ch = this._radioCh = this.sb.channel('gt-radio');
    ch.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'radio_canal' }, p => cb('canal', p.new));
    ch.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'radio_mensajes' }, p => cb('mensaje', p.new));
    ch.subscribe(st => cb('conexion', st));
  }
  radioDetener() { if (this._radioCh) { this.sb.removeChannel(this._radioCh); this._radioCh = null; } }
  async choferes() { return this._d(await this.sb.from('perfiles').select('*').eq('rol', 'chofer')); }
  async guardar(tabla, o) {
    const { id, ...rest } = o;
    return id ? this._d(await this.sb.from(tabla).update(rest).eq('id', id).select().maybeSingle()) || (() => { throw new Error('No se pudo guardar (sin permiso o ya no existe).'); })()
              : this._d(await this.sb.from(tabla).insert(rest).select().single());
  }
  async guardarTarifa(t) { const { id, creado, ...rest } = t; return this._d(await this.sb.from('tarifas').insert(rest).select().single()); }
  async guardarConfig(clave, valor) { this._d(await this.sb.from('config').upsert({ clave, valor })); }
  async crearAccesoChofer(veh, pin) { this._d(await this.sb.rpc('admin_crear_chofer', { p_vehiculo: veh.id, p_pin: pin })); }
  async borrarChofer(vid) { this._d(await this.sb.rpc('admin_borrar_chofer', { p_vehiculo: vid })); }
  async borrar(tabla, id) { const d = this._d(await this.sb.from(tabla).delete().eq('id', id).select('id')); if (!d.length) throw new Error('No se pudo eliminar (sin permiso o ya no existe).'); }
  async cambiarPin(vid, pin) { this._d(await this.sb.rpc('admin_cambiar_pin', { p_vehiculo: vid, p_pin: pin })); }
}

/* ===================================================================== */
/*  Modo demo                                                             */
/* ===================================================================== */
const DEMO_CENTRO = [-26.02, -54.61];

// Novedades de ejemplo para el modo demo (percances de la jornada)
function demoNovedades(S) {
  const vs = S.vehiculos.filter(v => v.activo !== false), hoy = new Date(), dia = (d, h, m) => { const x = new Date(hoy); x.setDate(x.getDate() - d); x.setHours(h, m, 0, 0); return x.toISOString(); };
  const ej = [
    [0, 0, 9, 42, 'pinchadura', false, 'Pinché la rueda trasera derecha en el acceso a planta. Cambié por el auxilio, hay que reparar la cubierta.', ['demo:novedad'], null],
    [1, 1, 16, 5, 'rayon', false, 'Me rayaron la puerta del acompañante en el estacionamiento de la planta. No vi quién fue.', [], dia(0, 8, 10)],
    [2, 3, 7, 18, 'choque', true, 'Un auto me tocó de atrás en la rotonda de Ruta 12. Sin heridos. Tengo los datos del otro conductor.', ['demo:novedad', 'demo:novedad'], null],
    [3, 6, 11, 30, 'falla', false, 'Se encendió la luz del aceite. Lo llevé despacio hasta la base.', [], dia(5, 9, 0)],
    [0, 9, 18, 40, 'control', false, 'Control policial en el puesto de Eldorado. Pidieron papeles del vehículo, todo en orden.', [], dia(8, 9, 0)]];
  return ej.filter(e => vs[e[0]]).map(([vi, d, h, m, tipo, emer, desc, fotos, rev]) => { const v = vs[vi], hora = dia(d, h, m), tu = S.turnos.find(t => t.vehiculo_id === v.id && t.inicio <= hora && (!t.fin || t.fin >= hora));
    return { id: 'nov-' + uid(), vehiculo_id: v.id, chofer_id: 'u-' + v.id, chofer_nombre: v.chofer_nombre, turno_id: tu ? tu.id : null, hora, tipo, emergencia: emer, descripcion: desc, odometro: null, fotos, lat: DEMO_CENTRO[0] + (vi - 2) * .01, lng: DEMO_CENTRO[1] + (d - 3) * .008, revisada: rev, nota_admin: rev ? 'Visto. Se coordinó la reparación.' : '', resolucion: rev ? 'ok' : '', respuesta_vista: rev || null, editado: null }; });
}
// Usos fuera de turno de ejemplo: cubren parte de los km fuera de turno que tiene el demo
function demoUsos(S) {
  const MOT = ['taller', 'lavado', 'traslado', 'combustible'], out = [];
  S.turnos.filter(t => t.gap > 0).sort((a, b) => a.inicio.localeCompare(b.inicio)).forEach((t, i) => {
    if (i % 3 === 2) return; // algunos quedan sin justificar
    const km = i % 3 === 0 ? t.gap : Math.max(1, Math.round(t.gap / 2)), odoIni = t.odo_ini - t.gap, ini = new Date(new Date(t.inicio).getTime() - 3 * 36e5);
    out.push({ id: 'uso-' + uid(), vehiculo_id: t.vehiculo_id, chofer_id: 'u-' + t.vehiculo_id, chofer_nombre: t.chofer_nombre, inicio: ini.toISOString(), fin: new Date(ini.getTime() + 55 * 6e4).toISOString(), odo_ini: odoIni, odo_fin: odoIni + km, motivo: MOT[i % MOT.length], detalle: i % 4 === 0 ? 'Cambio de aceite y filtro' : '', fotos: [], lat_ini: null, lng_ini: null, lat_fin: null, lng_fin: null, editado: null });
  });
  return out;
}
// Viajes adicionales de ejemplo (para otros clientes), dentro de turnos cerrados del demo
function demoAdicionales(S) {
  const CL = [['Escuela Técnica N° 3', 'Eldorado centro', 'Puerto Esperanza', ['Prof. Silvia Gómez', 'Prof. Raúl Núñez']], ['Hotel Cataratas', 'Hotel Cataratas', 'Aeropuerto Iguazú', ['Familia Pereyra (4)']], ['Municipalidad de Eldorado', 'Municipalidad', 'Hospital SAMIC', ['Dir. Marta Ruiz']], ['Particular: Juan López', 'Barrio Unión', 'Terminal Posadas', ['Juan López']]];
  const out = []; let n = 0;
  S.turnos.filter(t => t.fin && t.odo_fin - t.odo_ini > 60).sort((a, b) => a.inicio.localeCompare(b.inicio)).forEach((t, i) => {
    if (i % 4) return; const c = CL[n % CL.length], km = 15 + (n * 7) % 30, ini = new Date(new Date(t.inicio).getTime() + 3 * 36e5);
    out.push({ id: 'adi-' + uid(), numero: ++n, vehiculo_id: t.vehiculo_id, chofer_id: 'u-' + t.vehiculo_id, chofer_nombre: t.chofer_nombre, turno_id: t.id, inicio: ini.toISOString(), fin: new Date(ini.getTime() + 50 * 6e4).toISOString(), cliente: c[0], origen: c[1], destino: c[2], pasajeros: c[3], odo_ini: t.odo_ini + 20, odo_fin: t.odo_ini + 20 + km, observaciones: '', fotos: n % 2 ? ['demo:vale'] : [], lat_ini: null, lng_ini: null, lat_fin: null, lng_fin: null, editado: null });
  });
  S.nAdic = n; return out;
}
// Charlas de seguridad de ejemplo: dos ya realizadas (con asistencia) y dos próximas
function demoCharlas(S) {
  const vs = S.vehiculos.filter(v => v.activo !== false), hoy = new Date(), f = (d, h) => { const x = new Date(hoy); x.setDate(x.getDate() + d); x.setHours(h, 0, 0, 0); return x.toISOString(); };
  const charlas = [
    { tema: 'Manejo defensivo y distancias de frenado', tipo: 'charla', fecha: f(-20, 17), duracion_min: 45, lugar: 'Base GT · sala de reuniones', disertante: 'Lic. Paula Benítez (prevencionista)', descripcion: 'Distancia de seguimiento, frenado en ruta mojada y adelantamientos en Ruta 12.', estado: 'realizada' },
    { tema: 'Uso del extintor y kit de emergencia', tipo: 'capacitacion', fecha: f(-6, 17), duracion_min: 60, lugar: 'Base GT · playón', disertante: 'Lic. Paula Benítez (prevencionista)', descripcion: 'Práctica con extintor ABC, balizas y botiquín.', estado: 'realizada' },
    { tema: 'Fatiga y descanso al volante', tipo: 'charla', fecha: f(0, 18), duracion_min: 40, lugar: 'Base GT · sala de reuniones', disertante: 'Lic. Paula Benítez (prevencionista)', descripcion: 'Señales de fatiga, pausas y horas de descanso.', estado: 'programada' },
    { tema: 'Simulacro de evacuación de pasajeros', tipo: 'simulacro', fecha: f(9, 17), duracion_min: 90, lugar: 'Base GT · playón', disertante: 'Lic. Paula Benítez (prevencionista)', descripcion: 'Evacuación de combi y colectivo, roles y punto de encuentro.', estado: 'programada' }
  ].map((c, i) => ({ id: 'cha-' + uid(), numero: i + 1, convocados: null, fotos: c.estado === 'realizada' ? ['demo:charla'] : [], notas: '', creado: f(-30, 9), editado: null, ...c }));
  S.nCharla = charlas.length;
  const asistencias = [];
  charlas.filter(c => c.estado === 'realizada').forEach((c, k) => vs.forEach((v, i) => { if ((i + k) % 5 === 3) return; asistencias.push({ id: 'asi-' + uid(), charla_id: c.id, vehiculo_id: v.id, chofer_id: 'u-' + v.id, chofer_nombre: v.chofer_nombre, hora: new Date(new Date(c.fecha).getTime() + (i % 6) * 6e4 - 5 * 6e4).toISOString(), foto: i % 4 === 1 ? null : 'demo:asistencia', lat: DEMO_CENTRO[0], lng: DEMO_CENTRO[1], origen: i % 7 === 2 ? 'admin' : 'chofer', observaciones: i % 7 === 2 ? 'Firmó la planilla en papel' : '' }); }));
  return { charlas, asistencias };
}
// Lecturas de Sitrack del modo demo: dos por vehículo (hace 7 días y hoy); en una el GPS mide bastante más que los odómetros
function demoSitrack(S) {
  const out = [], pat = p => String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  S.vehiculos.slice(0, 6).forEach((v, i) => {
    const ts = S.turnos.filter(t => t.vehiculo_id === v.id && t.fin).sort((a, b) => a.fin.localeCompare(b.fin)); if (ts.length < 2) return;
    const a = ts[0], b = ts[ts.length - 1], base = 100000 + i * 37000, kmGT = b.odo_fin - a.odo_fin;
    out.push({ id: 'sit-a' + i, patente: pat(v.patente), holder: 'Demo - ' + v.patente, equipo: String(90000 + i), fecha: a.fin, odometro: base });
    out.push({ id: 'sit-b' + i, patente: pat(v.patente), holder: 'Demo - ' + v.patente, equipo: String(90000 + i), fecha: b.fin, odometro: base + kmGT + (i === 1 ? 180 : i % 2 ? 3 : -4) });
  });
  return out;
}
// Empresas del modo demo (nombres inventados)
function demoEmpresas() { return [['PLANTA NORTE', 1], ['LOGÍSTICA SUR', 2], ['FORESTAL CENTRO', 3]].map(([nombre, orden], i) => ({ id: 'emp-' + i, nombre, activo: true, orden })); }
const demoEmpOrden = l => (l || []).slice().sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
function demoSeed() {
  let seed = 11; const r = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(r() * a.length)], ri = (a, b) => a + Math.floor(r() * (b - a + 1));
  const nombres = ['Ramón Benítez', 'Carlos Duarte', 'Miguel Ferreyra', 'Jorge Acosta', 'Luis Godoy', 'Raúl Sosa', 'Diego Ojeda', 'Walter Ríos', 'Hugo Martínez', 'Sergio Paredes', 'Néstor Vera', 'Pablo Romero', 'Daniel Cabrera', 'Oscar Núñez'];
  const vehiculos = [['AF 214 KD', 'Fiat Cronos', 'auto', 'nafta', 13.5], ['AE 563 GH', 'Toyota Etios', 'auto', 'nafta', 14], ['AG 018 PB', 'Chevrolet Onix', 'auto', 'nafta', 14.5], ['AF 772 LM', 'Fiat Cronos', 'auto', 'nafta', 13.5], ['AE 905 RT', 'VW Virtus', 'auto', 'nafta', 13], ['AG 341 CX', 'Toyota Etios', 'auto', 'nafta', 14], ['AF 128 ZN', 'Renault Logan', 'auto', 'nafta', 12.5], ['AE 447 JS', 'Chevrolet Onix', 'auto', 'nafta', 14.5], ['AG 690 DW', 'Fiat Cronos', 'auto', 'nafta', 13.5], ['AF 853 QE', 'VW Virtus', 'auto', 'nafta', 13], ['AE 873 TR', 'Renault Master', 'combi', 'gasoil', 9], ['AG 102 PL', 'Mercedes Sprinter', 'combi', 'gasoil', 8.5], ['AD 556 MN', 'Mercedes OF 1721', 'colectivo', 'gasoil', 3.8], ['AB 390 FZ', 'Mercedes OF 1721', 'colectivo', 'gasoil', 3.8]]
    .map((v, i) => ({ id: 'veh-' + (i + 1), patente: v[0], modelo: v[1], tipo: v[2], combustible: v[3], consumo_ref: v[4], chofer_nombre: nombres[i], activo: true }));
  const recorridos = [['Base', 'Planta industrial', 32], ['Planta industrial', 'Base', 32], ['Base', 'Vivero forestal', 47], ['Planta industrial', 'Aeropuerto', 85], ['Planta industrial', 'Terminal de ómnibus', 28], ['Base', 'Oficinas', 12], ['Planta industrial', 'Hospital', 30], ['Vivero forestal', 'Planta industrial', 41]]
    .map((x, i) => ({ id: 'rec-' + (i + 1), origen: x[0], destino: x[1], km: x[2], tipo: 'km', activo: true, orden: i }));
  [['celulosa', 'Viaje corto', 'Celulosa', 6], ['piray', 'Viaje corto', 'Piray', 9], ['gestion', 'Gestión', 'Planta celulosa', 4]].forEach((x, i) => recorridos.push({ id: 'rec-c' + i, origen: x[1], destino: x[2], km: x[3], tipo: x[0], activo: true, orden: 90 + i }));
  const servicios = [['Arauco', 'veh-11', 64, 1850000, 85000], ['Empresa B', 'veh-12', 52, 1600000, 70000], ['Empresa C', 'veh-13', 78, 2900000, 120000], ['Empresa D', 'veh-14', 70, 2650000, 110000]]
    .map((s, i) => ({ id: 'srv-' + (i + 1), empresa: s[0], vehiculo_id: s[1], km_por_servicio: s[2], valor_mensual: s[3], valor_extra: s[4], activo: true }));
  const tarifas = [{ id: 'tar-1', desde: '2023-06-01', nombre: 'Tarifa Tiemesmann junio 2023', oc: 'Remis PC 7300036522 y 7300035146', km: [287.89, 252.44, 225.89, 205.27, 188.69], hn: 1137.45, h50: 1589.94, h100: 2119.92, celulosa: 3397.29, piray: 1259.41, gestion: 1575.85 }];
  const pas = ['M. Gómez', 'L. Pereyra', 'A. Silva', 'R. Fernández', 'J. López', 'P. Insaurralde', 'N. Benítez', 'G. Kowalski', 'S. Da Silva', 'F. Romero', 'E. Zarza', 'V. Morínigo'];
  const est = ['YPF Ruta 12', 'Axion Centro', 'Shell Acceso Norte'];
  const rkm = recorridos.filter(x => x.tipo === 'km'), rc = recorridos.filter(x => x.tipo !== 'km');
  const turnos = [], vales = [], marcas = [], cargas = [], acc = {}, odo = {}, seen = {};
  let nVale = 1040;
  vehiculos.forEach(v => { acc[v.id] = 0; odo[v.id] = ri(40000, 160000); });
  const ahora = new Date(), hoy0 = new Date(ahora); hoy0.setHours(0, 0, 0, 0);
  const at = (dia, min) => { const d = new Date(dia); d.setMinutes(min); return d; };
  const nowMin = ahora.getHours() * 60 + ahora.getMinutes();
  for (let k = 34; k >= 0; k--) {
    const dia = new Date(hoy0); dia.setDate(dia.getDate() - k);
    const w = dia.getDay(), today = k === 0; if (w === 0) continue; const sat = w === 6;
    vehiculos.forEach(v => {
      if (v.tipo === 'auto') {
        if (sat && r() > .25) return;
        const hIni = sat ? ri(420, 480) : ri(355, 420);
        if (today && nowMin < hIni + 20) return;
        const gap = seen[v.id] && v.id === 'veh-9' && r() < .17 ? ri(18, 46) : 0; seen[v.id] = 1;
        const odoIni = odo[v.id] + gap, dur = sat ? ri(240, 330) : (r() < .22 ? ri(515, 600) : ri(470, 490)), hFin = hIni + dur, tid = 'tur-' + uid();
        let t = hIni + ri(10, 40), decl = 0;
        for (;;) {
          const rr = r() < .2 ? pick(rc) : pick(rkm), dd = Math.round(rr.km * 1.4) + ri(5, 15);
          if (t + dd > hFin - 10 || (today && t + dd > nowMin - 5)) break;
          const ps = new Set(); for (let j = ri(1, 4); j > 0; j--) ps.add(pick(pas));
          vales.push({ id: nVale++, turno_id: tid, vehiculo_id: v.id, chofer_id: 'u-' + v.id, recorrido_id: rr.id, descripcion: rr.tipo === 'km' ? rr.origen + ' → ' + rr.destino : rr.origen + ' ' + rr.destino.toLowerCase(), tipo: rr.tipo, km: rr.km, pasajeros: [...ps], inicio: at(dia, t).toISOString(), fin: at(dia, t + dd).toISOString(), foto: r() < .95 ? 'demo:vale' : null, lat_ini: DEMO_CENTRO[0] + (r() - .5) * .06, lng_ini: DEMO_CENTRO[1] + (r() - .5) * .06, lat_fin: DEMO_CENTRO[0] + (r() - .5) * .06, lng_fin: DEMO_CENTRO[1] + (r() - .5) * .06 });
          decl += rr.km; t += dd + ri(20, 90);
        }
        if (today && nowMin < hFin + 300) { turnos.push({ id: tid, vehiculo_id: v.id, chofer_id: 'u-' + v.id, inicio: at(dia, hIni).toISOString(), fin: null, odo_ini: odoIni, odo_fin: null, foto_ini: 'demo:tablero', foto_fin: null, gap }); odo[v.id] = odoIni + decl; return; }
        let real = Math.round(decl * (1.05 + r() * .12)); if (v.id === 'veh-6' && r() < .3) real = Math.round(decl * (1.4 + r() * .3));
        turnos.push({ id: tid, vehiculo_id: v.id, chofer_id: 'u-' + v.id, inicio: at(dia, hIni).toISOString(), fin: at(dia, hFin).toISOString(), odo_ini: odoIni, odo_fin: odoIni + real, foto_ini: 'demo:tablero', foto_fin: 'demo:tablero', gap });
        odo[v.id] = odoIni + real; acc[v.id] += real + gap;
        if (acc[v.id] >= ri(330, 420)) {
          let lt = acc[v.id] / v.consumo_ref * (1 + (r() - .5) * .08); if (v.id === 'veh-6') lt *= 1.27;
          cargas.push({ id: 'car-' + uid(), vehiculo_id: v.id, chofer_id: 'u-' + v.id, hora: at(dia, ri(hIni + 60, hFin - 30)).toISOString(), estacion: pick(est), litros: +lt.toFixed(1), precio_litro: 2690, importe: Math.round(+lt.toFixed(1) * 2690 * 100) / 100, odometro: odoIni + Math.round(real / 2), foto: r() < .96 ? 'demo:ticket' : null });
          acc[v.id] = 0;
        }
      } else if (!sat) {
        const s = servicios.find(s => s.vehiculo_id === v.id), ts = [['Ingreso', 360], ['Salida', 780]]; if (!today && r() < .18) ts.push(['Extra', 1020]);
        ts.forEach(([tu, m]) => { if (today && m > nowMin) return; marcas.push({ id: 'mar-' + uid(), servicio_id: s.id, vehiculo_id: v.id, chofer_id: 'u-' + v.id, tipo: tu, hora: at(dia, m).toISOString(), km: s.km_por_servicio }); });
      }
    });
  }
  const c6 = cargas.filter(c => c.vehiculo_id === 'veh-6'); if (c6[1]) { const d = new Date(c6[1].hora); d.setHours(21, 47); c6[1].hora = d.toISOString(); }
  // Checks pre-uso de ejemplo, uno por turno
  const ITEMS = ['exterior', 'limpia', 'espejos', 'neumaticos', 'luces', 'rastreo', 'extintor', 'triangulo', 'cinturones', 'apoyacabezas', 'chaleco', 'botiquin', 'kit'];
  const OBS = { luces: 'Luz trasera izquierda quemada', neumaticos: 'Cubierta delantera gastada, próxima a cambiar', extintor: 'Extintor vencido', botiquin: 'Faltan gasas en el botiquín', exterior: 'Rayas en el paragolpes delantero' };
  const svc = {}; const checks = turnos.map(t => {
    const items = {}; ITEMS.forEach(k => items[k] = true); let obs = '';
    if (r() < .08) { const k = pick(Object.keys(OBS)); items[k] = false; obs = OBS[k]; }
    if (!svc[t.vehiculo_id]) { const base = Math.floor(t.odo_ini / 10000) * 10000; svc[t.vehiculo_id] = { km_service: base, km_proximo_service: base + (t.vehiculo_id === 'veh-3' ? Math.max(1000, t.odo_ini - base - 200) : 10000) }; }
    return { id: 'chk-' + uid(), turno_id: t.id, vehiculo_id: t.vehiculo_id, chofer_id: t.chofer_id, hora: t.inicio, turno_laboral: '05 a 13 hs', km: t.odo_ini, ...svc[t.vehiculo_id], items, no_cumple: Object.values(items).filter(x => !x).length, observaciones: obs, foto: null };
  });
  const nombre = id => vehiculos.find(v => v.id === id).chofer_nombre;
  [turnos, vales, marcas, cargas, checks].forEach(a => a.forEach(x => x.chofer_nombre = nombre(x.vehiculo_id)));
  return { vehiculos, recorridos, servicios, tarifas, config: { umbral_diferencia: 25 }, turnos, vales, marcas, cargas, checks, revisadas: [], ubic: {}, pos: {}, nVale };
}

function demoFoto(tipo) {
  const L = { vale: ['VALE FIRMADO', 'Foto de ejemplo (modo demo)', '', 'Firma del pasajero'], ticket: ['TICKET DE COMBUSTIBLE', 'Foto de ejemplo (modo demo)', 'Cuenta corriente empresa'], tablero: ['TABLERO', 'Foto de ejemplo (modo demo)', 'Odómetro'], novedad: ['FOTO DE LA NOVEDAD', 'Foto de ejemplo (modo demo)', 'Daño o percance registrado'], charla: ['CHARLA DE SEGURIDAD', 'Foto de ejemplo (modo demo)', 'Asistentes en la sala'], asistencia: ['ASISTENCIA', 'Foto de ejemplo (modo demo)', 'Chofer en la charla'] }[tipo] || ['FOTO'];
  const dark = tipo === 'tablero';
  const tx = L.map((l, i) => `<text x="20" y="${44 + i * 30}" font-family="Arial" font-size="${i ? 16 : 20}" font-weight="${i ? 400 : 700}" fill="${dark ? '#f4f1e6' : '#222'}">${l}</text>`).join('');
  const sign = tipo === 'vale' ? '<path d="M180 200c14-30 26 18 42-6s18 14 34-4 20 8 30-6" stroke="#1c3f94" stroke-width="2.5" fill="none"/>' : '';
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 320 240"><rect width="320" height="240" fill="${dark ? '#1b2130' : '#fffdf4'}"/>${tx}${sign}</svg>`);
}

// Relevos abiertos que ve el chofer: en su vehículo o iniciados por él. "relevo" es el de su vehículo (cambia el nombre de lo que carga).
// Aviso de administración al chofer (respuesta a una novedad o recorrido/servicio asignado), con los nombres de siempre
const avisoNorm = a => ({ clase: a.clase || 'novedad', id: a.id, hora: a.hora, revisada: a.respondido, resolucion: a.resolucion || '', nota_admin: a.nota || '', tipo: a.titulo, titulo: a.titulo, descripcion: a.clase === 'novedad' ? a.detalle : '', tramo: a.clase === 'marca' ? a.detalle : '', km: a.clase === 'vale' ? Number(a.detalle) || 0 : null, respuesta_vista: a.visto });
const elegirRelevo = (l, vid) => ({ relevos: l, relevo: l.find(r => r.vehiculo_id === vid) || null });
const normNom = s => String(s || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ');
// Cambios de vehículo de ejemplo (un chofer usa por unos días el vehículo de otro)
function demoCambios(S) {
  const vs = S.vehiculos.filter(v => v.activo !== false && v.chofer_nombre), MOT = ['El titular está de franco', 'Mi vehículo está en el taller', 'Mi vehículo no sirve para este servicio'], out = [];
  [[5, 0, 3, 30], [12, 4, 1, 20], [27, 2, 5, 44], [45, 6, 0, 26], [80, 1, 6, 33]].forEach(([d, a, b, dur], i) => {
    const vp = vs[a % vs.length], v = vs[b % vs.length]; if (vp.id === v.id) return;
    const ini = new Date(); ini.setDate(ini.getDate() - d); ini.setHours(6, 30, 0, 0); const fin = new Date(ini.getTime() + dur * 36e5);
    out.push({ id: 'cv-' + uid(), numero: i + 1, usuario_id: 'u-' + vp.id, chofer_nombre: vp.chofer_nombre, vehiculo_propio_id: vp.id, patente_propia: vp.patente, vehiculo_id: v.id, patente: v.patente, vehiculo_modelo: v.modelo, titular_nombre: v.chofer_nombre, motivo: MOT[i % MOT.length], hasta_previsto: fin.toISOString(), observaciones: '', inicio: ini.toISOString(), fin: fin.toISOString(), editado: null });
  });
  return out.sort((x, y) => x.inicio.localeCompare(y.inicio)).map((c, i) => ({ ...c, numero: i + 1 }));
}
// Relevos de ejemplo: algunos días un chofer reemplaza a otro
function demoRelevos(S) {
  const vs = S.vehiculos.filter(v => v.activo !== false), out = [], MOT = ['Enfermedad', 'Franco', 'Trámite personal', 'Vacaciones', 'Licencia'];
  const ext = ['Héctor Giménez', 'Raúl Sosa'];
  [[3, 0, 4, 6, 9], [9, 2, 1, 14, 7], [16, 5, 7, 5, 11], [24, 1, 0, 13, 6], [41, 3, 6, 6, 10], [58, 7, 2, 15, 5], [75, 4, -1, 6, 12], [96, 6, -2, 14, 8], [130, 0, 3, 5, 9]].forEach(([d, a, b, h, dur], i) => {
    const v = vs[a % vs.length], rel = b >= 0 ? vs[b % vs.length] : null, ini = new Date(); ini.setDate(ini.getDate() - d); ini.setHours(h, 10 * (i % 5), 0, 0);
    const fin = new Date(ini.getTime() + dur * 36e5), odo = 80000 + i * 3713;
    out.push({ id: 'rel-' + uid(), numero: i + 1, vehiculo_id: v.id, patente: v.patente, vehiculo_modelo: v.modelo, relevante_nombre: rel ? rel.chofer_nombre : ext[-b - 1], relevante_vehiculo_id: rel ? rel.id : null, relevado_nombre: v.chofer_nombre, relevado_vehiculo_id: v.id, motivo: MOT[i % MOT.length], observaciones: i % 3 === 1 ? 'Cubrió los servicios de la mañana' : '', inicio: ini.toISOString(), fin: fin.toISOString(), odo_ini: odo, odo_fin: odo + 60 + i * 17, lat_ini: null, lng_ini: null, lat_fin: null, lng_fin: null, chofer_id: 'u-' + v.id, editado: null });
  });
  return out.sort((x, y) => x.inicio.localeCompare(y.inicio)).map((r, i) => ({ ...r, numero: i + 1 }));
}

class DemoDB {
  constructor() {
    this.demo = true; this.k = 'gtflota-demo-v1'; this.ks = 'gtflota-demo-sesion'; this.cbU = []; this.cbC = [];
    let s = null; try { s = JSON.parse(localStorage.getItem(this.k)); } catch (e) { }
    this.s = s && s.vehiculos && s.checks ? s : demoSeed();
    if (!this.s.novedades) this.s.novedades = demoNovedades(this.s);
    if (!this.s.usos) this.s.usos = demoUsos(this.s);
    if (!this.s.adicionales) this.s.adicionales = demoAdicionales(this.s);
    if (!this.s.charlas) { const c = demoCharlas(this.s); this.s.charlas = c.charlas; this.s.asistencias = c.asistencias; }
    if (!this.s.relevos) this.s.relevos = demoRelevos(this.s);
    if (!this.s.cambios) this.s.cambios = demoCambios(this.s);
    if (!this.s.empresas) this.s.empresas = demoEmpresas();
    this._initPos(); this._save();
    setInterval(() => this._tick(), 5000);
  }
  _save() { try { localStorage.setItem(this.k, JSON.stringify(this.s)); } catch (e) { } }
  _emit() { this.cbC.forEach(f => f()); }
  reiniciar() { this.s = demoSeed(); this.s.empresas = demoEmpresas(); this.s.novedades = demoNovedades(this.s); this.s.usos = demoUsos(this.s); this.s.adicionales = demoAdicionales(this.s); const dc = demoCharlas(this.s); this.s.charlas = dc.charlas; this.s.asistencias = dc.asistencias; this.s.relevos = demoRelevos(this.s); this.s.cambios = demoCambios(this.s); this._initPos(); this._save(); }
  _initPos() {
    const S = this.s; S.ubic = S.ubic || {}; S.pos = S.pos || {};
    S.turnos.filter(t => !t.fin).forEach((t, i) => {
      if (S.ubic[t.vehiculo_id]) return;
      let lat = DEMO_CENTRO[0] + (Math.random() - .5) * .08, lng = DEMO_CENTRO[1] + (Math.random() - .5) * .08;
      const pts = [], ini = new Date(t.inicio).getTime();
      for (let x = ini; x < Date.now(); x += 120000) { lat += (Math.random() - .5) * .004; lng += (Math.random() - .5) * .004; pts.push({ lat, lng, velocidad: Math.round(20 + Math.random() * 60), hora: new Date(x).toISOString() }); }
      S.pos[t.vehiculo_id] = pts.slice(-400);
      S.ubic[t.vehiculo_id] = { vehiculo_id: t.vehiculo_id, lat, lng, velocidad: 45, precision: 8, actualizado: new Date(Date.now() - (i === 2 ? 9 * 60000 : 20000)).toISOString() };
    });
  }
  _tick() {
    const S = this.s;
    S.turnos.filter(t => !t.fin).forEach((t, i) => {
      if (i === 2) return; // uno queda "sin señal" para mostrar el estado
      const u = S.ubic[t.vehiculo_id]; if (!u) return;
      u.lat += (Math.random() - .5) * .0016; u.lng += (Math.random() - .5) * .0016; u.velocidad = Math.round(25 + Math.random() * 55); u.actualizado = new Date().toISOString();
      (S.pos[t.vehiculo_id] = S.pos[t.vehiculo_id] || []).push({ lat: u.lat, lng: u.lng, velocidad: u.velocidad, hora: u.actualizado });
      if (S.pos[t.vehiculo_id].length > 600) S.pos[t.vehiculo_id].shift();
      this.cbU.forEach(f => f(clone(u)));
    });
  }
  async sesion() { try { return JSON.parse(localStorage.getItem(this.ks)); } catch (e) { return null; } }
  async loginChofer(patente, pin) {
    const v = this.s.vehiculos.find(v => normPat(v.patente) === normPat(patente));
    if (!v || pin !== '1234' || (this.s.sinAcceso || []).includes(v.id)) throw new Error('Patente o PIN incorrectos. En el modo demo el PIN es 1234.');
    localStorage.setItem(this.ks, JSON.stringify({ rol: 'chofer', vehiculo_id: v.id }));
  }
  async loginAdmin(email, pass) {
    if (!email || !pass) throw new Error('Completá correo y contraseña (en el modo demo sirve cualquiera).');
    localStorage.setItem(this.ks, JSON.stringify({ rol: 'admin' }));
  }
  async logout() { localStorage.removeItem(this.ks); }
  async perfil() {
    const s = await this.sesion(); if (!s) return null;
    if (s.rol === 'admin') return { id: 'admin', rol: 'admin', nombre: 'Beatriz (demo)' };
    const v = this.s.vehiculos.find(v => v.id === s.vehiculo_id); if (!v) return null;
    const c = (this.s.cambios || []).find(x => x.usuario_id === 'u-' + v.id && !x.fin);
    return { id: 'u-' + v.id, rol: 'chofer', nombre: v.chofer_nombre, vehiculo_id: c ? c.vehiculo_id : v.id, vehiculo_propio: v.id, cambio: c ? clone(c) : null };
  }
  async catalogos(rol) {
    const S = this.s;
    if (rol !== 'admin') { const p = await this.perfil(); return clone({ vehiculos: S.vehiculos, recorridos: S.recorridos.filter(r => r.activo), servicios: S.servicios.filter(s => s.vehiculo_id === (p && p.vehiculo_id) && s.activo).map(s => ({ id: s.id, empresa: s.empresa, vehiculo_id: s.vehiculo_id, km_por_servicio: s.km_por_servicio, activo: s.activo })), tarifas: [], config: S.config, empresas: demoEmpOrden(S.empresas).filter(e => e.activo) }); }
    return clone({ vehiculos: S.vehiculos, recorridos: S.recorridos, servicios: S.servicios, tarifas: S.tarifas, config: S.config, empresas: demoEmpOrden(S.empresas) });
  }
  async periodo(desde, hasta) {
    const S = this.s, en = x => x >= desde && x < hasta;
    return clone({ turnos: S.turnos.filter(t => en(t.inicio) || !t.fin), vales: S.vales.filter(v => en(v.inicio) || !v.fin), marcas: S.marcas.filter(m => en(m.hora)), cargas: S.cargas.filter(c => en(c.hora)), checks: S.checks.filter(c => en(c.hora)), novedades: S.novedades.filter(n => en(n.hora) || !n.revisada), usos: S.usos.filter(u => en(u.inicio) || !u.fin), adicionales: S.adicionales.filter(x => en(x.inicio) || !x.fin), charlas: S.charlas.filter(c => en(c.fecha) || c.fecha >= new Date().toISOString()), asistencias: S.asistencias.filter(a => S.charlas.some(c => c.id === a.charla_id && (en(c.fecha) || c.fecha >= new Date().toISOString()))), revisadas: S.revisadas , cambios: S.cambios.filter(c => en(c.inicio) || !c.fin), relevos: S.relevos.filter(r => en(r.inicio) || !r.fin)});
  }
  // Nombre de quien maneja: el del relevo abierto, si hay uno; si no, el chofer del vehículo
  _nombre(vid) {
    const r = (this.s.relevos || []).find(x => x.vehiculo_id === vid && !x.fin); if (r) return r.relevante_nombre;
    const c = (this.s.cambios || []).find(x => x.vehiculo_id === vid && !x.fin); if (c && c.chofer_nombre) return c.chofer_nombre;
    return (this.s.vehiculos.find(v => v.id === vid) || {}).chofer_nombre;
  }
  // Cambio de vehículo (demo): mismas reglas que el servidor
  // Sitrack (demo): mismas cuentas que sitrack_resumen() del servidor
  async sitrackResumen() {
    const S = this.s, l = S.sitrack || (S.sitrack = demoSitrack(S)), pat = p => String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const odoAl = (vid, h) => { const r = []; S.turnos.filter(t => t.vehiculo_id === vid).forEach(t => { if (t.inicio <= h) r.push([t.inicio, t.odo_ini]); if (t.fin && t.fin <= h) r.push([t.fin, t.odo_fin]); }); (S.usos || []).filter(u => u.vehiculo_id === vid).forEach(u => { if (u.inicio <= h) r.push([u.inicio, u.odo_ini]); if (u.fin && u.fin <= h) r.push([u.fin, u.odo_fin]); }); r.sort((a, b) => a[0].localeCompare(b[0])); const x = r.filter(z => z[1] <= 999999).pop(); return x ? x[1] : null; };
    return clone(l.map(x => { const v = S.vehiculos.find(z => pat(z.patente) === x.patente); return { ...x, vehiculo_id: v ? v.id : null, odo_gt: v ? odoAl(v.id, x.fecha) : null }; }).sort((a, b) => a.patente.localeCompare(b.patente) || a.fecha.localeCompare(b.fecha)));
  }
  async sitrackImportar(l) { const S = this.s, L = S.sitrack || (S.sitrack = demoSitrack(S)); let n = 0; l.forEach(x => { if (!L.some(z => z.patente === x.patente && z.fecha === x.fecha)) { L.push({ id: 'sit-' + uid(), ...x }); n++; } }); this._save(); return n; }
  // Estrellas del mes (demo): mismos datos que estrellas_datos() del servidor
  async estrellasDatos(desde, hasta) {
    const S = this.s, s = await this.sesion(), D = new Date(desde), H = new Date(hasta), en = x => { if (!x) return false; const t = new Date(x); return t >= D && t < H; }, ahora = Date.now(), corte = new Date('2026-12-05T13:00:00Z'), sa = S.sinAcceso || [];
    const vs = S.vehiculos.filter(v => !sa.includes(v.id) && s && (s.rol === 'admin' || v.id === s.vehiculo_id));
    return clone(vs.map(v => {
      const yo = 'u-' + v.id, de = l => (l || []).filter(x => x.chofer_id === yo);
      const tu = de(S.turnos).filter(t => en(t.inicio)), tc = tu.filter(t => t.fin), ma = de(S.marcas).filter(m => en(m.hora)), va = de(S.vales).filter(x => en(x.inicio) && x.fin), ca = de(S.cargas).filter(x => en(x.hora)), nv = de(S.novedades).filter(x => en(x.hora));
      const av = de(S.novedades).filter(x => en(x.revisada) && !x.respuesta_vista).length + de(S.vales).filter(x => en(x.asignado) && !x.aviso_visto).length + de(S.marcas).filter(x => en(x.asignado) && !x.aviso_visto).length;
      const tl = de(S.vales).filter(x => en(x.inicio) && new Date(x.inicio) >= corte && x.tramo_libre && !Number(x.km) && !x.recorrido_id).length + de(S.marcas).filter(x => en(x.hora) && new Date(x.hora) >= corte && !x.servicio_id && !Number(x.km)).length;
      return { usuario: yo, nombre: v.chofer_nombre, vehiculo_id: v.id, patente: v.patente, tipo: v.tipo, perfil_foto: !!v.chofer_foto, carnet: !!(v.carnet_frente && v.carnet_dorso), carnet_vence: v.carnet_vence || null, vtv: !!v.vtv_foto, vtv_vence: v.vtv_vence || null, seguro: !!v.seguro_foto, seguro_vence: v.seguro_vence || null,
        turnos: tc.length, turnos_fotos: tc.filter(t => t.foto_ini && t.foto_fin).length, turnos_check: tc.filter(t => (S.checks || []).some(c => c.turno_id === t.id)).length,
        turnos_largos: tu.filter(t => (t.fin ? new Date(t.fin) : ahora) - new Date(t.inicio) > 16 * 36e5).length,
        vales: va.length, vales_foto: va.filter(x => x.foto).length, marcas: ma.length, turnos_con_marca: tc.filter(t => ma.some(m => m.hora >= t.inicio && m.hora <= t.fin)).length,
        cargas: ca.length, cargas_ok: ca.filter(x => x.foto && x.odometro != null).length, novedades: nv.length, emergencias: nv.filter(x => x.emergencia).length, avisos_sin_leer: av, tramos_sin_km: tl };
    }));
  }
  async avisoVisto(clase, id) { const ahora = new Date().toISOString(), S = this.s;
    if (!clase || clase === 'novedad') { const n = S.novedades.find(x => x.id === id); if (n && n.revisada && !n.respuesta_vista) n.respuesta_vista = ahora; }
    else { const x = (clase === 'vale' ? S.vales : S.marcas).find(z => String(z.id) === String(id)); if (x && x.asignado && !x.aviso_visto) x.aviso_visto = ahora; }
    this._save(); this._emit(); }
  async iniciarCambio(o) {
    const S = this.s, s = await this.sesion(); if (!s || s.rol !== 'chofer') throw new Error('Solo un chofer puede cambiar de vehículo.');
    const propio = s.vehiculo_id, yo = 'u-' + propio, v = S.vehiculos.find(x => x.id === o.vehiculo_id), vp = S.vehiculos.find(x => x.id === propio);
    if (S.cambios.some(c => c.usuario_id === yo && !c.fin)) throw new Error('Ya estás usando otro vehículo. Primero volvé al tuyo.');
    if (S.turnos.some(t => t.vehiculo_id === propio && !t.fin)) throw new Error('Cerrá tu turno antes de cambiar de vehículo.');
    if (S.usos.some(u => u.vehiculo_id === propio && !u.fin)) throw new Error('Terminá el uso fuera de turno antes de cambiar de vehículo.');
    if (!v || v.activo === false) throw new Error('Ese vehículo está inactivo.');
    if (v.id === propio) throw new Error('Elegí un vehículo que no sea el tuyo.');
    const t = S.turnos.find(x => x.vehiculo_id === v.id && !x.fin); if (t) throw new Error(`Ese vehículo tiene un turno abierto (lo está usando ${t.chofer_nombre || 'otro chofer'}). Tiene que cerrarlo antes.`);
    if (S.cambios.some(c => c.vehiculo_id === v.id && !c.fin)) throw new Error('Ese vehículo ya lo está usando otro chofer.');
    S.nCambio = (S.nCambio || S.cambios.length) + 1;
    const c = { id: 'cv-' + uid(), numero: S.nCambio, usuario_id: yo, chofer_nombre: vp.chofer_nombre || '', vehiculo_propio_id: propio, patente_propia: vp.patente, vehiculo_id: v.id, patente: v.patente, vehiculo_modelo: v.modelo, titular_nombre: v.chofer_nombre || '', motivo: o.motivo || '', hasta_previsto: o.hasta_previsto || null, observaciones: o.observaciones || '', inicio: new Date().toISOString(), fin: null, editado: null };
    S.cambios.push(c); this._save(); this._emit(); return clone(c);
  }
  async terminarCambio(id, o) {
    const S = this.s, c = S.cambios.find(x => x.id === id); if (!c || c.fin) throw new Error('Este cambio de vehículo ya terminó.');
    if (S.turnos.some(t => t.vehiculo_id === c.vehiculo_id && !t.fin)) throw new Error('Cerrá el turno antes de volver a tu vehículo.');
    if (S.usos.some(u => u.vehiculo_id === c.vehiculo_id && !u.fin)) throw new Error('Terminá el uso fuera de turno antes de volver a tu vehículo.');
    Object.assign(c, o || {}, { fin: new Date().toISOString() }); this._save(); this._emit(); return clone(c);
  }
  async relevos(desde, hasta) { return clone(this.s.relevos.filter(r => (r.inicio >= desde && r.inicio < hasta) || !r.fin)); }
  async iniciarRelevo(o) {
    const S = this.s, v = S.vehiculos.find(x => x.id === o.vehiculo_id);
    if (!v || v.activo === false) throw new Error('Ese vehículo no está disponible.');
    if (S.relevos.some(r => r.vehiculo_id === o.vehiculo_id && !r.fin)) throw new Error('Ya hay un relevo en curso en ese vehículo.');
    if (normNom(o.relevante_nombre) === normNom(o.relevado_nombre)) throw new Error('El chofer que releva y el relevado tienen que ser distintos.');
    S.nRelevo = (S.nRelevo || S.relevos.length) + 1;
    const r = { id: 'rel-' + uid(), numero: S.nRelevo, patente: v.patente, vehiculo_modelo: v.modelo, inicio: new Date().toISOString(), fin: null, odo_fin: null, lat_fin: null, lng_fin: null, motivo: '', observaciones: '', editado: null, ...o, chofer_id: o.chofer_id || 'u-' + o.vehiculo_id, relevante_nombre: o.relevante_nombre.trim(), relevado_nombre: o.relevado_nombre.trim() };
    S.relevos.push(r); this._save(); this._emit(); return clone(r);
  }
  async terminarRelevo(id, o) {
    const r = this.s.relevos.find(x => x.id === id); if (!r || r.fin) throw new Error('Este relevo ya terminó.');
    if (o.odo_fin != null && r.odo_ini != null && o.odo_fin < r.odo_ini) throw new Error('El kilometraje final no puede ser menor al inicial.');
    Object.assign(r, o, { fin: new Date().toISOString() }); this._save(); this._emit(); return clone(r);
  }
  async miEstado(vid) {
    const S = this.s, h = new Date(); h.setHours(0, 0, 0, 0); const hi = h.toISOString();
    const cerr = S.turnos.filter(t => t.vehiculo_id === vid && t.fin).sort((a, b) => a.fin.localeCompare(b.fin)).pop() || null;
    const uc = S.checks.filter(c => c.vehiculo_id === vid).sort((a, b) => a.hora.localeCompare(b.hora)).pop() || null;
    const uUso = (S.usos || []).filter(u => u.vehiculo_id === vid && u.fin).sort((a, b) => a.fin.localeCompare(b.fin)).pop() || null;
    return clone({ turno: S.turnos.find(t => t.vehiculo_id === vid && !t.fin) || null, cierre: cerr, uso: S.usos.find(u => u.vehiculo_id === vid && !u.fin) || null, ultimoUso: uUso, adicional: S.adicionales.find(x => x.vehiculo_id === vid && !x.fin) || null, cambios: S.cambios.filter(c => !c.fin), respuestas: (() => { let s = null; try { s = JSON.parse(localStorage.getItem(this.ks)); } catch (e) { } const yo = s && 'u-' + s.vehiculo_id, lim = Date.now() - 30 * 864e5; const sv = id => (S.servicios || []).find(x => x.id === id) || {}; return [
      ...S.novedades.filter(n => n.chofer_id === yo && n.revisada && new Date(n.revisada) > lim).map(n => ({ clase: 'novedad', id: n.id, hora: n.hora, respondido: n.revisada, resolucion: n.resolucion || '', nota: n.nota_admin || '', titulo: n.tipo, detalle: n.descripcion || '', visto: n.respuesta_vista || null })),
      ...S.vales.filter(v => v.chofer_id === yo && v.asignado && new Date(v.asignado) > lim).map(v => ({ clase: 'vale', id: v.id, hora: v.inicio, respondido: v.asignado, resolucion: 'asignado', nota: v.nota_admin || '', titulo: v.descripcion, detalle: String(v.km || 0), visto: v.aviso_visto || null })),
      ...S.marcas.filter(m => m.chofer_id === yo && m.asignado && new Date(m.asignado) > lim).map(m => ({ clase: 'marca', id: m.id, hora: m.hora, respondido: m.asignado, resolucion: 'asignado', nota: m.nota_admin || '', titulo: sv(m.servicio_id).empresa || m.tramo || 'Servicio', detalle: m.tramo || '', visto: m.aviso_visto || null }))
    ].sort((a, b) => String(b.respondido).localeCompare(String(a.respondido))).slice(0, 40).map(avisoNorm); })(), ...elegirRelevo(S.relevos.filter(x => !x.fin && (x.vehiculo_id === vid || x.chofer_id === 'u-' + vid)), vid), vale: S.vales.find(v => v.vehiculo_id === vid && !v.fin) || null, ultimoCheck: uc,
      hoy: { vales: S.vales.filter(v => v.vehiculo_id === vid && v.inicio >= hi), cargas: S.cargas.filter(c => c.vehiculo_id === vid && c.hora >= hi), marcas: S.marcas.filter(m => m.vehiculo_id === vid && m.hora >= hi), novedades: S.novedades.filter(n => n.vehiculo_id === vid && n.hora >= hi), usos: S.usos.filter(u => u.vehiculo_id === vid && u.inicio >= hi), adicionales: S.adicionales.filter(x => x.vehiculo_id === vid && x.inicio >= hi), relevos: S.relevos.filter(x => (x.vehiculo_id === vid || x.chofer_id === 'u-' + vid) && x.inicio >= hi) } });
  }
  async valesDeTurno(id) { return clone(this.s.vales.filter(v => v.turno_id === id)); }
  async abrirTurno(o) {
    const S = this.s;
    if (S.turnos.some(t => t.vehiculo_id === o.vehiculo_id && !t.fin)) throw new Error('Ya hay un turno abierto para este vehículo.');
    if ((S.usos || []).some(u => u.vehiculo_id === o.vehiculo_id && !u.fin)) throw new Error('Terminá primero el uso fuera de turno que está en curso.');
    const uu = Math.max(-1, ...(S.usos || []).filter(u => u.vehiculo_id === o.vehiculo_id && u.fin).map(u => u.odo_fin));
    const u = S.turnos.filter(t => t.vehiculo_id === o.vehiculo_id && t.fin).sort((a, b) => a.fin.localeCompare(b.fin)).pop();
    const { check, ...resto } = o, nom = this._nombre(o.vehiculo_id);
    const t = { id: 'tur-' + uid(), inicio: new Date().toISOString(), fin: null, odo_fin: null, foto_fin: null, ...resto, chofer_nombre: nom, gap: u ? o.odo_ini - u.odo_fin : 0 };
    S.turnos.push(t);
    if (check) { const items = check.items || {}; S.checks.push({ id: 'chk-' + uid(), turno_id: t.id, vehiculo_id: o.vehiculo_id, chofer_id: o.chofer_id, chofer_nombre: nom, hora: t.inicio, turno_laboral: check.turno_laboral || '', km: o.odo_ini, km_service: check.km_service ? Number(check.km_service) : null, km_proximo_service: check.km_proximo_service ? Number(check.km_proximo_service) : null, items, no_cumple: Object.values(items).filter(x => x === false).length, observaciones: check.observaciones || '', foto: check.foto || null }); }
    S.ubic[o.vehiculo_id] = { vehiculo_id: o.vehiculo_id, lat: o.lat_ini || DEMO_CENTRO[0], lng: o.lng_ini || DEMO_CENTRO[1], velocidad: 0, precision: 10, actualizado: new Date().toISOString() };
    this._save(); this._emit(); return clone(t);
  }
  async cerrarTurno(id, o) {
    const t = this.s.turnos.find(t => t.id === id);
    if (o.odo_fin < t.odo_ini) throw new Error('El kilometraje de cierre no puede ser menor al de inicio.');
    if ((this.s.adicionales || []).some(x => x.vehiculo_id === t.vehiculo_id && !x.fin)) throw new Error('Para cerrar el turno, primero finalizá el viaje adicional en curso.');
    Object.assign(t, o); this._save(); this._emit(); return clone(t);
  }
  async iniciarVale(o) {
    if (o.tramo_libre) { const k = Number(o.km) || 0; if (k < 0 || k > 2000) throw new Error('Los km del tramo tienen que estar entre 0 y 2.000.'); o = { ...o, km: k, recorrido_id: null, tipo: 'km' }; }
    o = { ...o, empresa: String(o.empresa || '').trim().slice(0, 80) }; { const r = o.recorrido_id && this.s.recorridos.find(x => x.id === o.recorrido_id); if (r && r.empresa) o.empresa = r.empresa; }
    if (this.s.vales.some(v => v.vehiculo_id === o.vehiculo_id && !v.fin)) throw new Error('Ya hay un viaje en curso para este vehículo.');
    if ((this.s.adicionales || []).some(x => x.vehiculo_id === o.vehiculo_id && !x.fin)) throw new Error('Hay un viaje adicional en curso. Finalizalo antes de empezar otro viaje.');
    const v = { id: this.s.nVale++, inicio: new Date().toISOString(), fin: null, foto: null, chofer_id: 'u-' + o.vehiculo_id, chofer_nombre: this._nombre(o.vehiculo_id), ...o };
    this.s.vales.push(v); this._save(); this._emit(); return clone(v);
  }
  async finalizarVale(id, o) { const v = this.s.vales.find(v => v.id === id); Object.assign(v, o); this._save(); this._emit(); return clone(v); }
  async marcar(o) { const m = { id: 'mar-' + uid(), hora: new Date().toISOString(), chofer_id: 'u-' + o.vehiculo_id, chofer_nombre: this._nombre(o.vehiculo_id), ...o }; this.s.marcas.push(m); this._save(); this._emit(); return clone(m); }
  async cargar(o) { if (o.precio_litro != null) o = { ...o, importe: Math.round(o.litros * o.precio_litro * 100) / 100 }; const c = { id: 'car-' + uid(), hora: new Date().toISOString(), chofer_id: 'u-' + o.vehiculo_id, chofer_nombre: this._nombre(o.vehiculo_id), ...o }; this.s.cargas.push(c); this._save(); this._emit(); return clone(c); }
  async novedad(o) {
    const S = this.s, tu = S.turnos.find(t => t.vehiculo_id === o.vehiculo_id && !t.fin);
    const n = { id: 'nov-' + uid(), hora: new Date().toISOString(), chofer_id: 'u-' + o.vehiculo_id, chofer_nombre: this._nombre(o.vehiculo_id), turno_id: tu ? tu.id : null, revisada: null, nota_admin: '', editado: null, fotos: [], ...o };
    S.novedades.push(n); this._save(); this._emit(); return clone(n);
  }
  async frecuentes(vid) { const d = new Date(Date.now() - 45 * 864e5).toISOString(), c = {}; this.s.vales.filter(v => v.vehiculo_id === vid && v.inicio >= d && v.recorrido_id).forEach(v => c[v.recorrido_id] = (c[v.recorrido_id] || 0) + 1); return Object.entries(c).sort((a, b) => b[1] - a[1]).map(x => x[0]); }
  async misCharlas(vid) {
    const S = this.s, d = new Date(Date.now() - 60 * 864e5).toISOString();
    const charlas = S.charlas.filter(c => c.fecha >= d && c.estado !== 'cancelada' && (!c.convocados || c.convocados.includes(vid))).sort((a, b) => a.fecha.localeCompare(b.fecha));
    return clone({ charlas, asistencias: S.asistencias.filter(a => a.vehiculo_id === vid && charlas.some(c => c.id === a.charla_id)) });
  }
  async asistir(o) {
    const S = this.s, c = S.charlas.find(x => x.id === o.charla_id); if (!c) throw new Error('La charla ya no existe.');
    if (c.estado === 'cancelada') throw new Error('Esta charla fue cancelada.');
    if (c.convocados && !c.convocados.includes(o.vehiculo_id)) throw new Error('No estás convocado a esta charla.');
    const ini = new Date(c.fecha).getTime(), ahora = Date.now();
    if (ahora < ini - 36e5) throw new Error('La asistencia se registra el día de la charla, desde una hora antes del inicio.');
    if (ahora > ini + c.duracion_min * 6e4 + 6 * 36e5) throw new Error('El registro de asistencia de esta charla ya cerró. Avisale a administración.');
    if (S.asistencias.some(a => a.charla_id === o.charla_id && a.vehiculo_id === o.vehiculo_id)) throw new Error('Ya registraste tu asistencia a esta charla.');
    const a = { id: 'asi-' + uid(), hora: new Date().toISOString(), origen: 'chofer', observaciones: '', chofer_nombre: this._nombre(o.vehiculo_id), ...o };
    S.asistencias.push(a); this._save(); this._emit(); return clone(a);
  }
  async clientesAdicionales() { return [...new Set(this.s.adicionales.slice().reverse().map(x => x.cliente))]; }
  async iniciarAdicional(o) {
    const S = this.s, tu = S.turnos.find(t => t.vehiculo_id === o.vehiculo_id && !t.fin);
    if (!tu) throw new Error('Para registrar un viaje adicional tenés que tener el turno abierto.');
    if (S.vales.some(v => v.vehiculo_id === o.vehiculo_id && !v.fin)) throw new Error('Hay un viaje de Arauco en curso. Finalizalo antes de empezar el viaje adicional.');
    if (S.adicionales.some(x => x.vehiculo_id === o.vehiculo_id && !x.fin)) throw new Error('Ya hay un viaje adicional en curso.');
    if (o.odo_ini < tu.odo_ini) throw new Error(`El kilometraje (${o.odo_ini}) no puede ser menor al del inicio del turno (${tu.odo_ini}).`);
    S.nAdic = (S.nAdic || S.adicionales.length) + 1;
    const x = { id: 'adi-' + uid(), numero: S.nAdic, turno_id: tu.id, inicio: new Date().toISOString(), fin: null, odo_fin: null, fotos: [], observaciones: '', pasajeros: [], editado: null, chofer_id: 'u-' + o.vehiculo_id, chofer_nombre: this._nombre(o.vehiculo_id), ...o };
    S.adicionales.push(x); this._save(); this._emit(); return clone(x);
  }
  async finalizarAdicional(id, o) {
    const x = this.s.adicionales.find(a => a.id === id); if (!x || x.fin) throw new Error('Este viaje adicional ya está finalizado.');
    if (o.odo_fin < x.odo_ini) throw new Error('El kilometraje final no puede ser menor al inicial.');
    Object.assign(x, o, { fin: new Date().toISOString() }); this._save(); this._emit(); return clone(x);
  }
  _ultimoOdo(vid) { const S = this.s; return Math.max(-1, ...S.turnos.filter(t => t.vehiculo_id === vid && t.fin).map(t => t.odo_fin), ...S.usos.filter(u => u.vehiculo_id === vid && u.fin).map(u => u.odo_fin)); }
  async iniciarUso(o) {
    const S = this.s;
    if (S.turnos.some(t => t.vehiculo_id === o.vehiculo_id && !t.fin)) throw new Error('Hay un turno abierto en este vehículo. El uso fuera de turno se registra con el turno cerrado.');
    if (S.usos.some(u => u.vehiculo_id === o.vehiculo_id && !u.fin)) throw new Error('Ya hay un uso fuera de turno en curso.');
    const u = { id: 'uso-' + uid(), inicio: new Date().toISOString(), fin: null, odo_fin: null, fotos: [], detalle: '', editado: null, chofer_id: 'u-' + o.vehiculo_id, chofer_nombre: this._nombre(o.vehiculo_id), ...o };
    S.usos.push(u); S.ubic[o.vehiculo_id] = { vehiculo_id: o.vehiculo_id, lat: o.lat_ini || DEMO_CENTRO[0], lng: o.lng_ini || DEMO_CENTRO[1], velocidad: 0, precision: 10, actualizado: new Date().toISOString() };
    this._save(); this._emit(); return clone(u);
  }
  async terminarUso(id, o) {
    const u = this.s.usos.find(x => x.id === id); if (!u || u.fin) throw new Error('Este uso fuera de turno ya está terminado.');
    if (o.odo_fin < u.odo_ini) throw new Error('El kilometraje final no puede ser menor al inicial.');
    Object.assign(u, o, { fin: new Date().toISOString() }); this._save(); this._emit(); return clone(u);
  }
  async subirFoto(vid, blob) { return new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); }); }
  async fotoURL(path) { if (!path) return null; if (path.startsWith('demo:')) return demoFoto(path.slice(5)); return path; }
  async actualizarMisDatos(o) {
    const v = this.s.vehiculos.find(x => x.id === o.vehiculo_id); if (!v) throw new Error('Vehículo inexistente.');
    if (o.foto) v.chofer_foto = o.foto; if (o.frente) v.carnet_frente = o.frente; if (o.dorso) v.carnet_dorso = o.dorso; if (o.vence) v.carnet_vence = o.vence;
    if (o.frente || o.dorso || o.vence) v.carnet_actualizado = new Date().toISOString();
    const ahora = new Date().toISOString();
    if (o.vtv_foto) v.vtv_foto = o.vtv_foto; if (o.vtv_vence) v.vtv_vence = o.vtv_vence; if (o.vtv_foto || o.vtv_vence) v.vtv_actualizado = ahora;
    if (o.seguro_foto) v.seguro_foto = o.seguro_foto; if (o.seguro_compania) v.seguro_compania = o.seguro_compania; if (o.seguro_vence) v.seguro_vence = o.seguro_vence;
    if (o.seguro_foto || o.seguro_vence || o.seguro_compania) v.seguro_actualizado = ahora;
    this._save(); this._emit(); return clone(v);
  }
  async registrarDispositivo() { return 'demo-token'; }
  async reportarUbicacion() { }
  async ubicaciones() { return clone(Object.values(this.s.ubic)); }
  async posiciones(vid, desde, hasta) {
    const p = (this.s.pos[vid] || []).filter(x => x.hora >= desde && x.hora <= hasta);
    if (p.length > 1) return clone(p);
    // Recorrido simulado para viajes viejos del modo demo
    const a = new Date(desde).getTime(), b = new Date(hasta).getTime(), n = Math.max(6, Math.min(40, Math.round((b - a) / 120000)));
    let h = 0; for (const c of vid + desde) h = (h * 31 + c.charCodeAt(0)) | 0;
    const rnd = () => { h = (h * 1103515245 + 12345) | 0; return ((h >>> 8) & 0xffff) / 65536; };
    let lat = DEMO_CENTRO[0] + (rnd() - .5) * .06, lng = DEMO_CENTRO[1] + (rnd() - .5) * .06; const dl = (rnd() - .5) * .006, dg = (rnd() - .5) * .006; const out = [];
    for (let i = 0; i < n; i++) { lat += dl + (rnd() - .5) * .002; lng += dg + (rnd() - .5) * .002; out.push({ lat, lng, velocidad: 40 + Math.round(rnd() * 40), hora: new Date(a + (b - a) * i / (n - 1)).toISOString() }); }
    return out;
  }
  onUbicacion(cb) { this.cbU.push(cb); }
  onCambios(cb) { this.cbC.push(cb); }
  // ---------- radio (demo: solo en este navegador) ----------
  _radio() { const r = this.s.radio = this.s.radio || { canal: { id: 'gt-flota', nombre: 'GT Flota', hablando_id: null, hablando_nombre: null, hablando_patente: null, desde: null }, mensajes: [], audio: {} }; Object.defineProperty(r, 'cb', { get: () => this._rcb, set: f => { this._rcb = f; }, configurable: true, enumerable: false }); return r; }
  _radioGuardar() { const r = this.s.radio; r.mensajes = r.mensajes.slice(0, 30); Object.keys(r.audio).forEach(k => { if (!r.mensajes.some(m => m.id === k)) delete r.audio[k]; }); this._save(); }
  async _yo() { const p = await this.perfil(); if (!p) throw new Error('No tenés acceso a la radio.'); if (p.rol === 'admin') return { id: p.id, nombre: p.nombre, patente: '' }; return { id: p.id, nombre: this._nombre(p.vehiculo_id), patente: (this.s.vehiculos.find(v => v.id === p.vehiculo_id) || {}).patente }; }
  async radioEstado() { const R = this._radio(), p = await this.perfil(); return clone({ canal: R.canal, mensajes: R.mensajes.slice(0, p && p.rol === 'admin' ? 50 : 2) }); }
  async radioAudioPermitido(id) { const p = await this.perfil(); return (p && p.rol === 'admin') || this._radio().mensajes.slice(0, 2).some(m => m.id === id); }
  async radioTomar() {
    const R = this._radio(), yo = await this._yo(), c = R.canal;
    if (!c.hablando_id || c.hablando_id === yo.id || Date.now() - new Date(c.desde) > 75000) { Object.assign(c, { hablando_id: yo.id, hablando_nombre: yo.nombre, hablando_patente: yo.patente, desde: new Date().toISOString() }); R.cb && R.cb('canal', clone(c)); }
    return clone(c);
  }
  async radioSoltar() { const R = this._radio(), yo = await this._yo(); if (R.canal.hablando_id === yo.id) { Object.assign(R.canal, { hablando_id: null, hablando_nombre: null, hablando_patente: null, desde: null }); R.cb && R.cb('canal', clone(R.canal)); } }
  async radioEnviar(datos, mime, duracion) {
    const R = this._radio(), yo = await this._yo();
    if (R.canal.hablando_id !== yo.id) throw new Error('El canal no está tomado por vos.');
    const m = { id: 'rm-' + uid(), canal: 'gt-flota', autor_id: yo.id, autor_nombre: yo.nombre, patente: yo.patente || '', duracion, mime, creado: new Date().toISOString() };
    R.mensajes.unshift(m); R.audio[m.id] = datos; this._radioGuardar();
    Object.assign(R.canal, { hablando_id: null, hablando_nombre: null, hablando_patente: null, desde: null });
    R.cb && (R.cb('canal', clone(R.canal)), R.cb('mensaje', clone(m)));
    return m.id;
  }
  async radioAudio(id) { return (await this.radioAudioPermitido(id)) ? this._radio().audio[id] || null : null; }
  radioSuscribir(cb) { this._radio().cb = cb; setTimeout(() => cb('conexion', 'SUBSCRIBED'), 0); }
  radioDetener() { this._radio().cb = null; }
  // Para probar: simula que otro chofer habla y manda un mensaje
  _radioSimular(nombre, patente, datos, mime, duracion) {
    const R = this._radio(), m = { id: 'rm-' + uid(), canal: 'gt-flota', autor_id: 'otro-' + uid(), autor_nombre: nombre, patente, duracion, mime, creado: new Date().toISOString() };
    R.mensajes.unshift(m); R.audio[m.id] = datos; this._radioGuardar(); R.cb && R.cb('mensaje', clone(m)); return m.id;
  }
  async revisar(clave) { if (!this.s.revisadas.includes(clave)) this.s.revisadas.push(clave); this._save(); }
  async choferes() { const sa = this.s.sinAcceso || []; return this.s.vehiculos.filter(v => !sa.includes(v.id)).map(v => ({ id: 'u-' + v.id, rol: 'chofer', nombre: v.chofer_nombre, vehiculo_id: v.id })); }
  async guardar(tabla, o) {
    const arr = this.s[tabla === 'cambios_vehiculo' ? 'cambios' : tabla];
    if (tabla === 'vehiculos' && arr.some(v => v.id !== o.id && normPat(v.patente) === normPat(o.patente))) throw new Error('Ya existe un vehículo con esa patente.');
    if (o.id != null) { const x = arr.find(x => String(x.id) === String(o.id)); if (!x) throw new Error('No se pudo guardar (ya no existe).'); const soloRevision = tabla === 'novedades' && Object.keys(o).every(k => ['id', 'revisada', 'nota_admin', 'resolucion'].includes(k));
      if (tabla === 'novedades' && ['revisada', 'nota_admin', 'resolucion'].some(k => k in o && o[k] !== x[k])) o.respuesta_vista = null;
      if ((tabla === 'vales' || tabla === 'marcas') && ['asignado', 'nota_admin'].some(k => k in o && o[k] !== x[k])) o.aviso_visto = null;
      // Mismas reglas que el servidor: el vale toma la empresa del recorrido; un recorrido que recibe km o empresa se los pasa a sus vales
      if (tabla === 'vales' && o.recorrido_id && o.recorrido_id !== x.recorrido_id) { const r = this.s.recorridos.find(z => z.id === o.recorrido_id); if (r && r.empresa) o.empresa = r.empresa; }
      if (tabla === 'recorridos') { const vs = this.s.vales.filter(v => v.recorrido_id === x.id); if (!Number(x.km) && Number(o.km) > 0) vs.filter(v => !Number(v.km)).forEach(v => v.km = Number(o.km)); if (!x.empresa && o.empresa) vs.filter(v => !v.empresa).forEach(v => v.empresa = o.empresa); }
      Object.assign(x, o, ['turnos', 'vales', 'cargas', 'marcas', 'checks', 'novedades', 'usos', 'adicionales', 'relevos', 'cambios_vehiculo'].includes(tabla) && !soloRevision ? { editado: new Date().toISOString() } : {}); o = x; }
    else {
      o = { ...o, id: tabla.slice(0, 3) + '-' + uid() };
      if (tabla === 'cambios_vehiculo') { const S = this.s, vp = S.vehiculos.find(x => x.id === o.vehiculo_propio_id) || {}, v = S.vehiculos.find(x => x.id === o.vehiculo_id) || {}; if (!o.fin && S.cambios.some(c => !c.fin && (c.vehiculo_id === o.vehiculo_id || c.vehiculo_propio_id === o.vehiculo_propio_id))) throw new Error('Ese chofer o ese vehículo ya tiene un cambio en curso.'); S.nCambio = (S.nCambio || arr.length) + 1; o = { numero: S.nCambio, usuario_id: 'u-' + vp.id, chofer_nombre: vp.chofer_nombre || '', patente_propia: vp.patente, patente: v.patente, vehiculo_modelo: v.modelo, titular_nombre: v.chofer_nombre || '', motivo: '', observaciones: '', hasta_previsto: null, fin: null, editado: null, ...o }; }
      if (tabla === 'relevos') { this.s.nRelevo = (this.s.nRelevo || arr.length) + 1; const v = this.s.vehiculos.find(x => x.id === o.vehiculo_id) || {}; o = { numero: this.s.nRelevo, patente: v.patente, vehiculo_modelo: v.modelo, fin: null, motivo: '', observaciones: '', editado: null, ...o }; }
      if (tabla === 'charlas') { this.s.nCharla = (this.s.nCharla || arr.length) + 1; o = { numero: this.s.nCharla, estado: 'programada', fotos: [], notas: '', descripcion: '', convocados: null, creado: new Date().toISOString(), editado: null, ...o }; }
      if (tabla === 'asistencias') { if (arr.some(a => a.charla_id === o.charla_id && a.vehiculo_id === o.vehiculo_id)) throw new Error('Ese chofer ya tiene la asistencia registrada.'); o = { hora: new Date().toISOString(), origen: 'admin', observaciones: '', chofer_nombre: this._nombre(o.vehiculo_id), ...o }; }
      arr.push(o);
    }
    if (tabla === 'turnos') this._gaps(o.vehiculo_id);
    this._save(); this._emit(); return clone(o);
  }
  _gaps(vid) { const ts = this.s.turnos.filter(t => t.vehiculo_id === vid).sort((a, b) => a.inicio.localeCompare(b.inicio)); ts.forEach((t, i) => { const p = ts[i - 1]; t.gap = p && p.odo_fin != null ? Math.max(0, t.odo_ini - p.odo_fin) : 0; }); }
  async borrar(tabla, id) {
    const S = this.s, arr = S[tabla === 'cambios_vehiculo' ? 'cambios' : tabla], i = arr.findIndex(x => String(x.id) === String(id)); if (i < 0) throw new Error('Ya no existe.');
    if (tabla === 'vehiculos' && ['turnos', 'vales', 'cargas', 'marcas', 'novedades', 'usos', 'adicionales', 'asistencias', 'relevos', 'cambios'].some(t => (S[t] || []).some(x => x.vehiculo_id === id || x.vehiculo_propio_id === id))) throw new Error('No se puede eliminar porque tiene registros asociados (turnos, vales o cargas). Desactivalo en su lugar.');
    const [x] = arr.splice(i, 1);
    if (tabla === 'charlas') S.asistencias = S.asistencias.filter(a => a.charla_id !== id);
    if (tabla === 'turnos') { S.checks = S.checks.filter(c => c.turno_id !== id); S.novedades.forEach(n => { if (n.turno_id === id) n.turno_id = null; }); (S.adicionales || []).forEach(n => { if (n.turno_id === id) n.turno_id = null; }); S.vales.forEach(v => { if (v.turno_id === id) v.turno_id = null; }); this._gaps(x.vehiculo_id); }
    this._save(); this._emit();
  }
  async borrarChofer(vid) { const v = this.s.vehiculos.find(v => v.id === vid); if (v) v.chofer_nombre = ''; (this.s.sinAcceso = this.s.sinAcceso || []).push(vid); this._save();
  }
  async guardarTarifa(t) {
    if (this.s.tarifas.some(x => x.desde === t.desde)) throw new Error('Ya existe una tarifa con esa fecha de vigencia.');
    const n = { ...t, id: 'tar-' + uid() }; this.s.tarifas.push(n); this.s.tarifas.sort((a, b) => a.desde.localeCompare(b.desde)); this._save(); return clone(n);
  }
  async guardarConfig(clave, valor) { this.s.config[clave] = valor; this._save(); }
  async crearAccesoChofer(veh) { const sa = this.s.sinAcceso || []; if (!sa.includes(veh.id)) throw new Error('Ese vehículo ya tiene un acceso de chofer. Usá "Cambiar PIN".'); this.s.sinAcceso = sa.filter(x => x !== veh.id); this._save(); }
  async cambiarPin() { /* En el modo demo todos los PIN son 1234 */ }
}
