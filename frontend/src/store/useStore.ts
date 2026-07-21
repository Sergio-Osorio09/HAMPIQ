import { create } from 'zustand'
import { api, ApiError } from '@/services/api'
import {
  MEDICINES,
  type AuditEntry,
  type ClinicalEvent,
  type Medicine,
  type PendingStudy,
  type Receta,
  type Role,
  type SessionDevice,
  type Token,
  type Vitals,
} from '@/services/seed'

export type Screen = 'landing' | 'auth' | 'emergency' | 'app'
export type AuthMode = 'login' | 'register' | 'forgot'
export type PScreen =
  | 'dashboard' | 'history' | 'share' | 'medicines' | 'card' | 'audit' | 'profile'
  | 'med-home' | 'doctor' | 'med-patients' | 'audit-med' | 'med-rx'
  | 'admin' | 'admin-audit' | 'admin-tokens' | 'admin-users'
export type MedModalKind = 'nota' | 'receta' | 'estudio' | null

/** Cuenta de usuario tal como la devuelve el backend (sin contraseña). */
export interface Account {
  dni: string
  role: Role
  nombres: string
  apellidos: string
  extra?: string | null
  correo?: string | null
  telefono?: string | null
  direccion?: string | null
  mfaEnabled?: boolean
  notifEmail?: boolean
  notifSMS?: boolean
  notifPush?: boolean
  activo?: boolean
  correoVerificado?: boolean
}

/** Identidad mínima del paciente que se muestra en el modo emergencia. */
export interface EmgPatient {
  nombre: string
  dni: string
  edad: number | null
  sexo: string
}

/** Resultado de la verificación de integridad de la cadena de auditoría. */
export interface AuditCheck {
  ok: boolean
  total: number
  verificadas: number
  legado: number
  rotaEnId: number | null
  motivo: string | null
}

/** Identidad del paciente que un médico atiende tras validar su token. */
export interface GrantPatient {
  dni: string
  nombre: string
  sexo: string
  edad: number | null
  sangre: string
}

interface RegForm {
  dni: string; validated: boolean; loading: boolean
  nombres: string; apellidos: string; nacimiento: string; sexo: string
  correo: string; telefono: string; password: string; error: string; okFields: boolean
}
interface LoginForm {
  dni: string; password: string; error: string
  // Reto MFA en dos pasos (cuando la cuenta tiene verificación activa).
  mfaChallenge: string | null; mfaCode: string; mfaError: string; mfaPending: boolean
}
/** Recuperación de contraseña en dos pasos: solicitar código y restablecer. */
interface ForgotForm {
  step: 'request' | 'reset'
  dni: string; correo: string
  token: string; nueva: string; confirma: string
  demoToken: string; info: string; error: string; loading: boolean
}
interface ShareForm { duration: number; uses: number; generated: Token | null; error: string }
interface DocState {
  tokenInput: string; error: string; granted: boolean; validating: boolean
  grantedAt?: number; grantExpires?: number; grantCode?: string; patient?: GrantPatient
}
interface EmgState { codeInput: string; error: string; loaded: boolean; scanning: boolean }
interface ProfileState {
  mfa: boolean; notifEmail: boolean; notifSMS: boolean; notifPush: boolean
  correo: string; telefono: string; direccion: string
}
interface ToastState { msg: string; bg: string; icon: string }
interface NoteForm { tipo: string; titulo: string; diagnostico: string; indicaciones: string; error: string }
interface RxForm { medNombre: string; dosis: string; duracion: string; error: string }
interface StudyForm { tipo: string; nombre: string; indicacion: string; error: string }
/** Modal de MFA en «Mi perfil»: enrolar (con QR) o desactivar (con código). */
interface MfaModal { mode: 'enroll' | 'disable'; secret: string; qr: string; code: string; error: string; loading: boolean }
/** Modal de cambio de contraseña en «Mi perfil». */
interface PwModal { actual: string; nueva: string; confirma: string; error: string; loading: boolean }

const emptyReg = (): RegForm => ({
  dni: '', validated: false, loading: false, nombres: '', apellidos: '', nacimiento: '',
  sexo: '', correo: '', telefono: '', password: '', error: '', okFields: false,
})
const emptyLogin = (): LoginForm => ({ dni: '', password: '', error: '', mfaChallenge: null, mfaCode: '', mfaError: '', mfaPending: false })
const emptyForgot = (): ForgotForm => ({ step: 'request', dni: '', correo: '', token: '', nueva: '', confirma: '', demoToken: '', info: '', error: '', loading: false })
const emptyDoc = (): DocState => ({ tokenInput: '', error: '', granted: false, validating: false })
const emptyEmg = (): EmgState => ({ codeInput: '', error: '', loaded: false, scanning: false })
const emptyVitals = (): Vitals => ({
  sangre: 'No registrado', alergias: [], enfermedades: [], medicacion: [],
  contacto: { nombre: '—', relacion: '—', telefono: '—' },
})

const errMsg = (e: unknown): string =>
  e instanceof ApiError ? e.message : 'Ocurrió un error. Inténtalo de nuevo.'

