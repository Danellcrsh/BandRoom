import { useEffect, useState } from 'react';
import { Disc3, Guitar, Mail, Music2, LockKeyhole, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AuthPage() {
  const { signIn, signUp, signInWithGoogle, resetPassword, enterDemo, isSupabaseConfigured } = useAuth();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const hashParams = new URLSearchParams(url.hash.slice(1));
    const callbackError = url.searchParams.get('error_description')
      || hashParams.get('error_description')
      || url.searchParams.get('error')
      || hashParams.get('error')
      || url.searchParams.get('error_code')
      || hashParams.get('error_code');

    if (!callbackError) return;

    setError(callbackError);
    ['error', 'error_code', 'error_description'].forEach((key) => {
      url.searchParams.delete(key);
      hashParams.delete(key);
    });
    url.hash = hashParams.toString();
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  async function submit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'signup') {
        await signUp(email, password, name);
        setNotice('Cuenta creada. Revisa tu correo para confirmar el registro.');
      } else if (mode === 'reset') {
        await resetPassword(email);
        setNotice('Te enviamos las instrucciones de recuperación a tu correo.');
      } else {
        await signIn(email, password);
      }
    } catch (err) {
      setError(err.message ?? 'No se pudo completar la solicitud.');
    } finally {
      setBusy(false);
    }
  }

  async function googleLogin() {
    setError('');
    try { await signInWithGoogle(); } catch (err) { setError(err.message); }
  }

  return (
    <main className="auth-screen">
      <div className="auth-visual">
        <div className="auth-visual-shade" />
        <div className="auth-visual-content">
          <div className="brand-lockup auth-brand"><div className="brand-mark"><Disc3 size={23} /></div><div><strong>BandRoom</strong><span>ENSAYOS Y REPERTORIO</span></div></div>
          <div className="auth-hero-copy">
            <div className="eyebrow">UN ESPACIO PARA TU MÚSICA</div>
            <h1>Organiza lo que<br /><em>ensayan juntos.</em></h1>
            <p>Ten las partituras, los ensayos y las ideas de tu banda en un mismo lugar.</p>
          </div>
          <div className="auth-note">Un lugar para preparar la siguiente tocada, concierto o ensayo.</div>
          <div className="auth-visual-footer"><span>ENSAYAR · ORGANIZAR · COMPARTIR</span><span>HECHO PARA MÚSICOS</span></div>
        </div>
      </div>

      <section className="auth-panel">
        <div className="auth-panel-inner">
          <div className="auth-mobile-brand"><Disc3 size={22} /> BandRoom</div>
          <div className="auth-heading">
            <span className="eyebrow">{mode === 'signup' ? 'ÚNETE A LA COMUNIDAD' : mode === 'reset' ? 'RECUPERA TU ACCESO' : 'BIENVENIDO DE VUELTA'}</span>
            <h2>{mode === 'signup' ? 'Crea tu cuenta' : mode === 'reset' ? 'Recuperar contraseña' : 'Inicia sesión'}</h2>
            <p>{mode === 'signup' ? 'Empieza a organizar tu vida musical.' : mode === 'reset' ? 'Te enviaremos un enlace a tu correo.' : 'Entra a tu espacio musical.'}</p>
          </div>

          {mode !== 'reset' && (
            <button className="google-button" type="button" onClick={googleLogin} disabled={!isSupabaseConfigured}>
              <span className="google-g" aria-hidden="true">G</span> Continuar con Google
            </button>
          )}
          {mode !== 'reset' && <div className="form-divider"><span /> o con tu correo <span /></div>}

          <form className="auth-form" onSubmit={submit}>
            {mode === 'signup' && <label>Nombre completo<input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tu nombre" required /></label>}
            <label>Correo electrónico<div className="input-with-icon"><Mail size={17} /><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tu@correo.com" required /></div></label>
            {mode !== 'reset' && <label>Contraseña<div className="input-with-icon"><LockKeyhole size={17} /><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" minLength="6" required /></div></label>}
            {mode === 'login' && <button className="text-link forgot-link" type="button" onClick={() => setMode('reset')}>¿Olvidaste tu contraseña?</button>}
            {error && <div className="form-alert error-alert">{error}</div>}
            {notice && <div className="form-alert success-alert">{notice}</div>}
            <button className="primary-button auth-submit" type="submit" disabled={busy}>{busy ? 'Procesando...' : mode === 'signup' ? 'Crear cuenta' : mode === 'reset' ? 'Enviar enlace' : 'Entrar'} <ArrowRight size={17} /></button>
          </form>

          {mode === 'reset' ? <button className="text-link auth-switch" onClick={() => setMode('login')}>Volver al inicio de sesión</button> : <p className="auth-switch">{mode === 'signup' ? '¿Ya tienes cuenta?' : '¿Todavía no tienes cuenta?'} <button className="text-link" onClick={() => { setError(''); setNotice(''); setMode(mode === 'signup' ? 'login' : 'signup'); }}>{mode === 'signup' ? 'Inicia sesión' : 'Regístrate'}</button></p>}
          {mode === 'login' && <p className="auth-switch"><a className="text-link" href="/public/songs">Explorar canciones públicas</a></p>}

          {!isSupabaseConfigured && (
            <div className="demo-box"><div><Music2 size={17} /><span>¿Solo quieres probar?</span></div><p>Entra al modo demo. Los datos se guardan en este navegador.</p><button type="button" onClick={enterDemo}>Entrar a demo <ArrowRight size={15} /></button></div>
          )}
          <div className="auth-legal"><Guitar size={14} /> Hecho para músicos y agrupaciones.</div>
        </div>
      </section>
    </main>
  );
}
