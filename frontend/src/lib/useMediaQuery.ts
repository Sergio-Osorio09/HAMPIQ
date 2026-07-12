import { useEffect, useState } from 'react'

/**
 * Suscribe un componente a una media query y devuelve si coincide ahora mismo.
 * Como todo el estilo de Hampiq es inline (sin hojas de estilo con media
 * queries), este hook es la forma idiomática de adaptar la estructura —por
 * ejemplo, convertir el sidebar en un drawer— según el ancho del dispositivo.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() =>
    typeof window !== 'undefined' && 'matchMedia' in window
      ? window.matchMedia(query).matches
      : false,
  )

  useEffect(() => {
    if (typeof window === 'undefined' || !('matchMedia' in window)) return
    const mql = window.matchMedia(query)
    const sync = () => setMatches(mql.matches)
    // Sincroniza por si la query cambió entre el render inicial y el efecto.
    sync()
    mql.addEventListener('change', sync)
    // Respaldo: algunos entornos no despachan el evento 'change' del matchMedia
    // al redimensionar; 'resize' garantiza que reevaluamos igualmente.
    window.addEventListener('resize', sync)
    return () => {
      mql.removeEventListener('change', sync)
      window.removeEventListener('resize', sync)
    }
  }, [query])

  return matches
}

/** Punto de quiebre móvil del proyecto (teléfonos y phablets en vertical). */
export const MOBILE_BREAKPOINT = 768

/** Conveniencia: `true` cuando el viewport es de tamaño móvil (≤768px). */
export function useIsMobile(): boolean {
  return useMediaQuery(`(max-width: ${MOBILE_BREAKPOINT}px)`)
}