const TOAST_MAP = {
  ok: { bg: '#0d7d74', icon: '✓' },
  err: { bg: '#c0202f', icon: '✕' },
  info: { bg: '#0f211f', icon: 'ℹ' },
}
let toastTimer: ReturnType<typeof setTimeout> | undefined

interface AuthResponse { user: Account }
interface LoginResponse { user?: Account; mfaRequired?: boolean; challenge?: string }

export interface Store {
  // navigation / session
  screen: Screen
  pscreen: PScreen
  authMode: AuthMode
  session: Account | null
  now: number
  booting: boolean

  // forms / transient
  reg: RegForm
  login: LoginForm
  forgot: ForgotForm
  share: ShareForm
  doc: DocState
  emg: EmgState
  toast: ToastState | null
  modalEvent: string | null
  med: { query: string; selectedId: string | null }
  profile: ProfileState
  medModal: MedModalKind
  noteForm: NoteForm
  rxForm: RxForm
  studyForm: StudyForm
  mfaModal: MfaModal | null
  pwModal: PwModal | null
  deactivateModal: { password: string; error: string; loading: boolean } | null
  verifyEmailModal: { code: string; demoCode: string; info: string; error: string; loading: boolean } | null

  // datos del backend
  tokens: Token[]
  audit: AuditEntry[]
  sessions: SessionDevice[]
  recetas: Receta[]
  pendingStudies: PendingStudy[]
  history: ClinicalEvent[]
  allUsers: Account[]
  vitals: Vitals
  medicines: Medicine[]
  emgVitals: Vitals | null
  emgPatient: EmgPatient | null

  // ---- actions ----
  tick: () => void
  go: (s: Screen) => void
  pgo: (s: PScreen) => void
  goLogin: () => void
  goRegister: () => void
  goEmergency: () => void
  goHome: () => void
  showToast: (msg: string, type?: 'ok' | 'err' | 'info') => void

  restore: () => Promise<void>
  bootstrap: () => Promise<void>
  quickPaciente: () => void
  quickMedico: () => void
  quickAdmin: () => void
  logout: () => Promise<void>

  setReg: (k: keyof RegForm, v: string) => void
  validarDni: () => Promise<void>
  crearCuenta: () => Promise<void>

  setLogin: (k: 'dni' | 'password' | 'mfaCode', v: string) => void
  doLogin: () => Promise<void>
  submitMfaLogin: () => Promise<void>
  cancelMfaLogin: () => void

  // recuperación de contraseña
  goForgot: () => void
  setForgot: (k: 'dni' | 'correo' | 'token' | 'nueva' | 'confirma', v: string) => void
  solicitarReset: () => Promise<void>
  restablecerPassword: () => Promise<void>

  setShare: (k: 'duration' | 'uses', v: number) => void
  generarToken: () => Promise<void>
  copiarToken: (code: string) => void
  revocarToken: (code: string) => Promise<void>

  setDoc: (k: 'tokenInput', v: string) => void
  validarTokenMedico: () => Promise<void>
  cerrarAccesoMedico: () => void

  setEmg: (k: 'codeInput', v: string) => void
  escanearQR: () => void
  validarCodigoEmergencia: () => void
  resetEmergencia: () => void
  /** Abre Emergencia con un código ya conocido (p. ej. al escanear el QR de la tarjeta). */
  emergencyFromCode: (code: string) => void

  openEvent: (id: string) => void
  closeEvent: () => void

  setMedQuery: (v: string) => void
  selectMed: (id: string) => void
  clearMed: () => void

  toggleProfile: (k: 'notifEmail' | 'notifSMS' | 'notifPush') => void

  // seguridad del perfil (MFA + contraseña)
  openMfaModal: () => Promise<void>
  closeMfaModal: () => void
  setMfaCode: (v: string) => void
  submitMfaModal: () => Promise<void>
  openPwModal: () => void
  closePwModal: () => void
  setPw: (k: 'actual' | 'nueva' | 'confirma', v: string) => void
  submitPw: () => Promise<void>

  // baja de cuenta (autogestión)
  openDeactivate: () => void
  closeDeactivate: () => void
  setDeactivatePw: (v: string) => void
  submitDeactivate: () => Promise<void>

  // verificación de correo
  openVerifyEmail: () => Promise<void>
  closeVerifyEmail: () => void
  setVerifyEmailCode: (v: string) => void
  submitVerifyEmail: () => Promise<void>

  // administración
  revokeAdminToken: (code: string) => Promise<void>
  toggleUserActive: (dni: string) => Promise<void>
  auditCheck: AuditCheck | null
  verifyAudit: () => Promise<void>

  openMedModal: (kind: 'nota' | 'receta' | 'estudio') => void
  closeMedModal: () => void
  setNote: (k: keyof NoteForm, v: string) => void
  guardarNota: () => Promise<void>
  setRx: (k: keyof RxForm, v: string) => void
  emitirReceta: () => Promise<void>
  setStudy: (k: keyof StudyForm, v: string) => void
  solicitarEstudio: () => Promise<void>

  cerrarSesionDisp: (id: string) => Promise<void>
}

