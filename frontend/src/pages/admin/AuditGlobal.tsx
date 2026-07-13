import { s } from '@/lib/style'
import { useStore } from '@/store/useStore'
import { computeAuditView } from '@/store/selectors'

const GRID = 'display:grid;grid-template-columns:1.6fr 1.4fr 1fr 1fr;gap:12px;'

export function AdminAudit() {
  const { audit, auditCheck, verifyAudit } = useStore()
  const auditView = computeAuditView(audit)

  return (
    <div style={s('animation:hq-fade .35s ease both;')}>
      <div style={s('display:flex;align-items:flex-end;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:6px;')}>
        <h1 style={s('font-size:30px;font-weight:800;letter-spacing:-.025em;margin:0;')}>Auditoría global</h1>
        <button data-testid="audit-verify" onClick={() => void verifyAudit()} style={s('border:1.5px solid #d4e0de;background:#fff;color:#0f211f;font-size:13px;font-weight:700;padding:10px 16px;border-radius:10px;cursor:pointer;display:flex;align-items:center;gap:8px;')}>🔗 Verificar integridad</button>
      </div>
      <p style={s('font-size:14.5px;color:#516160;margin:0 0 16px;')}>Registro inmutable de todas las operaciones del sistema, encadenado con hashes SHA-256: cualquier edición o borrado rompe la cadena.</p>
      {auditCheck && (
        <div data-testid="audit-verify-result" style={s(`display:flex;align-items:center;gap:10px;flex-wrap:wrap;border-radius:12px;padding:12px 16px;margin-bottom:18px;font-size:13px;font-weight:600;${auditCheck.ok ? 'background:#e7f3f1;border:1px solid #c9e6e1;color:#0a5c55;' : 'background:#fdeaec;border:1px solid #f5c9ce;color:#c0202f;'}`)}>
          <span style={s('font-size:16px;')}>{auditCheck.ok ? '✅' : '⚠️'}</span>
          {auditCheck.ok
            ? <span>Cadena íntegra: {auditCheck.verificadas} de {auditCheck.total} entradas verificadas{auditCheck.legado > 0 ? ` (${auditCheck.legado} anteriores a la cadena)` : ''}.</span>
            : <span>Integridad ROTA en la entrada #{auditCheck.rotaEnId}: {auditCheck.motivo}</span>}
        </div>
      )}
      <div className="hq-xscroll" style={s('background:#fff;border:1px solid #eaeeed;border-radius:18px;overflow:hidden;box-shadow:0 1px 2px rgba(15,33,31,.03);')}>
        <div className="hq-xmin" style={s(GRID + 'padding:14px 22px;background:#f7faf9;border-bottom:1px solid #eaeeed;font-size:11.5px;font-weight:700;color:#6b7b79;letter-spacing:.04em;')}><span>ACCIÓN</span><span>ACTOR</span><span>DISPOSITIVO / IP</span><span style={s('text-align:right;')}>FECHA</span></div>
        {auditView.map((a, i) => (
          <div key={i} className="hq-xmin" style={s(GRID + 'padding:15px 22px;border-bottom:1px solid #f5f7f6;align-items:center;')}>
            <div style={s('display:flex;align-items:center;gap:10px;')}><span style={s(`width:30px;height:30px;border-radius:8px;background:${a.rolBg};display:flex;align-items:center;justify-content:center;font-size:14px;flex:none;`)}>{a.rolIcon}</span><span style={s('font-size:13.5px;font-weight:600;')}>{a.accion}</span></div>
            <div style={s('font-size:13px;color:#3a4a48;')}>{a.actor}<div style={s("font-size:11.5px;color:#a3b1af;font-family:'JetBrains Mono',monospace;")}>{a.ref}</div></div>
            <div style={s('font-size:12.5px;color:#516160;')}>{a.disp}<div style={s("font-size:11.5px;color:#a3b1af;font-family:'JetBrains Mono',monospace;")}>{a.ip}</div></div>
            <div style={s('font-size:12.5px;color:#516160;text-align:right;')}>{a.fecha}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
