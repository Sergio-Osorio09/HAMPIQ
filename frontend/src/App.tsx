import { useEffect, useRef } from 'react'
import { initUrlRouter } from '@/lib/urlRouter'
import { useStore } from '@/store/useStore'
import { Landing } from '@/pages/Landing'
import { Auth } from '@/pages/Auth'
import { Emergency } from '@/pages/Emergency'
import { AppShell } from '@/pages/AppShell'
import { Toast } from '@/components/Toast'

export default function App() {
  const screen = useStore((st) => st.screen)
  const tick = useStore((st) => st.tick)
  const restore = useStore((st) => st.restore)
  const emergencyFromCode = useStore((st) => st.emergencyFromCode)

  // Drive the live countdowns (token TTL, doctor grant) — mirrors the
  // prototype's 1-second forceUpdate loop.
  useEffect(() => {
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [tick])

  // Al abrir con `?emg=CODE` (QR de la tarjeta de emergencia escaneado), se va
  // directo a la pantalla de Emergencia con el código; si no, se restaura la sesión.
  // El ref garantiza que corra UNA sola vez (el doble-efecto de StrictMode en dev,
  // tras limpiar la URL, si no volvería a llamar a restore() y pisaría la emergencia).
  const startedRef = useRef(false)
  const routerDisposeRef = useRef<(() => void) | undefined>(undefined)
  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    const params = new URLSearchParams(window.location.search)
    const emgCode = params.get('emg')
    if (emgCode) {
      // Limpia la URL para no dejar el código en la barra de direcciones.
      window.history.replaceState(null, '', window.location.pathname)
      emergencyFromCode(emgCode)
      // El estado ya quedó en Emergencia: el router solo sincroniza la URL.
      routerDisposeRef.current = initUrlRouter({ applyInitialPath: false })
      return
    }
    // Arranca el router SÓLO tras restaurar la sesión, para que un deep-link a
    // `/app/<pantalla>` se resuelva con el rol ya conocido (guardas por rol).
    void restore().finally(() => {
      routerDisposeRef.current = initUrlRouter()
    })
  }, [restore, emergencyFromCode])

  useEffect(() => () => { routerDisposeRef.current?.() }, [])

  return (
    <>
      {screen === 'landing' && <Landing />}
      {screen === 'auth' && <Auth />}
      {screen === 'emergency' && <Emergency />}
      {screen === 'app' && <AppShell />}
      <Toast />
    </>
  )
}
