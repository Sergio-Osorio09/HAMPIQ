import { useEffect, useRef } from 'react'

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * Accesibilidad de modales: mientras `enabled` es true, mueve el foco dentro
 * del diálogo, lo atrapa (Tab/Shift+Tab ciclan sin salir), cierra con Escape y
 * al desmontar devuelve el foco al elemento que abrió el modal.
 *
 * Uso: `const ref = useModalA11y(open, onClose)` y colocar `ref` en el
 * contenedor del diálogo (junto con role="dialog" y aria-modal="true").
 * `enabled` permite llamarlo incondicionalmente (regla de hooks) en páginas
 * que renderizan el modal de forma condicional.
 */
export function useModalA11y<T extends HTMLElement = HTMLDivElement>(enabled: boolean, onClose: () => void) {
  const ref = useRef<T>(null)

  useEffect(() => {
    if (!enabled) return
    const opener = document.activeElement as HTMLElement | null
    const dialog = ref.current

    const focusables = (): HTMLElement[] =>
      dialog ? [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute('disabled')) : []

    // Foco inicial dentro del diálogo (primer campo o botón).
    focusables()[0]?.focus()

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
        return
      }
      if (e.key !== 'Tab') return
      const items = focusables()
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      // Trampa de foco: al salir por los extremos, cicla al otro lado.
      if (e.shiftKey && (active === first || !dialog?.contains(active))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || !dialog?.contains(active))) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      opener?.focus() // devolver el foco a quien abrió el modal
    }
  }, [enabled, onClose])

  return ref
}
