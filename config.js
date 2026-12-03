// GT Flota 1.2.5 · Configuración del servidor (Supabase · proyecto gt-flota)
// La clave "anon" es pública: está pensada para ir dentro de la app. La seguridad la dan las políticas de la base.
window.GT_CONFIG = {
  supabaseUrl: 'https://rcytkpuazjusraqfljbp.supabase.co',
  supabaseAnonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJjeXRrcHVhemp1c3JhcWZsamJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwNjE5NDUsImV4cCI6MjExMTYzNzk0NX0.fasSpTdcu9RQABRZUKjAjHH1aD7DTUngZay285APCwM',
  version: '1.2.5',
  // Fondo del mapa. Vacío = OpenStreetMap. Para usar otro proveedor (por ejemplo CARTO con su clave gratuita):
  // mapa: { url: 'https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=TU_CLAVE', atribucion: '© OpenStreetMap © CARTO' }
  mapa: {}
};
