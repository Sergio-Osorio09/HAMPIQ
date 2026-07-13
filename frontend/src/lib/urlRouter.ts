import { useStore, type PScreen } from '@/store/useStore'

/**
 * Routing por URL sin dependencias: sincroniza la navegación por estado del
 * store (screen/pscreen/authMode) con la History API del navegador.
 *
 * - El store cambia → pushState a la ruta equivalente (deep-link compartible).
 * - Atrás/adelante (popstate) → se aplica la ruta al store.
 * - Recargar conserva la pantalla: App aplica la ruta inicial tras restaurar
 *   la sesión (cookie), con guardas por rol.
 *
 * Rutas: `/` landing · `/auth` login · `/auth/registro` · `/auth/recuperar`
 * · `/emergencia` · `/app/<pantalla>` (p. ej. /app/history, /app/admin-tokens).
 */

const ROLE_HOME: Record<string, PScreen> = { paciente: 'dashboard', medico: 'med-home', admin: 'admin' }

const ROLE_SCREENS: Record<string, PScreen[]> = {
  paciente: ['dashboard', 'history', 'share', 'medicines', 'card', 'audit', 'profile'],
  medico: ['med-home', 'doctor', 'med-patients', 'audit-med', 'med-rx'],
  admin: ['admin', 'admin-audit', 'admin-tokens', 'admin-users'],
}

const TITLES: Record<string, string> = {
  dashboard: 'Inicio', history: 'Mi historial', share: 'Compartir acceso', medicines: 'Buscar medicina',
  card: 'Tarjeta de emergencia', audit: 'Auditoría de accesos', profile: 'Mi perfil',
  'med-home': 'Inicio', doctor: 'Acceso por token', 'med-patients': 'Mis pacientes',
  'audit-med': 'Mis consultas', 'med-rx': 'Recetas emitidas',
  admin: 'Panel general', 'admin-audit': 'Auditoría global', 'admin-tokens': 'Tokens', 'admin-users': 'Usuarios',
}

type NavSlice = { screen: string; pscreen: PScreen; authMode: string }

/** Ruta canónica para el estado de navegación actual. */
export function pathFor(st: NavSlice): string {
  switch (st.screen) {
    case 'auth':
      return st.authMode === 'register' ? '/auth/registro' : st.authMode === 'forgot' ? '/auth/recuperar' : '/auth'
    case 'emergency':
      return '/emergencia'
    case 'app':
      return `/app/${st.pscreen}`
    default:
      return '/'
  }
}

function titleFor(st: NavSlice): string {
  if (st.screen === 'app') return `Hampiq — ${TITLES[st.pscreen] || 'Panel'}`
  if (st.screen === 'emergency') return 'Hampiq — Emergencia'
  if (st.screen === 'auth') return st.authMode === 'register' ? 'Hampiq — Crear cuenta' : st.authMode === 'forgot' ? 'Hampiq — Recuperar contraseña' : 'Hampiq — Iniciar sesión'
  return 'Hampiq — Historial Médico Nacional'
}

/** Aplica una ruta al store (solo estado; el manejo del history es de initUrlRouter). */
export function applyPath(path: string): void {
  const st = useStore.getState()
  if (path === '/auth' || path === '/auth/') {
    useStore.setState({ screen: 'auth', authMode: 'login' })
    return
  }
  if (path === '/auth/registro') {
    st.goRegister()
    return
  }
  if (path === '/auth/recuperar') {
    st.goForgot()
    useStore.setState({ screen: 'auth' })
    return
  }
  if (path === '/emergencia' || path === '/emergencia/') {
    // goEmergency limpia los datos del paciente anterior: al navegar por el
    // historial del navegador no deben reaparecer vitales ya cerrados.
    st.goEmergency()
    return
  }
  if (path.startsWith('/app/') || path === '/app') {
    if (!st.session) {
      // Deep-link a una pantalla interna sin sesión → primero iniciar sesión.
      useStore.setState({ screen: 'auth', authMode: 'login' })
      return
    }
    const wanted = path.replace(/^\/app\/?/, '') as PScreen
    const allowed = ROLE_SCREENS[st.session.role] || ROLE_SCREENS.paciente
    const pscreen = allowed.includes(wanted) ? wanted : ROLE_HOME[st.session.role] || 'dashboard'
    useStore.setState({ screen: 'app', pscreen })
    return
  }
  useStore.setState({ screen: 'landing' })
}

/**
 * Arranca la sincronización. Llamar UNA vez, tras intentar restaurar la sesión
 * (así la ruta inicial se resuelve con el rol ya conocido).
 *
 * `applyInitialPath` (default true): aplica al store la ruta de la URL al
 * arrancar (deep-link / recarga). Se pasa `false` cuando el estado ya fue
 * fijado por otra vía —p. ej. el deep-link `?emg=` que abre Emergencia—: en ese
 * caso solo se sincroniza la URL a partir del estado actual.
 *
 * Devuelve la función de limpieza.
 */
export function initUrlRouter({ applyInitialPath = true }: { applyInitialPath?: boolean } = {}): () => void {
  let applying = false

  const current = (): NavSlice => {
    const s = useStore.getState()
    return { screen: s.screen, pscreen: s.pscreen, authMode: s.authMode }
  }

  if (applyInitialPath) {
    // Aplica lo que pida la URL; luego normaliza sin crear entrada nueva.
    applying = true
    applyPath(window.location.pathname)
    applying = false
  }
  window.history.replaceState(null, '', pathFor(current()))
  document.title = titleFor(current())

  const unsub = useStore.subscribe((s, prev) => {
    if (s.screen === prev.screen && s.pscreen === prev.pscreen && s.authMode === prev.authMode) return
    const slice = { screen: s.screen, pscreen: s.pscreen, authMode: s.authMode }
    document.title = titleFor(slice)
    if (applying) return // el cambio vino de popstate: la URL ya es la correcta
    const path = pathFor(slice)
    if (window.location.pathname !== path) window.history.pushState(null, '', path)
  })

  const onPop = () => {
    applying = true
    applyPath(window.location.pathname)
    applying = false
    // Si la ruta pedida no era válida (p. ej. pantalla de otro rol), corrige la
    // URL sin ensuciar el historial.
    const canonical = pathFor(current())
    if (window.location.pathname !== canonical) window.history.replaceState(null, '', canonical)
    document.title = titleFor(current())
  }
  window.addEventListener('popstate', onPop)

  return () => {
    unsub()
    window.removeEventListener('popstate', onPop)
  }
}
