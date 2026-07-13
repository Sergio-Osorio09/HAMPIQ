import { useEffect, useState } from 'react'
import { s } from '@/lib/style'
import { api } from '@/services/api'
import { useStore } from '@/store/useStore'

export function Card() {
  const { vitals, session } = useStore()
  const alergiasStr = vitals.alergias.join(', ')
  const enfermedadesStr = vitals.enfermedades.join(', ')
  const nombre = session ? `${session.nombres} ${session.apellidos}` : ''

  // QR real (escaneable) generado por el backend; codifica un enlace a la pantalla
  // de Emergencia con el código incrustado.
  const [qr, setQr] = useState<string>('')
  useEffect(() => {
    let alive = true
    api.get<{ qr: string }>('/card/qr').then((r) => { if (alive) setQr(r.qr) }).catch(() => { /* sin QR si falla */ })
    return () => { alive = false }
  }, [])

  return (
    <div style={s('animation:hq-fade .35s ease both;max-width:760px;')}>
      <h1 style={s('font-size:30px;font-weight:800;letter-spacing:-.025em;margin:0 0 6px;')}>Tarjeta de emergencia</h1>
      <p style={s('font-size:14.5px;color:#516160;margin:0 0 26px;')}>El personal de emergencia puede escanear este QR para ver únicamente tus datos vitales, sin acceder a tu historial completo.</p>
      <div className="hq-grid" style={s('display:grid;grid-template-columns:300px 1fr;gap:24px;align-items:start;')}>
        <div style={s('background:linear-gradient(160deg,#0f211f,#0a3b37);border-radius:20px;padding:26px;text-align:center;color:#fff;box-shadow:0 24px 50px -22px #0a3b3766;')}>
          <div style={s('display:flex;align-items:center;justify-content:center;gap:7px;font-size:12px;font-weight:700;color:#ff9aa3;letter-spacing:.08em;margin-bottom:16px;')}><span style={s('width:8px;height:8px;border-radius:50%;background:#e23b48;')} />EMERGENCIA</div>
          <div style={s('background:#fff;border-radius:14px;padding:14px;display:inline-block;margin-bottom:16px;')}>
            {qr ? (
              <img data-testid="card-qr-img" src={qr} alt="Código QR de emergencia" width={150} height={150} style={s('display:block;border-radius:6px;')} />
            ) : (
              <div style={s('width:150px;height:150px;display:flex;align-items:center;justify-content:center;color:#8a9a98;font-size:12px;')}>Generando QR…</div>
            )}
          </div>
          <div style={s("font-family:'JetBrains Mono',monospace;font-size:15px;font-weight:700;color:#5fd6cb;")}>{vitals.emergencyCode ?? '—'}</div>
          <div style={s('font-size:12px;color:#7fb8b2;margin-top:4px;')}>{nombre}</div>
        </div>
        <div style={s('background:#fff;border:1px solid #eaeeed;border-radius:18px;padding:24px;box-shadow:0 1px 2px rgba(15,33,31,.03);')}>
          <div style={s('font-size:12px;font-weight:700;letter-spacing:.06em;color:#c0202f;margin-bottom:18px;')}>INFORMACIÓN QUE VERÁ EL PERSONAL DE EMERGENCIA</div>
          <div style={s('display:flex;flex-direction:column;gap:16px;')}>
            <div style={s('display:flex;justify-content:space-between;align-items:center;padding-bottom:14px;border-bottom:1px solid #f0f3f2;')}><span style={s('font-size:14px;color:#516160;')}>🩸 Grupo sanguíneo</span><span style={s('font-size:16px;font-weight:800;color:#c0202f;')}>{vitals.sangre}</span></div>
            <div style={s('display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:14px;border-bottom:1px solid #f0f3f2;')}><span style={s('font-size:14px;color:#516160;')}>⚠️ Alergias</span><span style={s('font-size:14px;font-weight:700;text-align:right;')}>{alergiasStr}</span></div>
            <div style={s('display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:14px;border-bottom:1px solid #f0f3f2;')}><span style={s('font-size:14px;color:#516160;')}>🫁 Enfermedades críticas</span><span style={s('font-size:14px;font-weight:700;text-align:right;')}>{enfermedadesStr}</span></div>
            <div style={s('display:flex;justify-content:space-between;align-items:flex-start;gap:16px;')}><span style={s('font-size:14px;color:#516160;')}>📞 Contacto de emergencia</span><span style={s('font-size:14px;font-weight:700;text-align:right;')}>{vitals.contacto.nombre}<br /><span style={s('font-size:12.5px;color:#8a9a98;font-weight:500;')}>{vitals.contacto.telefono}</span></span></div>
          </div>
        </div>
      </div>
    </div>
  )
}
