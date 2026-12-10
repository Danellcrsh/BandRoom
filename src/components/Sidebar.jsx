import {
  CalendarDays, Disc3, FolderOpen, LayoutDashboard, LogOut, MessageCircle,
  Music2, Settings2, Users, Wrench
} from 'lucide-react';

const navItems = [
  { id: 'dashboard', label: 'Inicio', icon: LayoutDashboard },
  { id: 'library', label: 'Biblioteca', icon: FolderOpen },
  { id: 'repertoire', label: 'Repertorio activo', icon: Music2 },
  { id: 'messages', label: 'Mensajes', icon: MessageCircle },
  { id: 'calendar', label: 'Calendario', icon: CalendarDays },
  { id: 'tools', label: 'Herramientas', icon: Wrench }
];

export default function Sidebar({ page, setPage, bands, activeBand, switchBand, onCreateBand, onJoinBand, onSignOut, mobileOpen, closeMobile }) {
  return (
    <>
      {mobileOpen && <button className="mobile-scrim" onClick={closeMobile} aria-label="Cerrar menú" />}
      <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><Disc3 size={23} /></div>
          <div><strong>BandRoom</strong><span>ENSAYOS Y REPERTORIO</span></div>
        </div>

        <div className="side-label">TU AGRUPACIÓN</div>
        <label className="band-select-label" htmlFor="band-select">Banda activa</label>
        <select id="band-select" className="band-select" value={activeBand?.id ?? ''} onChange={(e) => switchBand(e.target.value)} disabled={!bands.length}>
          {!bands.length && <option value="">Sin agrupaciones</option>}
          {bands.map((band) => <option key={band.id} value={band.id}>{band.name}</option>)}
        </select>
        <div className="band-actions">
          <button type="button" onClick={onCreateBand}>+ Crear banda</button>
          <button type="button" onClick={onJoinBand}>Unirme con código</button>
        </div>

        <div className="side-label nav-label">NAVEGACIÓN</div>
        <nav className="side-nav" aria-label="Navegación principal">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${page === id ? 'active' : ''}`} onClick={() => { setPage(id); closeMobile(); }}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {id === 'messages' && <i className="nav-dot" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button className={`nav-item ${page === 'profile' ? 'active' : ''}`} onClick={() => { setPage('profile'); closeMobile(); }}><Users size={18} /><span>Mi perfil</span></button>
          <button className="nav-item" onClick={onSignOut}><LogOut size={18} /><span>Cerrar sesión</span></button>
          <div className="version-label"><Settings2 size={13} /> BANDROOM · PROYECTO CS50</div>
        </div>
      </aside>
    </>
  );
}
