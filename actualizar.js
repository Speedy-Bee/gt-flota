/* GT Flota · actualizaciones dentro de la app (solo en el APK)
   Cada vez que se abre la app (y cada 30 min si queda abierta) busca en GitHub Pages si hay algo nuevo:
   - Web nueva: se baja sola; aparece "Actualización lista · Aplicar". Si no se toca, queda aplicada al reabrir la app.
   - App nueva (APK): aparece "Nueva versión · Actualizar": la baja y abre el instalador de Android.
   También se puede buscar a mano con "Buscar actualizaciones" (en el ingreso y al pie de la pantalla del chofer). */
(function () {
  const G = window.GT;
  if (!G || typeof G.buscarActualizacion !== 'function') return;
  let ultima = 0, barra = null, avisado = '';

  function aviso(t) { if (typeof toast === 'function') toast(t, 4500); }
  function cerrar() { if (barra) { barra.remove(); barra = null; } }
  function mostrar(html, clase) {
    cerrar();
    barra = document.createElement('div'); barra.id = 'gtAct'; barra.className = clase || '';
    barra.innerHTML = html; document.body.appendChild(barra);
    const x = barra.querySelector('[data-cerrar]'); if (x) x.onclick = cerrar;
    return barra;
  }

  window.gtActualizacion = r => {
    ultima = Date.now();
    if (r.error) { if (r.manual) aviso('No se pudo buscar actualizaciones (' + r.error + '). Revisá la conexión.'); return; }
    if (r.apkNueva) {
      if (!r.manual && avisado === 'apk' + r.apkNueva && !barra) return;   // ya se avisó y se cerró
      avisado = 'apk' + r.apkNueva;
      const b = mostrar(`<div class="ga-txt"><b>Nueva versión de GT Flota: ${r.apkNueva}</b>${r.notas ? `<span>${esc(r.notas)}</span>` : ''}</div>
        <button class="ga-btn" id="gaInstalar">Actualizar</button><button class="ga-x" data-cerrar aria-label="Cerrar">×</button>`);
      b.querySelector('#gaInstalar').onclick = () => { b.querySelector('#gaInstalar').disabled = true; b.querySelector('#gaInstalar').textContent = 'Descargando…'; G.instalarApp(); };
      return;
    }
    if (r.webLista) {
      if (!r.manual && avisado === 'web' + r.webLista && !barra) return;
      avisado = 'web' + r.webLista;
      const b = mostrar(`<div class="ga-txt"><b>Actualización lista (${r.webLista})</b><span>${r.notasWeb ? esc(r.notasWeb) : 'Tocá Aplicar; tarda un segundo.'}</span></div>
        <button class="ga-btn" id="gaAplicar">Aplicar</button><button class="ga-x" data-cerrar aria-label="Cerrar">×</button>`);
      b.querySelector('#gaAplicar').onclick = () => G.aplicarWeb();
      return;
    }
    if (r.manual) aviso('Tenés la última versión de GT Flota (' + (G.version() || '') + ').');
  };
  window.gtActualizacionProgreso = p => { const b = document.getElementById('gaInstalar'); if (b) b.textContent = 'Descargando… ' + p + '%'; };
  window.gtActualizacionPermiso = () => {
    const b = document.getElementById('gaInstalar'); if (b) b.textContent = 'Esperando permiso…';
    aviso('La primera vez Android pide permiso: activá "Permitir desde esta fuente" y volvé a la app.');
  };
  window.gtActualizacionInstalando = () => { const b = document.getElementById('gaInstalar'); if (b) { b.disabled = false; b.textContent = 'Instalar'; b.onclick = () => G.instalarApp(); } };
  window.gtActualizacionError = m => { aviso(m); const b = document.getElementById('gaInstalar'); if (b) { b.disabled = false; b.textContent = 'Reintentar'; } };

  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

  window.GTAct = {
    buscar(manual) { if (manual) aviso('Buscando actualizaciones…'); G.buscarActualizacion(!!manual); },
    // enlace para poner al pie de las pantallas
    enlace() { return ` · <a href="#" class="lnk-act" onclick="GTAct.buscar(true);return false">Buscar actualizaciones</a>`; },
  };
  setTimeout(() => GTAct.buscar(false), 2500);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - ultima > 30 * 60000) GTAct.buscar(false); });
})();
