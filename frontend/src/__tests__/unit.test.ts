import { describe, it, expect } from 'vitest'
import { s } from '@/lib/style'
import { buyUrl } from '@/lib/pharmacy'
import { computeLiveTokens } from '@/store/selectors'
import { pathFor, applyPath } from '@/lib/urlRouter'
import { useStore, type Account } from '@/store/useStore'
import type { Token } from '@/services/seed'

describe('s() — parser de estilos del prototipo', () => {
  it('convierte string CSS a objeto camelCase', () => {
    expect(s('color:red;font-size:12px;border-radius:8px')).toEqual({
      color: 'red',
      fontSize: '12px',
      borderRadius: '8px',
    })
  })
})

describe('buyUrl() — enlaces de compra', () => {
  it('Inkafarma usa su buscador directo', () => {
    expect(buyUrl('Inkafarma', 'apronax')).toBe('https://inkafarma.pe/buscador?keyword=apronax')
  })
  it('Mifarma usa su buscador directo', () => {
    expect(buyUrl('Mifarma', 'apronax')).toBe('https://www.mifarma.com.pe/buscador?keyword=apronax')
  })
  it('farmacia sin buscador confirmado cae a Google', () => {
    expect(buyUrl('Boticas BTL', 'apronax')).toContain('google.com/search')
  })
})

describe('computeLiveTokens() — estado en vivo del token', () => {
  const base = (over: Partial<Token>): Token => ({
    code: 'HMPQ-AAAA-BBBB', createdAt: 0, expiresAt: 0, durationMin: 30,
    uses: 3, usesLeft: 2, status: 'activa', medico: '—', ...over,
  })
  const now = 1_000_000

  it('vigente con usos -> activa', () => {
    const [t] = computeLiveTokens([base({ expiresAt: now + 600000 })], now)
    expect(t.isActiva).toBe(true)
    expect(t.statusLabel).toBe('activa')
  })
  it('vencido -> expirada', () => {
    const [t] = computeLiveTokens([base({ expiresAt: now - 1 })], now)
    expect(t.isActiva).toBe(false)
    expect(t.statusLabel).toBe('expirada')
  })
  it('sin usos -> agotada', () => {
    const [t] = computeLiveTokens([base({ expiresAt: now + 600000, usesLeft: 0 })], now)
    expect(t.statusLabel).toBe('agotada')
  })
})

describe('routing por URL — pathFor()', () => {
  it('mapea cada pantalla a su ruta', () => {
    expect(pathFor({ screen: 'landing', pscreen: 'dashboard', authMode: 'login' })).toBe('/')
    expect(pathFor({ screen: 'auth', pscreen: 'dashboard', authMode: 'login' })).toBe('/auth')
    expect(pathFor({ screen: 'auth', pscreen: 'dashboard', authMode: 'register' })).toBe('/auth/registro')
    expect(pathFor({ screen: 'auth', pscreen: 'dashboard', authMode: 'forgot' })).toBe('/auth/recuperar')
    expect(pathFor({ screen: 'emergency', pscreen: 'dashboard', authMode: 'login' })).toBe('/emergencia')
    expect(pathFor({ screen: 'app', pscreen: 'history', authMode: 'login' })).toBe('/app/history')
    expect(pathFor({ screen: 'app', pscreen: 'admin-tokens', authMode: 'login' })).toBe('/app/admin-tokens')
  })
})

describe('routing por URL — applyPath() con guardas por rol', () => {
  const admin: Account = { dni: '10000001', role: 'admin', nombres: 'A', apellidos: 'B' }
  const paciente: Account = { dni: '45872136', role: 'paciente', nombres: 'J', apellidos: 'P' }

  it('deep-link a pantalla del propio rol la abre', () => {
    useStore.setState({ session: admin, screen: 'app', pscreen: 'admin' })
    applyPath('/app/admin-tokens')
    expect(useStore.getState().screen).toBe('app')
    expect(useStore.getState().pscreen).toBe('admin-tokens')
  })

  it('pantalla de OTRO rol cae al inicio del rol (guarda)', () => {
    useStore.setState({ session: paciente, screen: 'app', pscreen: 'dashboard' })
    applyPath('/app/admin-tokens') // pantalla de admin, usuario paciente
    expect(useStore.getState().pscreen).toBe('dashboard')
  })

  it('deep-link interno sin sesión manda a login', () => {
    useStore.setState({ session: null, screen: 'landing' })
    applyPath('/app/history')
    expect(useStore.getState().screen).toBe('auth')
    expect(useStore.getState().authMode).toBe('login')
  })

  it('ruta de registro activa el modo register', () => {
    useStore.setState({ session: null, screen: 'landing', authMode: 'login' })
    applyPath('/auth/registro')
    expect(useStore.getState().screen).toBe('auth')
    expect(useStore.getState().authMode).toBe('register')
  })
})
