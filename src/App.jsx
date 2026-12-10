import { useEffect, useState } from 'react';
import { Bell, ChevronDown, Menu, Plus, X } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { useBand } from './context/BandContext';
import Sidebar from './components/Sidebar';
import Modal from './components/Modal';
import AuthPage from './pages/AuthPage';
import Dashboard from './pages/Dashboard';
import LibraryPage from './pages/LibraryPage';
import RepertoirePage from './pages/RepertoirePage';
import MessagesPage from './pages/MessagesPage';
import CalendarPage from './pages/CalendarPage';
import ToolsPage from './pages/ToolsPage';
import ProfilePage from './pages/ProfilePage';
import PublicProfilePage from './pages/PublicProfilePage';
import PublicSongDetailPage from './pages/PublicSongDetailPage';
import PublicSongsPage from './pages/PublicSongsPage';

const pageTitles = {
  dashboard: 'Inicio', library: 'Biblioteca musical', repertoire: 'Repertorio activo',
  messages: 'Mensajes', calendar: 'Calendario', tools: 'Herramientas', profile: 'Mi perfil'
};

function getPublicRoute() {
  if (window.location.pathname === '/public/songs' || window.location.pathname === '/public/songs/') {
    return { type: 'public-songs' };
  }
  const profileMatch = window.location.pathname.match(/^\/profile\/([^/]+)\/?$/);
  if (profileMatch) return { type: 'profile', id: decodeURIComponent(profileMatch[1]) };
  const songMatch = window.location.pathname.match(/^\/song\/([^/]+)\/?$/);
  if (songMatch) return { type: 'song', id: decodeURIComponent(songMatch[1]) };
  return null;
}