function routeByRole(role: Role): Partial<Store> {
  if (role === 'medico') return { screen: 'app', pscreen: 'med-home', doc: emptyDoc() }
  if (role === 'admin') return { screen: 'app', pscreen: 'admin' }
  return { screen: 'app', pscreen: 'dashboard' }
}

function profileFromSession(u: Account): ProfileState {
  const cur = useStore.getState().profile
  return {
    ...cur,
    mfa: !!u.mfaEnabled,
    // Preferencias de notificación persistidas en el backend (con fallback al default).
    notifEmail: u.notifEmail ?? cur.notifEmail,
    notifSMS: u.notifSMS ?? cur.notifSMS,
    notifPush: u.notifPush ?? cur.notifPush,
    correo: u.correo || '—',
    telefono: u.telefono || '—',
    direccion: u.direccion || '—',
  }
}

export const useStore = create<Store>((set, get) => ({
  screen: 'landing',
  pscreen: 'dashboard',
  authMode: 'login',
  session: null,
  now: Date.now(),
  booting: false,

  reg: emptyReg(),
  login: emptyLogin(),
  forgot: emptyForgot(),
  share: { duration: 30, uses: 1, generated: null, error: '' },
  doc: emptyDoc(),
  emg: emptyEmg(),
  toast: null,
  modalEvent: null,
  med: { query: '', selectedId: null },
  profile: {
    mfa: false, notifEmail: true, notifSMS: true, notifPush: false,
    correo: '—', telefono: '—', direccion: '—',
  },
  medModal: null,
  noteForm: { tipo: 'Consulta', titulo: '', diagnostico: '', indicaciones: '', error: '' },
  rxForm: { medNombre: '', dosis: '', duracion: '', error: '' },
  studyForm: { tipo: 'Laboratorio', nombre: '', indicacion: '', error: '' },
  mfaModal: null,
  pwModal: null,
  deactivateModal: null,
  verifyEmailModal: null,

  tokens: [],
  audit: [],
  sessions: [],
  recetas: [],
  pendingStudies: [],
  history: [],
  allUsers: [],
  vitals: emptyVitals(), // se reemplaza con el del backend tras iniciar sesión
  medicines: MEDICINES, // default; se reemplaza con el catálogo de la API
  emgVitals: null,
  emgPatient: null,

  // ---------- navegación ----------
  tick: () => set({ now: Date.now() }),
  go: (s) => set({ screen: s }),
  pgo: (s) => set({ pscreen: s }),
  goLogin: () => set({ screen: 'auth', authMode: 'login' }),
  goRegister: () => set({ screen: 'auth', authMode: 'register', reg: emptyReg() }),
  goEmergency: () => set({ screen: 'emergency', emg: emptyEmg(), emgVitals: null, emgPatient: null }),
  goHome: () => set({ screen: 'landing' }),

  showToast: (msg, type = 'ok') => {
    const t = TOAST_MAP[type] || TOAST_MAP.ok
    set({ toast: { msg, bg: t.bg, icon: t.icon } })
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => set({ toast: null }), 3200)
  },

  // ---------- sesión / carga de datos ----------
  restore: async () => {
    // La sesión vive en una cookie HttpOnly: preguntamos al backend quiénes somos.
    try {
      const user = await api.get<Account>('/me')
      set({ session: user, profile: profileFromSession(user), ...routeByRole(user.role) })
      await get().bootstrap()
    } catch {
      set({ session: null, screen: 'landing' })
    }
  },

  bootstrap: async () => {
    const role = get().session?.role
    if (!role) return
    set({ booting: true })
    try {
      if (role === 'paciente') {
        const [medicines, vitals, tokens, history, audit, sessions, recetas, pendingStudies] = await Promise.all([
          api.get<Medicine[]>('/medicines'), api.get<Vitals>('/vitals'), api.get<Token[]>('/tokens'),
          api.get<ClinicalEvent[]>('/history'), api.get<AuditEntry[]>('/audit'),
          api.get<SessionDevice[]>('/sessions'), api.get<Receta[]>('/recetas'), api.get<PendingStudy[]>('/studies'),
        ])
        set({ medicines, vitals, tokens, history, audit, sessions, recetas, pendingStudies })
      } else if (role === 'medico') {
        // El médico no ve datos de ningún paciente hasta validar un token: solo su
        // catálogo y su propia auditoría (el resto se carga en validarTokenMedico).
        const [medicines, audit] = await Promise.all([
          api.get<Medicine[]>('/medicines'), api.get<AuditEntry[]>('/audit'),
        ])
        set({ medicines, audit })
      } else {
        const [medicines, allUsers, tokens, audit, history] = await Promise.all([
          api.get<Medicine[]>('/medicines'), api.get<Account[]>('/admin/users'), api.get<Token[]>('/admin/tokens'),
          api.get<AuditEntry[]>('/admin/audit'), api.get<ClinicalEvent[]>('/history'),
        ])
        set({ medicines, allUsers, tokens, audit, history })
      }
    } catch (e) {
      get().showToast(errMsg(e), 'err')
    } finally {
      set({ booting: false })
    }
  },

  // Los accesos rápidos ya NO inician sesión solos (era un acceso privilegiado con un
  // clic): prellenan las credenciales demo y llevan al login para pulsar «Ingresar».
  quickPaciente: () => prefillLogin('45872136', 'hampiq123'),
  quickMedico: () => prefillLogin('40221785', 'medico123'),
  quickAdmin: () => prefillLogin('10000001', 'admin123'),

  logout: async () => {
    try { await api.post('/auth/logout') } catch { /* la cookie se limpia igual */ }
    set({
      session: null, screen: 'landing', login: emptyLogin(),
      tokens: [], audit: [], sessions: [], recetas: [], pendingStudies: [], history: [], allUsers: [],
      vitals: emptyVitals(), doc: emptyDoc(), share: { duration: 30, uses: 1, generated: null, error: '' },
    })
  },

  // ---------- CU-01 registro ----------
  setReg: (k, v) => set((s) => {
    // Al cambiar el DNI, se invalida la identidad ya verificada (había que revalidar).
    if (k === 'dni' && v !== s.reg.dni) {
      return { reg: { ...s.reg, dni: v, validated: false, nombres: '', apellidos: '', nacimiento: '', sexo: '', error: '' } }
    }
    return { reg: { ...s.reg, [k]: v } }
  }),
  validarDni: async () => {
    const dni = get().reg.dni.trim()
    if (!/^\d{8}$/.test(dni)) {
      set((s) => ({ reg: { ...s.reg, error: 'El DNI debe tener exactamente 8 dígitos.', validated: false } }))
      return
    }
    set((s) => ({ reg: { ...s.reg, loading: true, error: '' } }))
    try {
      const r = await api.get<{ nombres: string; apellidos: string; nacimiento: string; sexo: string }>(`/reniec/${dni}`)
      set((s) => ({ reg: { ...s.reg, loading: false, validated: true, error: '', ...r } }))
    } catch (e) {
      set((s) => ({ reg: { ...s.reg, loading: false, validated: false, error: errMsg(e) } }))
    }
  },
  crearCuenta: async () => {
    const r = get().reg
    if (!r.correo || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.correo)) {
      set((s) => ({ reg: { ...s.reg, error: 'Ingresa un correo electrónico válido.' } })); return
    }
    if (!r.telefono || r.telefono.replace(/\D/g, '').length < 9) {
      set((s) => ({ reg: { ...s.reg, error: 'Ingresa un teléfono válido (9 dígitos).' } })); return
    }
    if (!r.password || r.password.length < 8) {
      set((s) => ({ reg: { ...s.reg, error: 'La contraseña debe tener al menos 8 caracteres.' } })); return
    }
    try {
      const res = await api.post<AuthResponse>('/auth/register', { dni: r.dni.trim(), correo: r.correo, telefono: r.telefono, password: r.password })
      await finishAuth(res.user)
      get().showToast('Cuenta creada con éxito. ¡Bienvenido a Hampiq!', 'ok')
    } catch (e) {
      set((s) => ({ reg: { ...s.reg, error: errMsg(e) } }))
    }
  },

  // ---------- CU-02 login ----------
  setLogin: (k, v) => set((s) => ({ login: { ...s.login, [k]: v } })),
  doLogin: async () => {
    const { dni, password } = get().login
    if (!dni || !password) { set((s) => ({ login: { ...s.login, error: 'Completa ambos campos.' } })); return }
    try {
      const res = await api.post<LoginResponse>('/auth/login', { dni: dni.trim(), password })
      if (res.mfaRequired && res.challenge) {
        // La cuenta tiene MFA: pasamos a pedir el código de 6 dígitos.
        set((s) => ({ login: { ...s.login, error: '', mfaChallenge: res.challenge!, mfaCode: '', mfaError: '' } }))
        return
      }
      if (res.user) await finishAuth(res.user, { login: emptyLogin() })
    } catch (e) {
      set((s) => ({ login: { ...s.login, error: errMsg(e) } }))
    }
  },
  submitMfaLogin: async () => {
    const { mfaChallenge, mfaCode } = get().login
    if (!mfaChallenge) return
    if (!/^\d{6}$/.test(mfaCode.trim())) { set((s) => ({ login: { ...s.login, mfaError: 'Ingresa el código de 6 dígitos.' } })); return }
    set((s) => ({ login: { ...s.login, mfaPending: true, mfaError: '' } }))
    try {
      const res = await api.post<AuthResponse>('/auth/login/mfa', { challenge: mfaChallenge, code: mfaCode.trim() })
      await finishAuth(res.user, { login: emptyLogin() })
    } catch (e) {
      set((s) => ({ login: { ...s.login, mfaPending: false, mfaError: errMsg(e) } }))
    }
  },
  cancelMfaLogin: () => set({ login: emptyLogin() }),

  // ---------- recuperación de contraseña ----------
  goForgot: () => set((s) => ({ authMode: 'forgot', forgot: { ...emptyForgot(), dni: s.login.dni } })),
  setForgot: (k, v) => set((s) => ({ forgot: { ...s.forgot, [k]: v, error: '' } })),
  solicitarReset: async () => {
    const f = get().forgot
    if (!/^\d{8}$/.test(f.dni.trim())) { set((s) => ({ forgot: { ...s.forgot, error: 'El DNI debe tener exactamente 8 dígitos.' } })); return }
    if (!f.correo || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.correo)) { set((s) => ({ forgot: { ...s.forgot, error: 'Ingresa el correo registrado en tu cuenta.' } })); return }
    set((s) => ({ forgot: { ...s.forgot, loading: true, error: '' } }))
    try {
      const r = await api.post<{ ok: boolean; message: string; demoToken?: string }>('/auth/forgot', { dni: f.dni.trim(), correo: f.correo.trim() })
      set((s) => ({ forgot: { ...s.forgot, loading: false, step: 'reset', info: r.message, demoToken: r.demoToken || '' } }))
    } catch (e) {
      set((s) => ({ forgot: { ...s.forgot, loading: false, error: errMsg(e) } }))
    }
  },
  restablecerPassword: async () => {
    const f = get().forgot
    if (!f.token.trim()) { set((s) => ({ forgot: { ...s.forgot, error: 'Ingresa el código que recibiste.' } })); return }
    if (f.nueva.length < 8) { set((s) => ({ forgot: { ...s.forgot, error: 'La nueva contraseña debe tener al menos 8 caracteres.' } })); return }
    if (f.nueva !== f.confirma) { set((s) => ({ forgot: { ...s.forgot, error: 'Las contraseñas no coinciden.' } })); return }
    set((s) => ({ forgot: { ...s.forgot, loading: true, error: '' } }))
    try {
      await api.post('/auth/reset', { token: f.token.trim(), nueva: f.nueva })
      // Vuelve al login con el DNI prellenado, listo para entrar con la nueva clave.
      set((s) => ({ authMode: 'login', login: { ...emptyLogin(), dni: s.forgot.dni }, forgot: emptyForgot() }))
      get().showToast('Contraseña restablecida. Ya puedes iniciar sesión.', 'ok')
    } catch (e) {
      set((s) => ({ forgot: { ...s.forgot, loading: false, error: errMsg(e) } }))
    }
  },

  // ---------- CU-03 token ----------
  setShare: (k, v) => set((s) => ({ share: { ...s.share, [k]: v } })),
  generarToken: async () => {
    const { duration, uses } = get().share
    try {
      const tok = await api.post<Token>('/tokens', { duration, uses })
      const tokens = await api.get<Token[]>('/tokens')
      const audit = await api.get<AuditEntry[]>('/audit')
      set((s) => ({ share: { ...s.share, generated: tok, error: '' }, tokens, audit }))
      get().showToast('Token generado y almacenado con TTL.', 'ok')
    } catch (e) {
      get().showToast(errMsg(e), 'err')
    }
  },
  copiarToken: (code) => {
    try { navigator.clipboard?.writeText(code) } catch { /* ignore */ }
    get().showToast('Token copiado al portapapeles.', 'info')
  },
  revocarToken: async (code) => {
    try {
      await api.post(`/tokens/${code}/revoke`)
      const tokens = await api.get<Token[]>('/tokens')
      const audit = await api.get<AuditEntry[]>('/audit')
      set((s) => ({
        tokens, audit,
        share: s.share.generated && s.share.generated.code === code
          ? { ...s.share, generated: { ...s.share.generated, status: 'revocada' } }
          : s.share,
      }))
      get().showToast('Token revocado. El acceso fue invalidado.', 'err')
    } catch (e) {
      get().showToast(errMsg(e), 'err')
    }
  },

  // ---------- CU-04 médico ----------
  setDoc: (k, v) => set((s) => ({ doc: { ...s.doc, [k]: v } })),
  validarTokenMedico: async () => {
    const raw = (get().doc.tokenInput || '').toUpperCase().replace(/\s/g, '')
    if (!raw) { set((s) => ({ doc: { ...s.doc, error: 'Ingresa un token.' } })); return }
    set((s) => ({ doc: { ...s.doc, validating: true, error: '' } }))
    try {
      const g = await api.post<{ granted: boolean; grantCode: string; grantExpires: number; patient: GrantPatient }>('/access/validate', { code: raw })
      // Con la concesión ya podemos cargar los datos DEL PACIENTE del token.
      const [history, vitals, recetas, pendingStudies, audit] = await Promise.all([
        api.get<ClinicalEvent[]>('/history'), api.get<Vitals>('/vitals'),
        api.get<Receta[]>('/recetas'), api.get<PendingStudy[]>('/studies'), api.get<AuditEntry[]>('/audit'),
      ])
      set((s) => ({
        doc: { ...s.doc, validating: false, granted: true, grantedAt: Date.now(), grantExpires: g.grantExpires, grantCode: g.grantCode, patient: g.patient },
        history, vitals, recetas, pendingStudies, audit,
      }))
      get().showToast(`Acceso concedido a ${g.patient.nombre}. Consulta registrada en auditoría.`, 'ok')
    } catch (e) {
      set((s) => ({ doc: { ...s.doc, validating: false, error: errMsg(e) } }))
    }
  },
  cerrarAccesoMedico: () => set((s) => ({
    doc: { ...s.doc, granted: false, tokenInput: '', patient: undefined },
    history: [], vitals: emptyVitals(), recetas: [], pendingStudies: [],
  })),

  // ---------- CU-05 emergencia ----------
  setEmg: (k, v) => set((s) => ({ emg: { ...s.emg, [k]: v } })),
  escanearQR: () => {
    set((s) => ({ emg: { ...s.emg, scanning: true, error: '' } }))
    setTimeout(() => { void scanDemoCode() }, 1400)
  },
  validarCodigoEmergencia: () => {
    const raw = (get().emg.codeInput || '').toUpperCase().replace(/\s/g, '')
    void emergencyValidate(raw, false)
  },
  resetEmergencia: () => set({ emg: emptyEmg(), emgVitals: null, emgPatient: null }),
  emergencyFromCode: (code) => {
    const raw = (code || '').toUpperCase().replace(/\s/g, '')
    set({ screen: 'emergency', emg: { ...emptyEmg(), codeInput: raw }, emgVitals: null, emgPatient: null })
    if (raw) void emergencyValidate(raw, false)
  },

  // ---------- modal de evento ----------
  openEvent: (id) => set({ modalEvent: id }),
  closeEvent: () => set({ modalEvent: null }),

  // ---------- buscar medicina ----------
  setMedQuery: (v) => set((s) => ({ med: { ...s.med, query: v, selectedId: null } })),
  selectMed: (id) => set((s) => ({ med: { ...s.med, selectedId: id } })),
  clearMed: () => set((s) => ({ med: { ...s.med, selectedId: null } })),

  // ---------- perfil: notificaciones (persistidas en el backend) ----------
  toggleProfile: (k) => {
    const prev = get().profile
    const next = { ...prev, [k]: !prev[k] }
    set({ profile: next }) // actualización optimista
    void api
      .post('/account/notifications', { email: next.notifEmail, sms: next.notifSMS, push: next.notifPush })
      .catch((e) => {
        set({ profile: prev }) // revertir si el guardado falla
        get().showToast(errMsg(e), 'err')
      })
  },

  // ---------- perfil: MFA ----------
  openMfaModal: async () => {
    const enabled = get().session?.mfaEnabled
    if (enabled) {
      set({ mfaModal: { mode: 'disable', secret: '', qr: '', code: '', error: '', loading: false } })
      return
    }
    set({ mfaModal: { mode: 'enroll', secret: '', qr: '', code: '', error: '', loading: true } })
    try {
      const r = await api.post<{ secret: string; otpauthUri: string; qr: string }>('/mfa/enroll')
      set((s) => (s.mfaModal ? { mfaModal: { ...s.mfaModal, secret: r.secret, qr: r.qr, loading: false } } : {}))
    } catch (e) {
      set((s) => (s.mfaModal ? { mfaModal: { ...s.mfaModal, error: errMsg(e), loading: false } } : {}))
    }
  },
  closeMfaModal: () => set({ mfaModal: null }),
  setMfaCode: (v) => set((s) => (s.mfaModal ? { mfaModal: { ...s.mfaModal, code: v } } : {})),
  submitMfaModal: async () => {
    const m = get().mfaModal
    if (!m) return
    if (!/^\d{6}$/.test(m.code.trim())) { set({ mfaModal: { ...m, error: 'Ingresa el código de 6 dígitos.' } }); return }
    set({ mfaModal: { ...m, loading: true, error: '' } })
    try {
      await api.post(m.mode === 'enroll' ? '/mfa/confirm' : '/mfa/disable', { code: m.code.trim() })
      const user = await api.get<Account>('/me')
      set({ session: user, profile: profileFromSession(user), mfaModal: null })
      get().showToast(m.mode === 'enroll' ? 'Verificación en dos pasos activada.' : 'Verificación en dos pasos desactivada.', 'ok')
    } catch (e) {
      set((s) => (s.mfaModal ? { mfaModal: { ...s.mfaModal, loading: false, error: errMsg(e) } } : {}))
    }
  },

  // ---------- perfil: contraseña ----------
  openPwModal: () => set({ pwModal: { actual: '', nueva: '', confirma: '', error: '', loading: false } }),
  closePwModal: () => set({ pwModal: null }),
  setPw: (k, v) => set((s) => (s.pwModal ? { pwModal: { ...s.pwModal, [k]: v } } : {})),
  submitPw: async () => {
    const p = get().pwModal
    if (!p) return
    if (p.nueva.length < 8) { set({ pwModal: { ...p, error: 'La nueva contraseña debe tener al menos 8 caracteres.' } }); return }
    if (p.nueva !== p.confirma) { set({ pwModal: { ...p, error: 'Las contraseñas no coinciden.' } }); return }
    set({ pwModal: { ...p, loading: true, error: '' } })
    try {
      await api.post('/account/password', { actual: p.actual, nueva: p.nueva })
      set({ pwModal: null })
      get().showToast('Contraseña actualizada correctamente.', 'ok')
    } catch (e) {
      set((s) => (s.pwModal ? { pwModal: { ...s.pwModal, loading: false, error: errMsg(e) } } : {}))
    }
  },

  // ---------- baja de cuenta (autogestión) ----------
  openDeactivate: () => set({ deactivateModal: { password: '', error: '', loading: false } }),
  closeDeactivate: () => set({ deactivateModal: null }),
  setDeactivatePw: (v) => set((s) => (s.deactivateModal ? { deactivateModal: { ...s.deactivateModal, password: v } } : {})),
  submitDeactivate: async () => {
    const m = get().deactivateModal
    if (!m) return
    if (!m.password) { set({ deactivateModal: { ...m, error: 'Ingresa tu contraseña para confirmar.' } }); return }
    set({ deactivateModal: { ...m, loading: true, error: '' } })
    try {
      await api.post('/account/deactivate', { password: m.password })
      // El servidor ya invalidó la sesión: limpiamos el estado local y volvemos al inicio.
      set({
        deactivateModal: null, session: null, screen: 'landing', login: emptyLogin(),
        tokens: [], audit: [], sessions: [], recetas: [], pendingStudies: [], history: [], allUsers: [],
        vitals: emptyVitals(), doc: emptyDoc(), share: { duration: 30, uses: 1, generated: null, error: '' },
      })
      get().showToast('Tu cuenta fue desactivada. Ya no podrás iniciar sesión.', 'info')
    } catch (e) {
      set((s) => (s.deactivateModal ? { deactivateModal: { ...s.deactivateModal, loading: false, error: errMsg(e) } } : {}))
    }
  },

  // ---------- verificación de correo ----------
  openVerifyEmail: async () => {
    set({ verifyEmailModal: { code: '', demoCode: '', info: '', error: '', loading: true } })
    try {
      const r = await api.post<{ ok: boolean; yaVerificado?: boolean; message?: string; demoCode?: string }>('/account/verify-email/request')
      if (r.yaVerificado) {
        set({ verifyEmailModal: null })
        get().showToast('Tu correo ya está verificado.', 'info')
        return
      }
      set((s) => (s.verifyEmailModal ? { verifyEmailModal: { ...s.verifyEmailModal, loading: false, info: r.message || '', demoCode: r.demoCode || '' } } : {}))
    } catch (e) {
      set({ verifyEmailModal: null })
      get().showToast(errMsg(e), 'err')
    }
  },
  closeVerifyEmail: () => set({ verifyEmailModal: null }),
  setVerifyEmailCode: (v) => set((s) => (s.verifyEmailModal ? { verifyEmailModal: { ...s.verifyEmailModal, code: v.replace(/\D/g, '').slice(0, 6), error: '' } } : {})),
  submitVerifyEmail: async () => {
    const m = get().verifyEmailModal
    if (!m) return
    if (!/^\d{6}$/.test(m.code)) { set({ verifyEmailModal: { ...m, error: 'Ingresa el código de 6 dígitos.' } }); return }
    set({ verifyEmailModal: { ...m, loading: true, error: '' } })
    try {
      const user = await api.post<Account>('/account/verify-email/confirm', { code: m.code })
      set({ session: user, verifyEmailModal: null })
      get().showToast('Correo verificado correctamente.', 'ok')
    } catch (e) {
      set((s) => (s.verifyEmailModal ? { verifyEmailModal: { ...s.verifyEmailModal, loading: false, error: errMsg(e) } } : {}))
    }
  },

  // ---------- administración (revocar tokens, habilitar/deshabilitar usuarios) ----------
  revokeAdminToken: async (code) => {
    try {
      await api.post(`/admin/tokens/${code}/revoke`)
      const [tokens, audit] = await Promise.all([api.get<Token[]>('/admin/tokens'), api.get<AuditEntry[]>('/admin/audit')])
      set({ tokens, audit })
      get().showToast('Token revocado por administración.', 'err')
    } catch (e) {
      get().showToast(errMsg(e), 'err')
    }
  },
  toggleUserActive: async (dni) => {
    try {
      const updated = await api.post<Account>(`/admin/users/${dni}/toggle-active`)
      const [allUsers, audit] = await Promise.all([api.get<Account[]>('/admin/users'), api.get<AuditEntry[]>('/admin/audit')])
      set({ allUsers, audit })
      get().showToast(updated.activo ? 'Usuario reactivado.' : 'Usuario desactivado.', updated.activo ? 'ok' : 'info')
    } catch (e) {
      get().showToast(errMsg(e), 'err')
    }
  },
  auditCheck: null,
  verifyAudit: async () => {
    try {
      const res = await api.get<AuditCheck>('/admin/audit/verify')
      // La verificación queda auditada: refrescamos la lista para que aparezca.
      const audit = await api.get<AuditEntry[]>('/admin/audit')
      set({ auditCheck: res, audit })
      get().showToast(
        res.ok
          ? `Auditoría íntegra: ${res.verificadas} entradas verificadas.`
          : `¡Integridad ROTA en la entrada ${res.rotaEnId}!`,
        res.ok ? 'ok' : 'err',
      )
    } catch (e) {
      get().showToast(errMsg(e), 'err')
    }
  },

  // ---------- médico: registros clínicos ----------
  openMedModal: (kind) => set({
    medModal: kind,
    noteForm: { tipo: 'Consulta', titulo: '', diagnostico: '', indicaciones: '', error: '' },
    rxForm: { medNombre: '', dosis: '', duracion: '', error: '' },
    studyForm: { tipo: 'Laboratorio', nombre: '', indicacion: '', error: '' },
  }),
  closeMedModal: () => set({ medModal: null }),
  setNote: (k, v) => set((s) => ({ noteForm: { ...s.noteForm, [k]: v } })),
  guardarNota: async () => {
    const f = get().noteForm
    if (!f.titulo.trim() || !f.diagnostico.trim()) { set((s) => ({ noteForm: { ...s.noteForm, error: 'Completa al menos el título y el diagnóstico.' } })); return }
    try {
      await api.post('/history', { tipo: f.tipo, titulo: f.titulo, diagnostico: f.diagnostico, indicaciones: f.indicaciones })
      const history = await api.get<ClinicalEvent[]>('/history')
      const audit = await api.get<AuditEntry[]>('/audit')
      set({ history, audit, medModal: null })
      get().showToast('Nota clínica registrada en el historial del paciente.', 'ok')
    } catch (e) {
      set((s) => ({ noteForm: { ...s.noteForm, error: errMsg(e) } }))
    }
  },
  setRx: (k, v) => set((s) => ({ rxForm: { ...s.rxForm, [k]: v } })),
  emitirReceta: async () => {
    const f = get().rxForm
    if (!f.medNombre.trim() || !f.dosis.trim()) { set((s) => ({ rxForm: { ...s.rxForm, error: 'Indica el medicamento y la dosis.' } })); return }
    try {
      await api.post('/recetas', { medNombre: f.medNombre, dosis: f.dosis, duracion: f.duracion })
      const recetas = await api.get<Receta[]>('/recetas')
      const audit = await api.get<AuditEntry[]>('/audit')
      set({ recetas, audit, medModal: null })
      get().showToast('Receta electrónica emitida.', 'ok')
    } catch (e) {
      set((s) => ({ rxForm: { ...s.rxForm, error: errMsg(e) } }))
    }
  },
  setStudy: (k, v) => set((s) => ({ studyForm: { ...s.studyForm, [k]: v } })),
  solicitarEstudio: async () => {
    const f = get().studyForm
    if (!f.nombre.trim()) { set((s) => ({ studyForm: { ...s.studyForm, error: 'Indica el estudio a solicitar.' } })); return }
    try {
      await api.post('/studies', { tipo: f.tipo, nombre: f.nombre, indicacion: f.indicacion })
      const pendingStudies = await api.get<PendingStudy[]>('/studies')
      const audit = await api.get<AuditEntry[]>('/audit')
      set({ pendingStudies, audit, medModal: null })
      get().showToast('Solicitud de estudio registrada.', 'ok')
    } catch (e) {
      set((s) => ({ studyForm: { ...s.studyForm, error: errMsg(e) } }))
    }
  },

  // ---------- sesiones ----------
  cerrarSesionDisp: async (id) => {
    try {
      await api.del(`/sessions/${id}`)
      const sessions = await api.get<SessionDevice[]>('/sessions')
      set({ sessions })
      get().showToast('Sesión cerrada en el dispositivo.', 'info')
    } catch (e) {
      get().showToast(errMsg(e), 'err')
    }
  },
}))

