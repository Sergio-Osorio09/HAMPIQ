// @vitest-environment jsdom
/**
 * Pruebas de componentes con React Testing Library.
 * El entorno jsdom se activa solo en este archivo (docblock de arriba): las
 * pruebas unitarias puras siguen corriendo en node.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { Toggle } from '@/components/Toggle'
import { Toast } from '@/components/Toast'
import { Sidebar } from '@/components/Sidebar'
import { Auth } from '@/pages/Auth'
import { useModalA11y } from '@/lib/useModalA11y'
import { useStore, type Account } from '@/store/useStore'

afterEach(cleanup)

// jsdom no implementa matchMedia (lo usa useIsMobile): stub estable para las pruebas.
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: (query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  }),
})

const medico: Account = { dni: '40221785', role: 'medico', nombres: 'Ana María', apellidos: 'Flores Ríos', extra: 'CMP 58213' }

describe('Toggle', () => {
  it('refleja el estado y notifica el clic', async () => {
    const onClick = vi.fn()
    render(<Toggle on={false} onClick={onClick} testId="t" />)
    const btn = screen.getByTestId('t')
    expect(btn.style.background).toBe('rgb(205, 215, 214)') // apagado (gris)
    await userEvent.click(btn)
    expect(onClick).toHaveBeenCalledTimes(1)
    cleanup()
    render(<Toggle on={true} onClick={onClick} testId="t2" />)
    expect(screen.getByTestId('t2').style.background).toBe('rgb(13, 125, 116)') // encendido (teal)
  })
})

describe('Toast', () => {
  it('no renderiza nada sin mensaje y muestra el mensaje del store', () => {
    useStore.setState({ toast: null })
    const primero = render(<Toast />)
    expect(primero.container.innerHTML).toBe('')
    primero.unmount()
    useStore.setState({ toast: { msg: 'Token generado', bg: '#0d7d74', icon: '✓' } })
    render(<Toast />)
    expect(screen.getByTestId('toast').textContent).toContain('Token generado')
    useStore.setState({ toast: null })
  })
})

describe('Sidebar', () => {
  it('muestra la navegación del rol y navega cerrando el drawer', async () => {
    useStore.setState({ session: medico, screen: 'app', pscreen: 'med-home' })
    const onNavigate = vi.fn()
    render(<Sidebar variant="drawer" open onNavigate={onNavigate} />)
    // Ítems del médico presentes; los de paciente/admin no.
    expect(screen.getByTestId('nav-med-patients')).toBeTruthy()
    expect(screen.queryByTestId('nav-dashboard')).toBeNull()
    expect(screen.queryByTestId('nav-admin-tokens')).toBeNull()
    expect(screen.getByTestId('sidebar-username').textContent).toBe('Ana María Flores Ríos')
    // Navegar actualiza el store y cierra el drawer (onNavigate).
    await userEvent.click(screen.getByTestId('nav-med-patients'))
    expect(useStore.getState().pscreen).toBe('med-patients')
    expect(onNavigate).toHaveBeenCalled()
  })
})

describe('Auth — cambio de modos', () => {
  it('desde el login se llega a recuperar contraseña y a registro', async () => {
    useStore.setState({ session: null, screen: 'auth', authMode: 'login' })
    render(<Auth />)
    expect(screen.getByTestId('login-submit')).toBeTruthy()
    await userEvent.click(screen.getByTestId('login-forgot'))
    expect(useStore.getState().authMode).toBe('forgot')
    expect(screen.getByTestId('forgot-screen')).toBeTruthy()
    // volver al login y pasar a registro
    await userEvent.click(screen.getByTestId('forgot-back'))
    expect(screen.getByTestId('login-submit')).toBeTruthy()
    await userEvent.click(screen.getByText('Crea una'))
    expect(useStore.getState().authMode).toBe('register')
    expect(screen.getByTestId('reg-dni')).toBeTruthy()
    useStore.setState({ screen: 'landing', authMode: 'login' })
  })
})

describe('useModalA11y', () => {
  function Demo({ open, onClose }: { open: boolean; onClose: () => void }) {
    const ref = useModalA11y(open, onClose)
    if (!open) return null
    return (
      <div ref={ref} role="dialog" aria-modal="true" aria-label="demo">
        <button>uno</button>
        <input placeholder="campo" />
        <button>dos</button>
      </div>
    )
  }

  it('mueve el foco al diálogo y Escape cierra', async () => {
    const onClose = vi.fn()
    render(<Demo open onClose={onClose} />)
    const dialog = screen.getByRole('dialog')
    expect(dialog.contains(document.activeElement)).toBe(true)
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('atrapa el foco: Tab desde el último cicla al primero y Shift+Tab al revés', async () => {
    render(<Demo open onClose={() => {}} />)
    const botones = screen.getAllByRole('button')
    const primero = botones[0]
    const ultimo = botones[botones.length - 1]
    ultimo.focus()
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe(primero)
    primero.focus()
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(ultimo)
  })
})
