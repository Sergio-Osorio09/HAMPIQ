/**
 * Cliente HTTP del backend Hampiq (FastAPI).
 *
 * La sesión viaja en una cookie HttpOnly (`hampiq_session`) que JavaScript NO puede
 * leer (a prueba de robo por XSS). Por eso este cliente ya NO guarda el JWT en
 * localStorage. En las peticiones de escritura adjunta el token anti-CSRF leído de la
 * cookie legible `hampiq_csrf` (patrón double-submit). `credentials: 'include'` envía
 * la cookie; con el proxy de Vite todo es mismo-origen. Base configurable con VITE_API_URL.
 */
const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '/api'

const CSRF_COOKIE = 'hampiq_csrf'

function getCookie(name: string): string | null {
  const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'))
  return m ? decodeURIComponent(m[1]) : null
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET') {
    const csrf = getCookie(CSRF_COOKIE)
    if (csrf) headers['X-CSRF-Token'] = csrf
  }

  let res: Response
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      credentials: 'include',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('No se pudo conectar con el servidor. ¿Está corriendo el backend en el puerto 8000?', 0)
  }

  if (!res.ok) {
    let detail = `Error ${res.status}`
    try {
      const j = await res.json()
      if (j && typeof j.detail === 'string') detail = j.detail
    } catch {
      /* respuesta sin cuerpo JSON */
    }
    throw new ApiError(detail, res.status)
  }

  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
}