// ---- helpers (usan el store directamente) ----
async function finishAuth(user: Account | undefined, extra: Partial<Store> = {}): Promise<void> {
  if (!user) return
  useStore.setState({ session: user, profile: profileFromSession(user), ...routeByRole(user.role), ...extra })
  await useStore.getState().bootstrap()
}

function prefillLogin(dni: string, password: string): void {
  useStore.setState({ screen: 'auth', authMode: 'login', login: { ...emptyLogin(), dni, password } })
}

// Demo del escaneo de QR: el código del paciente semilla solo lo expone el backend
// cuando corre con HAMPIQ_DEMO_EMERGENCY=1. Si está apagado (404), el "escaneo" no
// está disponible y se invita a ingresar el código manualmente.
async function scanDemoCode(): Promise<void> {
  try {
    const { code } = await api.get<{ code: string }>('/emergency/demo-code')
    await emergencyValidate(code, true)
  } catch (e) {
    const msg = e instanceof ApiError && e.status === 404
      ? 'El escaneo de demostración no está disponible. Ingresa el código de emergencia del paciente manualmente.'
      : errMsg(e)
    useStore.setState((s) => ({ emg: { ...s.emg, scanning: false, error: msg } }))
  }
}

async function emergencyValidate(code: string, fromScan: boolean): Promise<void> {
  try {
    const res = await api.post<{ paciente: EmgPatient; vitals: Vitals }>('/emergency/validate', { code })
    useStore.setState((s) => ({ emg: { ...s.emg, scanning: false, loaded: true, error: '' }, emgVitals: res.vitals, emgPatient: res.paciente }))
  } catch (e) {
    useStore.setState((s) => ({ emg: { ...s.emg, scanning: false, error: fromScan ? errMsg(e) : 'Código de emergencia inválido. No se muestra información del paciente.' } }))
  }
}