export default function App() {
  const { user, loading, signOut, demoMode } = useAuth();
  const { activeBand, bands, switchBand, createBand, joinBand, loadingBands, notifications, events, remoteError } = useBand();
  const [publicRoute, setPublicRoute] = useState(getPublicRoute);
  const [page, setPage] = useState('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [modal, setModal] = useState('');
  const [bandName, setBandName] = useState('');
  const [bandDescription, setBandDescription] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [showNotifications, setShowNotifications] = useState(false);
  const [notificationsSeen, setNotificationsSeen] = useState(false);

  useEffect(() => {
    function syncPublicRoute() {
      setPublicRoute(getPublicRoute());
    }
    window.addEventListener('popstate', syncPublicRoute);
    return () => window.removeEventListener('popstate', syncPublicRoute);
  }, []);

  if (loading) return <div className="boot-screen"><div className="brand-mark"><span>BR</span></div><p>Preparando tu estudio...</p></div>;
  if (!user) {
    if (publicRoute?.type === 'song') return <PublicSongDetailPage songId={publicRoute.id} />;
    if (publicRoute?.type === 'public-songs') return <PublicSongsPage />;
    return <AuthPage />;
  }

  async function submitBand(event) {
    event.preventDefault(); setBusy(true); setFormError('');
    try {
      const created = await createBand(bandName, bandDescription);
      setBandName(''); setBandDescription(''); setModal(''); setNotice(created?.invite_code ? `Banda creada. Código de invitación: ${created.invite_code}` : 'Banda creada correctamente.');
    } catch (err) { setFormError(err.message); }
    finally { setBusy(false); }
  }

  async function submitJoin(event) {
    event.preventDefault(); setBusy(true); setFormError('');
    try {
      await joinBand(inviteCode);
      setInviteCode(''); setModal(''); setNotice('Te uniste a la banda.');
    } catch (err) { setFormError(err.message); }
    finally { setBusy(false); }
  }

  async function handleSignOut() {
    try { await signOut(); }
    catch (err) { setNotice(err.message); }
  }

  function navigatePage(nextPage) {
    if (publicRoute) {
      window.history.pushState({}, '', '/');
      setPublicRoute(null);
    }
    setPage(nextPage);
  }

  const pageContent = {
    dashboard: <Dashboard setPage={navigatePage} />,
    library: <LibraryPage />,
    repertoire: <RepertoirePage />,
    messages: <MessagesPage />,
    calendar: <CalendarPage />,
    tools: <ToolsPage />,
    profile: <ProfilePage onSignOut={handleSignOut} />
  }[page];
  const displayedPage = publicRoute?.type === 'profile'
    ? <PublicProfilePage userId={publicRoute.id} />
    : publicRoute?.type === 'song'
      ? <PublicSongDetailPage songId={publicRoute.id} />
      : publicRoute?.type === 'public-songs'
        ? <PublicSongsPage />
        : pageContent;
  const displayedTitle = publicRoute?.type === 'profile'
    ? 'Perfil público'
    : publicRoute?.type === 'song'
      ? 'Detalle de canción'
      : publicRoute?.type === 'public-songs'
        ? 'Canciones públicas'
      : pageTitles[page];

  return (
    <div className="app-shell">
      <Sidebar page={page} setPage={navigatePage} bands={bands} activeBand={activeBand} switchBand={switchBand} onCreateBand={() => { setFormError(''); setModal('create'); }} onJoinBand={() => { setFormError(''); setModal('join'); }} onSignOut={handleSignOut} mobileOpen={mobileOpen} closeMobile={() => setMobileOpen(false)} />
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="mobile-menu-button icon-button" onClick={() => setMobileOpen(true)} aria-label="Abrir menú"><Menu size={20} /></button><div className="breadcrumbs"><span>BandRoom</span><b>/</b><strong>{displayedTitle}</strong></div></div>
          <div className="topbar-actions"><div className="topbar-band"><span className="band-indicator" /> {activeBand?.name || 'Sin banda seleccionada'} <ChevronDown size={14} /></div><button className="icon-button notification-button" onClick={() => {setShowNotifications(true);setNotificationsSeen(true)}} aria-label="Ver notificaciones"><Bell size={18}/>{notifications.length>0&&!notificationsSeen&&<i className="notification-dot"/>}</button><button className="topbar-user" onClick={() => navigatePage('profile')}><span className="avatar top-avatar">{(user.user_metadata?.full_name || user.email || 'M')[0].toUpperCase()}</span><span><strong>{user.user_metadata?.full_name || user.email?.split('@')[0]}</strong><small>{demoMode ? 'MODO DEMO' : 'MÚSICO'}</small></span><ChevronDown size={14} /></button></div>
        </header>
        {loadingBands && <div className="loading-strip">Sincronizando tus bandas...</div>}
        {remoteError && <div className="no-band-strip" role="alert">{remoteError}</div>}
        {!activeBand && <div className="no-band-strip">Todavía no tienes bandas. Crea una o únete usando un código de invitación.</div>}
        {demoMode && <div className="demo-strip">Estás en modo demostración. Los datos se guardan en este navegador y no se comparten con otros dispositivos.</div>}
        {displayedPage}
        {notice && <div className="toast-note"><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Cerrar aviso"><X size={14} /></button></div>}
      </main>

      {showNotifications && <Modal title="Notificaciones" onClose={() => setShowNotifications(false)}><div className="notification-list">{notifications.length===0 && <p className="modal-help">No hay anuncios recientes de tu banda.</p>}{notifications.map(item=><article className="notification-item" key={item.id}><strong>{item.author || 'Anuncio de la banda'}</strong><p>{item.content}</p><small>{new Date(item.created_at).toLocaleString('es-CO')}</small></article>)}<h3>Próximos eventos</h3>{events.filter(item=>item.event_date>=new Date().toISOString().slice(0,10)).slice(0,4).map(item=><article className="notification-item" key={item.id}><strong>{item.title}</strong><p>{item.event_date} · {item.start_time}</p></article>)}</div></Modal>}
      {modal === 'create' && <Modal title="Crear una banda" onClose={() => setModal('')}><form className="modal-form" onSubmit={submitBand}><label>Nombre de la agrupación<input required value={bandName} onChange={(e) => setBandName(e.target.value)} placeholder="Ej. The Midnight Notes" /></label><label>Descripción<textarea rows="3" value={bandDescription} onChange={(e) => setBandDescription(e.target.value)} placeholder="Tipo de agrupación, estilo musical..." /></label>{formError && <p className="form-alert error-alert">{formError}</p>}<button className="primary-button form-submit" disabled={busy}>{busy ? 'Creando...' : 'Crear banda'} <Plus size={16} /></button></form></Modal>}
      {modal === 'join' && <Modal title="Unirme a una banda" onClose={() => setModal('')}><form className="modal-form" onSubmit={submitJoin}><p className="modal-help">Escribe el código de invitación que te compartió el administrador de la banda.</p><label>Código de invitación<input required value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())} placeholder="Ej. MIDNIGHT" /></label>{formError && <p className="form-alert error-alert">{formError}</p>}<button className="primary-button form-submit" disabled={busy}>{busy ? 'Uniéndote...' : 'Unirme a la banda'} <Plus size={16} /></button></form></Modal>}
    </div>
  );
}
