import { useEffect, useState, type ComponentType } from 'react'
import { Sidebar } from '@/components/Sidebar'
import { s } from '@/lib/style'
import { useIsMobile } from '@/lib/useMediaQuery'
import { useStore, type PScreen } from '@/store/useStore'

import { Dashboard } from '@/pages/patient/Dashboard'
import { History } from '@/pages/patient/History'
import { Share } from '@/pages/patient/Share'
import { Card } from '@/pages/patient/Card'
import { Audit } from '@/pages/patient/Audit'
import { Medicines } from '@/pages/patient/Medicines'
import { Profile } from '@/pages/patient/Profile'
import { DoctorHome } from '@/pages/doctor/Home'
import { DoctorAccess } from '@/pages/doctor/Access'
import { DoctorPatients } from '@/pages/doctor/Patients'
import { DoctorConsultas } from '@/pages/doctor/Consultas'
import { DoctorRx } from '@/pages/doctor/Rx'
import { AdminPanel } from '@/pages/admin/Panel'
import { AdminAudit } from '@/pages/admin/AuditGlobal'
import { AdminTokens } from '@/pages/admin/Tokens'
import { AdminUsers } from '@/pages/admin/Users'
import { EventModal } from '@/pages/modals/EventModal'
import { NoteModal, RxModal, StudyModal } from '@/pages/modals/MedModals'

const SCREENS: Record<PScreen, ComponentType> = {
  dashboard: Dashboard,
  history: History,
  share: Share,
  card: Card,
  audit: Audit,
  medicines: Medicines,
  profile: Profile,
  'med-home': DoctorHome,
  doctor: DoctorAccess,
  'med-patients': DoctorPatients,
  'audit-med': DoctorConsultas,
  'med-rx': DoctorRx,
  admin: AdminPanel,
  'admin-audit': AdminAudit,
  'admin-tokens': AdminTokens,
  'admin-users': AdminUsers,
}

export function AppShell() {
  const { pscreen, modalEvent, medModal } = useStore()
  const Screen = SCREENS[pscreen] || Dashboard
  const isMobile = useIsMobile()
  const [navOpen, setNavOpen] = useState(false)

  // Al pasar a escritorio, garantiza que el drawer quede cerrado.
  useEffect(() => { if (!isMobile) setNavOpen(false) }, [isMobile])

  // Bloquea el scroll del fondo mientras el drawer está abierto en móvil.
  useEffect(() => {
    if (isMobile && navOpen) {
      const prev = document.body.style.overflow
      document.body.style.overflow = 'hidden'
      return () => { document.body.style.overflow = prev }
    }
  }, [isMobile, navOpen])

  if (isMobile) {
    return (
      <div style={s('display:flex;flex-direction:column;min-height:100dvh;')}>
        <header style={s('position:sticky;top:0;z-index:50;display:flex;align-items:center;gap:12px;padding:12px 16px;background:#0f211f;box-shadow:0 2px 12px -6px rgba(0,0,0,.4);')}>
          <button data-testid="nav-toggle" aria-label="Abrir menú" onClick={() => setNavOpen(true)} style={s('border:none;background:#16302c;color:#dff0ed;width:40px;height:40px;border-radius:10px;display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none;')}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
          </button>
          <div style={s('display:flex;align-items:center;gap:9px;')}>
            <div style={s('width:30px;height:30px;border-radius:9px;background:linear-gradient(150deg,#0d7d74,#0a5c55);display:flex;align-items:center;justify-content:center;position:relative;flex:none;')}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 3v18M3 12h18" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>
              <span style={s('position:absolute;top:-2px;right:-2px;width:7px;height:7px;border-radius:50%;background:#e23b48;border:2px solid #0f211f;')} />
            </div>
            <span style={s('font-size:17px;font-weight:800;color:#fff;letter-spacing:-.02em;')}>Hampiq</span>
          </div>
        </header>

        {navOpen && (
          <div data-testid="nav-backdrop" onClick={() => setNavOpen(false)} style={s('position:fixed;inset:0;background:rgba(15,33,31,.5);z-index:65;animation:hq-fade .2s ease both;')} />
        )}
        <Sidebar variant="drawer" open={navOpen} onNavigate={() => setNavOpen(false)} />

        <main className="hq-scroll" style={s('flex:1;')}>
          <div style={s('max-width:1080px;margin:0 auto;padding:20px 16px 56px;')}>
            <Screen />
          </div>
        </main>

        {modalEvent && <EventModal />}
        {medModal === 'nota' && <NoteModal />}
        {medModal === 'receta' && <RxModal />}
        {medModal === 'estudio' && <StudyModal />}
      </div>
    )
  }

  return (
    <div style={s('display:flex;min-height:100vh;')}>
      <Sidebar />
      <main className="hq-scroll" style={s('flex:1;height:100vh;overflow-y:auto;')}>
        <div style={s('max-width:1080px;margin:0 auto;padding:34px 40px 64px;')}>
          <Screen />
        </div>
      </main>

      {modalEvent && <EventModal />}
      {medModal === 'nota' && <NoteModal />}
      {medModal === 'receta' && <RxModal />}
      {medModal === 'estudio' && <StudyModal />}
    </div>
  )
}
