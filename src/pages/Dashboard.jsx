import { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarDays, Check, Copy, Disc3, Music2, Radio, TrendingUp, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBand } from '../context/BandContext';
import { formatTime } from '../lib/format';

export default function Dashboard({ setPage }) {
  const { user } = useAuth();
  const { activeBand, bands, songs, events, repertoire, messages, getBandInviteCode } = useBand();
  const [inviteCode, setInviteCode] = useState('');
  const [inviteError, setInviteError] = useState('');
  const [loadingInvite, setLoadingInvite] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [copied, setCopied] = useState(false);
  const nextEvents = [...events].filter((event) => event.event_date >= new Date().toISOString().slice(0, 10)).sort((a, b) => a.event_date.localeCompare(b.event_date)).slice(0, 3);
  const readyCount = repertoire.filter((item) => item.status === 'Lista para presentación').length;
  const latestMessage = messages[messages.length - 1];
  const isBandCreator = activeBand?.created_by === user?.id;
const activeBandRole = String(activeBand?.role ?? '').trim().toLowerCase();

const canViewInviteCode =
  isBandCreator || ['admin', 'administrador'].includes(activeBandRole);

  useEffect(() => {
    setInviteCode('');
    setInviteError('');
    setCopyError('');
    setCopied(false);
  }, [activeBand?.id]);

  async function revealInviteCode() {
    if (!activeBand) return;
    setLoadingInvite(true);
    setInviteError('');
    setCopyError('');
    setCopied(false);
    try {
      setInviteCode(await getBandInviteCode(activeBand.id));
    } catch (error) {
      setInviteError(error.message || 'No se pudo consultar el código de invitación.');
    } finally {
      setLoadingInvite(false);
    }
  }

  async function copyInviteCode() {
    try {
      if (!navigator.clipboard) throw new Error('El navegador no permite copiar al portapapeles.');
      await navigator.clipboard.writeText(inviteCode);
      setCopyError('');
      setCopied(true);
    } catch (error) {
      setCopyError(error.message || 'No se pudo copiar el código.');
      setCopied(false);
    }
  }

  return (
    <div className="page-content dashboard-page">
      <section className="welcome-banner">
        <div className="welcome-copy">
          <div className="eyebrow">BANDA SELECCIONADA</div>
          <h1>Tu banda, al día.<br /><em>Sin perder el ritmo.</em></h1>
          <p>{activeBand ? activeBand.description || 'Repertorio, ensayos y mensajes en un mismo espacio.' : 'Crea una banda para empezar a organizar tu música.'}</p>
          <button className="primary-button" onClick={() => setPage('library')}>Abrir biblioteca <ArrowUpRight size={16} /></button>
        </div>
        <div className="welcome-art">
          <div className="welcome-ring ring-one" /><div className="welcome-ring ring-two" />
          <div className="record-disc"><div className="record-label"><DiscLabel /></div></div>
          <div className="art-caption"><Radio size={14} /> REPERTORIO Y ENSAYOS</div>
        </div>
      </section>

      <div className="section-heading stats-heading"><div><span className="eyebrow">VISTA GENERAL</span><h2>Tu actividad musical</h2></div></div>
      <section className="stats-grid">
        <StatCard icon={Users} label="Mis bandas" value={bands.length} foot="Agrupaciones activas" />
        <StatCard icon={Music2} label="Canciones" value={songs.length} foot="En esta biblioteca" />
        <StatCard icon={TrendingUp} label="En repertorio" value={repertoire.length} foot={`${readyCount} listas para tocar`} />
        <StatCard icon={CalendarDays} label="Próximos eventos" value={nextEvents.length} foot="En la agenda" />
      </section>

      {canViewInviteCode && <section className="panel band-invitation-panel">
        <div className="panel-heading"><div><span className="eyebrow">INFORMACIÓN DE LA BANDA</span><h3>Código de invitación</h3></div></div>
        <div className="band-invitation-content">
          <div>
            <p className="muted-copy">Comparte este código para que otros músicos puedan unirse.</p>
            {inviteCode && <code className="band-invitation-code" aria-live="polite">{inviteCode}</code>}
            {inviteError && <p className="form-alert error-alert" role="alert">{inviteError}</p>}
            {copyError && <p className="form-alert error-alert" role="alert">{copyError}</p>}
          </div>
          <div className="band-invitation-actions">
            {!inviteCode
              ? <button className="primary-button" onClick={revealInviteCode} disabled={loadingInvite}>{loadingInvite ? 'Consultando...' : 'Ver código de invitación'}</button>
              : <button className="primary-button" onClick={copyInviteCode}><>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Copiado' : 'Copiar código'}</></button>}
          </div>
        </div>
      </section>}

      <div className="dashboard-columns">
        <section className="panel next-events-panel">
          <div className="panel-heading"><div><span className="eyebrow">LO QUE VIENE</span><h3>Próximos ensayos</h3></div><button className="quiet-button" onClick={() => setPage('calendar')}>Ver calendario <ArrowUpRight size={15} /></button></div>
          {nextEvents.length ? <div className="event-list">{nextEvents.map((event) => <div className="event-row" key={event.id}><div className="event-date"><strong>{new Date(`${event.event_date}T12:00:00`).getDate()}</strong><span>{new Date(`${event.event_date}T12:00:00`).toLocaleDateString('es-CO', { month: 'short' }).replace('.', '')}</span></div><div className="event-details"><strong>{event.title}</strong><span>{event.location || 'Lugar por definir'} · {formatTime(event.start_time)}</span></div><span className="event-kind">{event.event_type}</span></div>)}</div> : <EmptyState text="No hay eventos próximos." action="Abrir calendario" onClick={() => setPage('calendar')} />}
        </section>
        <section className="panel activity-panel">
          <div className="panel-heading"><div><span className="eyebrow">COMUNICACIÓN</span><h3>Último mensaje</h3></div></div>
          {latestMessage ? <div className="latest-message"><div className="avatar small-avatar">{(latestMessage.author || 'M')[0]}</div><div><strong>{latestMessage.author || 'Músico'}</strong><p>{latestMessage.content}</p><span>{latestMessage.kind === 'announcement' ? 'Anuncio importante' : 'Mensaje de la banda'}</span></div></div> : <p className="muted-copy">Todavía no hay mensajes. Puedes dejar aquí el primer aviso.</p>}
          <button className="quiet-button full-quiet" onClick={() => setPage('messages')}>Ir a mensajes <ArrowUpRight size={15} /></button>
        </section>
      </div>

      <section className="panel quick-repertoire">
        <div className="panel-heading"><div><span className="eyebrow">EN PREPARACIÓN</span><h3>Repertorio activo</h3></div><button className="quiet-button" onClick={() => setPage('repertoire')}>Ver repertorio <ArrowUpRight size={15} /></button></div>
        {repertoire.length ? <div className="repertoire-preview">{repertoire.slice(0, 4).map((item) => { const song = songs.find((entry) => entry.id === item.song_id) || item.song; return song ? <div className="repertoire-preview-row" key={item.id}><div className="song-cover"><Music2 size={18} /></div><div className="song-preview-text"><strong>{song.title}</strong><span>{song.composer || 'Compositor no registrado'} · {song.bpm || '—'} BPM</span></div><StatusPill status={item.status} /></div> : null; })}</div> : <EmptyState text="Todavía no hay canciones en el repertorio." action="Explorar biblioteca" onClick={() => setPage('library')} />}
      </section>
    </div>
  );
}

function DiscLabel() { return <span><Disc3 size={28} strokeWidth={1.6} /></span>; }
function StatCard({ icon: Icon, label, value, foot }) { return <article className="stat-card"><div className="stat-card-top"><span>{label}</span><Icon size={18} /></div><strong>{value}</strong><small>{foot}</small></article>; }
function EmptyState({ text, action, onClick }) { return <div className="empty-state"><p>{text}</p><button className="quiet-button" onClick={onClick}>{action} <ArrowUpRight size={14} /></button></div>; }
export function StatusPill({ status }) { const className = status === 'Lista para presentación' ? 'ready' : status === 'En ensayo' ? 'rehearsal' : status === 'En preparación' ? 'preparing' : 'pending'; return <span className={`status-pill ${className}`}>{status}</span>; }
