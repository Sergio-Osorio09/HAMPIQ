import { Box } from '@/components/Box'
import { Toggle } from '@/components/Toggle'
import { s } from '@/lib/style'
import { useModalA11y } from '@/lib/useModalA11y'
import { useStore } from '@/store/useStore'

const PFIELD = 'width:100%;border:1.5px solid #e6eeed;border-radius:10px;padding:12px 14px;font-size:14px;background:#fbfcfc;'
const PRIV = 'display:flex;align-items:center;gap:10px;border:1px solid #eaeeed;background:#fbfcfc;border-radius:11px;padding:13px 15px;cursor:pointer;font-size:13.5px;font-weight:600;color:#0f211f;'
const MODAL_FIELD = 'width:100%;border:1.5px solid #d4e0de;border-radius:10px;padding:12px 14px;font-size:15px;background:#fff;'
const FOCUS = 'border-color:#0d7d74;box-shadow:0 0 0 3px #0d7d7422;'

export function Profile() {
  const {
    profile, vitals, session, history, pgo, toggleProfile,
    openMfaModal, closeMfaModal, setMfaCode, submitMfaModal, mfaModal,
    openPwModal, closePwModal, setPw, submitPw, pwModal, showToast,
    openDeactivate, closeDeactivate, setDeactivatePw, submitDeactivate, deactivateModal,
    openVerifyEmail, closeVerifyEmail, setVerifyEmailCode, submitVerifyEmail, verifyEmailModal,
  } = useStore()
  const alergiasStr = vitals.alergias.join(', ') || '—'
  const enfermedadesStr = vitals.enfermedades.join(', ') || '—'
  const nombre = session ? `${session.nombres} ${session.apellidos}` : ''
  const iniciales = session ? ((session.nombres || ' ')[0] + (session.apellidos || ' ')[0]).toUpperCase() : 'HQ'

  // Accesibilidad de los modales (foco atrapado + Escape); se activan al abrir cada uno.
  const pwRef = useModalA11y(!!pwModal, closePwModal)
  const mfaRef = useModalA11y(!!mfaModal, closeMfaModal)
  const deactRef = useModalA11y(!!deactivateModal, closeDeactivate)
  const verifyRef = useModalA11y(!!verifyEmailModal, closeVerifyEmail)

  const descargarHistorial = () => {
    const payload = { paciente: nombre, dni: session?.dni, generado: new Date().toISOString(), historial: history }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `historial-hampiq-${session?.dni ?? 'paciente'}.json`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Historial descargado como archivo JSON.', 'ok')
  }

  return (
    <div data-testid="patient-profile" style={s('animation:hq-fade .35s ease both;max-width:820px;')}>
      <h1 style={s('font-size:30px;font-weight:800;letter-spacing:-.025em;margin:0 0 6px;')}>Mi perfil</h1>
      <p style={s('font-size:14.5px;color:#516160;margin:0 0 24px;')}>Gestiona tu identidad, tus datos médicos base, tu seguridad y tus preferencias.</p>

      <div style={s('background:#fff;border:1px solid #eaeeed;border-radius:18px;padding:24px;margin-bottom:16px;box-shadow:0 1px 2px rgba(15,33,31,.03);')}>
        <div style={s('display:flex;align-items:center;gap:16px;margin-bottom:22px;')}>
          <div style={s('width:64px;height:64px;border-radius:50%;background:linear-gradient(150deg,#0d7d74,#0a5c55);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:22px;')}>{iniciales}</div>
          <div style={s('flex:1;')}><div style={s('font-size:20px;font-weight:800;')}>{nombre}</div><div style={s('display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px;color:#8a9a98;')}>DNI {session?.dni} <span style={s('font-size:11px;font-weight:700;background:#e7f3f1;color:#0a5c55;padding:3px 8px;border-radius:6px;')}>✓ Verificado con RENIEC</span>{session?.correoVerificado
            ? <span data-testid="email-verified-badge" style={s('font-size:11px;font-weight:700;background:#e7f3f1;color:#0a5c55;padding:3px 8px;border-radius:6px;')}>✓ Correo verificado</span>
            : <button data-testid="email-verify-cta" onClick={() => void openVerifyEmail()} style={s('font-size:11px;font-weight:700;background:#fff7e8;color:#9a6700;border:1px solid #f3e2bf;padding:3px 8px;border-radius:6px;cursor:pointer;')}>⚠ Correo sin verificar — Verificar ahora</button>}</div></div>
        </div>
        <div className="hq-grid" style={s('display:grid;grid-template-columns:1fr 1fr;gap:16px;')}>
          <div><label style={s('display:block;font-size:12px;font-weight:600;color:#8a9a98;margin-bottom:6px;')}>Correo electrónico</label><input value={profile.correo} readOnly style={s(PFIELD)} /></div>
          <div><label style={s('display:block;font-size:12px;font-weight:600;color:#8a9a98;margin-bottom:6px;')}>Teléfono</label><input value={profile.telefono} readOnly style={s(PFIELD)} /></div>
          <div style={s('grid-column:span 2;')}><label style={s('display:block;font-size:12px;font-weight:600;color:#8a9a98;margin-bottom:6px;')}>Dirección</label><input value={profile.direccion} readOnly style={s(PFIELD)} /></div>
        </div>
      </div>

      <div className="hq-grid" style={s('display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px;')}>
        <div style={s('background:#fff;border:1px solid #eaeeed;border-radius:18px;padding:22px;box-shadow:0 1px 2px rgba(15,33,31,.03);')}>
          <div style={s('font-size:12.5px;font-weight:700;letter-spacing:.04em;color:#0f211f;margin-bottom:16px;')}>🩺 DATOS MÉDICOS BASE</div>
          <div style={s('display:flex;flex-direction:column;gap:13px;')}>
            <div style={s('display:flex;justify-content:space-between;')}><span style={s('font-size:13.5px;color:#516160;')}>Grupo sanguíneo</span><span style={s('font-size:13.5px;font-weight:700;color:#c0202f;')}>{vitals.sangre}</span></div>
            <div style={s('display:flex;justify-content:space-between;gap:12px;')}><span style={s('font-size:13.5px;color:#516160;')}>Alergias</span><span style={s('font-size:13.5px;font-weight:600;text-align:right;')}>{alergiasStr}</span></div>
            <div style={s('display:flex;justify-content:space-between;gap:12px;')}><span style={s('font-size:13.5px;color:#516160;')}>Enfermedades</span><span style={s('font-size:13.5px;font-weight:600;text-align:right;')}>{enfermedadesStr}</span></div>
            <div style={s('display:flex;justify-content:space-between;gap:12px;')}><span style={s('font-size:13.5px;color:#516160;')}>Contacto emergencia</span><span style={s('font-size:13.5px;font-weight:600;text-align:right;')}>{vitals.contacto.nombre}</span></div>
          </div>
        </div>
        <div style={s('background:#fff;border:1px solid #eaeeed;border-radius:18px;padding:22px;box-shadow:0 1px 2px rgba(15,33,31,.03);')}>
          <div style={s('font-size:12.5px;font-weight:700;letter-spacing:.04em;color:#0f211f;margin-bottom:16px;')}>🔒 SEGURIDAD</div>
          <div style={s('display:flex;flex-direction:column;gap:8px;')}>
            <button data-testid="profile-change-password" onClick={openPwModal} style={s('display:flex;align-items:center;justify-content:space-between;width:100%;border:1px solid #eaeeed;background:#fbfcfc;border-radius:11px;padding:13px 15px;cursor:pointer;font-size:13.5px;font-weight:600;color:#0f211f;')}>Cambiar contraseña <span style={s('color:#8a9a98;')}>→</span></button>
            <div style={s('display:flex;align-items:center;justify-content:space-between;border:1px solid #eaeeed;border-radius:11px;padding:13px 15px;')}>
              <div><div style={s('font-size:13.5px;font-weight:600;')}>Verificación en dos pasos</div><div style={s('font-size:11.5px;color:#8a9a98;')}>{profile.mfa ? 'Activa · se pedirá un código al iniciar sesión' : 'Código adicional al iniciar sesión'}</div></div>
              <Toggle on={profile.mfa} onClick={openMfaModal} testId="profile-mfa-toggle" />
            </div>
            <button onClick={() => pgo('audit')} style={s('display:flex;align-items:center;justify-content:space-between;width:100%;border:1px solid #eaeeed;background:#fbfcfc;border-radius:11px;padding:13px 15px;cursor:pointer;font-size:13.5px;font-weight:600;color:#0f211f;')}>Sesiones y dispositivos <span style={s('color:#8a9a98;')}>→</span></button>
          </div>
        </div>
      </div>

      <div style={s('background:#fff;border:1px solid #eaeeed;border-radius:18px;padding:22px;margin-bottom:16px;box-shadow:0 1px 2px rgba(15,33,31,.03);')}>
        <div style={s('font-size:12.5px;font-weight:700;letter-spacing:.04em;color:#0f211f;margin-bottom:8px;')}>🔔 PREFERENCIAS DE NOTIFICACIÓN</div>
        <div style={s('font-size:12.5px;color:#8a9a98;margin-bottom:16px;')}>Te avisamos cuando alguien accede a tu historial.</div>
        <div style={s('display:flex;flex-direction:column;')}>
          <div style={s('display:flex;align-items:center;justify-content:space-between;padding:13px 0;border-bottom:1px solid #f5f7f6;')}><span style={s('font-size:14px;font-weight:500;')}>Correo electrónico</span><Toggle on={profile.notifEmail} onClick={() => toggleProfile('notifEmail')} /></div>
          <div style={s('display:flex;align-items:center;justify-content:space-between;padding:13px 0;border-bottom:1px solid #f5f7f6;')}><span style={s('font-size:14px;font-weight:500;')}>SMS</span><Toggle on={profile.notifSMS} onClick={() => toggleProfile('notifSMS')} /></div>
          <div style={s('display:flex;align-items:center;justify-content:space-between;padding:13px 0;')}><span style={s('font-size:14px;font-weight:500;')}>Notificaciones push</span><Toggle on={profile.notifPush} onClick={() => toggleProfile('notifPush')} /></div>
        </div>
      </div>

      <div style={s('background:#fff;border:1px solid #eaeeed;border-radius:18px;padding:22px;box-shadow:0 1px 2px rgba(15,33,31,.03);')}>
        <div style={s('font-size:12.5px;font-weight:700;letter-spacing:.04em;color:#0f211f;margin-bottom:16px;')}>🛡️ PRIVACIDAD Y DATOS</div>
        <div className="hq-grid" style={s('display:grid;grid-template-columns:1fr 1fr;gap:10px;')}>
          <button data-testid="profile-download" onClick={descargarHistorial} style={s(PRIV)}>📥 Descargar mi historial</button>
          <button data-testid="profile-consents" onClick={() => pgo('share')} style={s(PRIV)}>📋 Gestionar consentimientos</button>
          <button onClick={() => pgo('card')} style={s(PRIV)}>🚑 Configurar modo emergencia</button>
          <button data-testid="profile-deactivate" onClick={openDeactivate} style={s('display:flex;align-items:center;gap:10px;border:1px solid #f0d0d4;background:#fff;border-radius:11px;padding:13px 15px;cursor:pointer;font-size:13.5px;font-weight:600;color:#c0202f;')}>⚠️ Desactivar cuenta</button>
        </div>
      </div>

      {pwModal && (
        <div onClick={closePwModal} style={s('position:fixed;inset:0;background:rgba(15,33,31,.45);display:flex;align-items:center;justify-content:center;z-index:60;padding:20px;')}>
          <div data-testid="pw-modal" ref={pwRef} role="dialog" aria-modal="true" aria-label="Cambiar contraseña" onClick={(e) => e.stopPropagation()} style={s('background:#fff;border-radius:18px;padding:26px;width:100%;max-width:420px;box-shadow:0 30px 70px -20px rgba(10,59,55,.4);animation:hq-pop .25s ease both;')}>
            <h2 style={s('font-size:20px;font-weight:800;margin:0 0 4px;')}>Cambiar contraseña</h2>
            <p style={s('font-size:13.5px;color:#516160;margin:0 0 20px;')}>Ingresa tu contraseña actual y la nueva (mínimo 8 caracteres).</p>
            <label style={s('display:block;font-size:13px;font-weight:600;margin-bottom:7px;')}>Contraseña actual</label>
            <Box as="input" data-testid="pw-actual" type="password" value={pwModal.actual} onChange={(e) => setPw('actual', e.target.value)} css={MODAL_FIELD + 'margin-bottom:14px;'} focus={FOCUS} />
            <label style={s('display:block;font-size:13px;font-weight:600;margin-bottom:7px;')}>Nueva contraseña</label>
            <Box as="input" data-testid="pw-nueva" type="password" value={pwModal.nueva} onChange={(e) => setPw('nueva', e.target.value)} css={MODAL_FIELD + 'margin-bottom:14px;'} focus={FOCUS} />
            <label style={s('display:block;font-size:13px;font-weight:600;margin-bottom:7px;')}>Confirmar nueva contraseña</label>
            <Box as="input" data-testid="pw-confirma" type="password" value={pwModal.confirma} onChange={(e) => setPw('confirma', e.target.value)} css={MODAL_FIELD + 'margin-bottom:18px;'} focus={FOCUS} />
            {pwModal.error && <div style={s('background:#fdeaec;border:1px solid #f5c9ce;color:#c0202f;font-size:13px;padding:10px 13px;border-radius:9px;margin-bottom:14px;')}><span data-testid="pw-error">{pwModal.error}</span></div>}
            <div style={s('display:flex;gap:10px;')}>
              <button onClick={closePwModal} style={s('flex:1;border:1.5px solid #d4e0de;background:#fff;color:#516160;font-size:14px;font-weight:600;padding:12px;border-radius:10px;cursor:pointer;')}>Cancelar</button>
              <button data-testid="pw-submit" onClick={submitPw} disabled={pwModal.loading} style={s('flex:1;border:none;background:#0d7d74;color:#fff;font-size:14px;font-weight:700;padding:12px;border-radius:10px;cursor:pointer;')}>{pwModal.loading ? 'Guardando…' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}

      {mfaModal && (
        <div onClick={closeMfaModal} style={s('position:fixed;inset:0;background:rgba(15,33,31,.45);display:flex;align-items:center;justify-content:center;z-index:60;padding:20px;')}>
          <div data-testid="mfa-modal" ref={mfaRef} role="dialog" aria-modal="true" aria-label="Verificación en dos pasos" onClick={(e) => e.stopPropagation()} style={s('background:#fff;border-radius:18px;padding:26px;width:100%;max-width:420px;box-shadow:0 30px 70px -20px rgba(10,59,55,.4);animation:hq-pop .25s ease both;')}>
            {mfaModal.mode === 'enroll' ? (
              <>
                <h2 style={s('font-size:20px;font-weight:800;margin:0 0 4px;')}>Activar verificación en dos pasos</h2>
                <p style={s('font-size:13.5px;color:#516160;margin:0 0 18px;')}>Escanea el código QR con tu app (Google Authenticator, Authy…) e ingresa el código de 6 dígitos para confirmar.</p>
                {mfaModal.loading && !mfaModal.qr
                  ? <div style={s('text-align:center;color:#0d7d74;font-weight:600;padding:30px;')}>Generando código…</div>
                  : (
                    <>
                      {mfaModal.qr && <div style={s('display:flex;justify-content:center;margin-bottom:14px;')}><img src={mfaModal.qr} alt="QR MFA" width={180} height={180} style={s('border:1px solid #eaeeed;border-radius:12px;')} /></div>}
                      {mfaModal.secret && <div style={s('text-align:center;font-size:12px;color:#8a9a98;margin-bottom:16px;')}>o ingresa la clave manual:<br /><strong data-testid="mfa-secret" style={s("font-family:'JetBrains Mono',monospace;font-size:13px;color:#0f211f;word-break:break-all;")}>{mfaModal.secret}</strong></div>}
                    </>
                  )}
                <label style={s('display:block;font-size:13px;font-weight:600;margin-bottom:7px;')}>Código de 6 dígitos</label>
                <Box as="input" data-testid="mfa-modal-code" value={mfaModal.code} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" maxLength={6} placeholder="000000"
                  css={MODAL_FIELD + "font-family:'JetBrains Mono',monospace;letter-spacing:.3em;text-align:center;font-size:20px;margin-bottom:16px;"} focus={FOCUS} />
              </>
            ) : (
              <>
                <h2 style={s('font-size:20px;font-weight:800;margin:0 0 4px;')}>Desactivar verificación en dos pasos</h2>
                <p style={s('font-size:13.5px;color:#516160;margin:0 0 18px;')}>Ingresa un código actual de tu app para confirmar la desactivación.</p>
                <label style={s('display:block;font-size:13px;font-weight:600;margin-bottom:7px;')}>Código de 6 dígitos</label>
                <Box as="input" data-testid="mfa-modal-code" value={mfaModal.code} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" maxLength={6} placeholder="000000"
                  css={MODAL_FIELD + "font-family:'JetBrains Mono',monospace;letter-spacing:.3em;text-align:center;font-size:20px;margin-bottom:16px;"} focus={FOCUS} />
              </>
            )}
            {mfaModal.error && <div style={s('background:#fdeaec;border:1px solid #f5c9ce;color:#c0202f;font-size:13px;padding:10px 13px;border-radius:9px;margin-bottom:14px;')}><span data-testid="mfa-modal-error">{mfaModal.error}</span></div>}
            <div style={s('display:flex;gap:10px;')}>
              <button onClick={closeMfaModal} style={s('flex:1;border:1.5px solid #d4e0de;background:#fff;color:#516160;font-size:14px;font-weight:600;padding:12px;border-radius:10px;cursor:pointer;')}>Cancelar</button>
              <button data-testid="mfa-modal-submit" onClick={submitMfaModal} disabled={mfaModal.loading} style={s('flex:1;border:none;background:#0d7d74;color:#fff;font-size:14px;font-weight:700;padding:12px;border-radius:10px;cursor:pointer;')}>{mfaModal.loading ? 'Procesando…' : (mfaModal.mode === 'enroll' ? 'Activar' : 'Desactivar')}</button>
            </div>
          </div>
        </div>
      )}

      {deactivateModal && (
        <div onClick={closeDeactivate} style={s('position:fixed;inset:0;background:rgba(15,33,31,.45);display:flex;align-items:center;justify-content:center;z-index:60;padding:20px;')}>
          <div data-testid="deactivate-modal" ref={deactRef} role="dialog" aria-modal="true" aria-label="Desactivar cuenta" onClick={(e) => e.stopPropagation()} style={s('background:#fff;border-radius:18px;padding:26px;width:100%;max-width:420px;box-shadow:0 30px 70px -20px rgba(10,59,55,.4);animation:hq-pop .25s ease both;')}>
            <h2 style={s('font-size:20px;font-weight:800;margin:0 0 4px;color:#c0202f;')}>Desactivar cuenta</h2>
            <p style={s('font-size:13.5px;color:#516160;margin:0 0 18px;line-height:1.5;')}>Tu cuenta quedará inactiva y no podrás iniciar sesión. Un administrador puede reactivarla más tarde. Ingresa tu contraseña para confirmar.</p>
            <label style={s('display:block;font-size:13px;font-weight:600;margin-bottom:7px;')}>Contraseña</label>
            <Box as="input" data-testid="deactivate-password" type="password" value={deactivateModal.password} onChange={(e) => setDeactivatePw(e.target.value)} css={MODAL_FIELD + 'margin-bottom:16px;'} focus={FOCUS} />
            {deactivateModal.error && <div style={s('background:#fdeaec;border:1px solid #f5c9ce;color:#c0202f;font-size:13px;padding:10px 13px;border-radius:9px;margin-bottom:14px;')}><span data-testid="deactivate-error">{deactivateModal.error}</span></div>}
            <div style={s('display:flex;gap:10px;')}>
              <button onClick={closeDeactivate} style={s('flex:1;border:1.5px solid #d4e0de;background:#fff;color:#516160;font-size:14px;font-weight:600;padding:12px;border-radius:10px;cursor:pointer;')}>Cancelar</button>
              <button data-testid="deactivate-submit" onClick={submitDeactivate} disabled={deactivateModal.loading} style={s('flex:1;border:none;background:#c0202f;color:#fff;font-size:14px;font-weight:700;padding:12px;border-radius:10px;cursor:pointer;')}>{deactivateModal.loading ? 'Desactivando…' : 'Desactivar cuenta'}</button>
            </div>
          </div>
        </div>
      )}

      {verifyEmailModal && (
        <div onClick={closeVerifyEmail} style={s('position:fixed;inset:0;background:rgba(15,33,31,.45);display:flex;align-items:center;justify-content:center;z-index:60;padding:20px;')}>
          <div data-testid="verify-email-modal" ref={verifyRef} role="dialog" aria-modal="true" aria-label="Verificar correo" onClick={(e) => e.stopPropagation()} style={s('background:#fff;border-radius:18px;padding:26px;width:100%;max-width:420px;box-shadow:0 30px 70px -20px rgba(10,59,55,.4);animation:hq-pop .25s ease both;')}>
            <h2 style={s('font-size:20px;font-weight:800;margin:0 0 4px;')}>Verificar correo electrónico</h2>
            <p style={s('font-size:13.5px;color:#516160;margin:0 0 16px;')}>{verifyEmailModal.info || `Enviamos un código de 6 dígitos a ${profile.correo}.`}</p>
            {verifyEmailModal.demoCode && (
              <div style={s('background:#fff7e8;border:1px solid #f3e2bf;border-radius:10px;padding:11px 14px;margin-bottom:14px;')}>
                <div style={s('font-size:10.5px;font-weight:700;color:#9a6700;letter-spacing:.06em;margin-bottom:4px;')}>MODO DEMO — CÓDIGO RECIBIDO “POR CORREO”</div>
                <div data-testid="verify-email-democode" style={s("font-family:'JetBrains Mono',monospace;font-size:16px;font-weight:700;letter-spacing:.2em;")}>{verifyEmailModal.demoCode}</div>
              </div>
            )}
            <label style={s('display:block;font-size:13px;font-weight:600;margin-bottom:7px;')}>Código de 6 dígitos</label>
            <Box as="input" data-testid="verify-email-code" value={verifyEmailModal.code} onChange={(e) => setVerifyEmailCode(e.target.value)} inputMode="numeric" maxLength={6} placeholder="000000"
              css={MODAL_FIELD + "font-family:'JetBrains Mono',monospace;letter-spacing:.3em;text-align:center;font-size:20px;margin-bottom:16px;"} focus={FOCUS} />
            {verifyEmailModal.error && <div style={s('background:#fdeaec;border:1px solid #f5c9ce;color:#c0202f;font-size:13px;padding:10px 13px;border-radius:9px;margin-bottom:14px;')}><span data-testid="verify-email-error">{verifyEmailModal.error}</span></div>}
            <div style={s('display:flex;gap:10px;')}>
              <button onClick={closeVerifyEmail} style={s('flex:1;border:1.5px solid #d4e0de;background:#fff;color:#516160;font-size:14px;font-weight:600;padding:12px;border-radius:10px;cursor:pointer;')}>Cancelar</button>
              <button data-testid="verify-email-submit" onClick={submitVerifyEmail} disabled={verifyEmailModal.loading} style={s('flex:1;border:none;background:#0d7d74;color:#fff;font-size:14px;font-weight:700;padding:12px;border-radius:10px;cursor:pointer;')}>{verifyEmailModal.loading ? 'Verificando…' : 'Verificar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
