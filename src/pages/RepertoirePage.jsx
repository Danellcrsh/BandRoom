import { useMemo, useState } from 'react';
import { Circle, Music2, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useBand } from '../context/BandContext';
import { StatusPill } from './Dashboard';
import ConfirmDialog from '../components/ConfirmDialog';

const statuses = ['Por estudiar', 'En preparación', 'En ensayo', 'Lista para presentación'];
const leaderRoles = ['admin', 'director'];

export default function RepertoirePage() {
  const { songs, repertoire, updateRepertoire, removeFromRepertoire, activeBand, demoMode } = useBand();
  const [filter, setFilter] = useState('Todos');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);
  const canManageRepertoire = demoMode || leaderRoles.includes(activeBand?.role);
  const rows = useMemo(() => {
    const items = repertoire.map((entry) => {
      const song = entry.song || songs.find((item) => item.id === entry.song_id);
      return song ? { ...entry, song } : null;
    }).filter(Boolean);
    return filter === 'Todos' ? items : items.filter((item) => item.status === filter);
  }, [repertoire, songs, filter]);

  async function changeStatus(songId, status) {
    setError('');
    setNotice('');
    try { await updateRepertoire(songId, status); }
    catch (err) { setError(err.message); }
  }

  async function confirmRemove() {
    await removeFromRepertoire(removeTarget.song.id);
    setNotice(`${removeTarget.song.title} se quitó del repertorio activo. Sigue en el catálogo de canciones.`);
    setError('');
  }

  return (
    <div className="page-content">
      <div className="page-title-row"><div><span className="eyebrow">PLAN DE TRABAJO</span><h1>Repertorio activo</h1><p>El seguimiento de las canciones que está preparando tu banda.</p></div><div className="repertoire-total"><strong>{rows.length}</strong><span>OBRAS EN LISTA</span></div></div>
      <div className="repertoire-flow"><div className="flow-step"><span>01</span><strong>Por estudiar</strong></div><div className="flow-line" /><div className="flow-step"><span>02</span><strong>Preparación</strong></div><div className="flow-line" /><div className="flow-step"><span>03</span><strong>En ensayo</strong></div><div className="flow-line" /><div className="flow-step"><span>04</span><strong>Listo</strong></div></div>
      <div className="library-toolbar"><div className="filter-select"><SlidersHorizontal size={16} /><select value={filter} onChange={(e) => setFilter(e.target.value)}><option>Todos</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select></div><span className="results-count">{rows.length} canciones</span></div>
      {error && <p className="form-alert error-alert">{error}</p>}
      {notice && <p className="form-alert success-alert" role="status">{notice}</p>}
      {!canManageRepertoire && <p className="form-hint">Solo administradores y directores pueden modificar el repertorio activo.</p>}
      {rows.length ? <div className="panel repertoire-table">{rows.map(({ id, song, status }) => <div className="repertoire-table-row" key={id}><div className="song-cover"><Music2 size={18} /></div><div className="repertoire-song"><strong>{song.title}</strong><span>{song.composer || 'Compositor no registrado'} · {song.bpm || '—'} BPM · {song.time_signature || '—'}</span></div><StatusPill status={status} /><select aria-label={`Estado de ${song.title}`} value={status} disabled={!canManageRepertoire} onChange={(e) => changeStatus(song.id, e.target.value)}>{statuses.map((item) => <option key={item}>{item}</option>)}</select>{canManageRepertoire && <button className="icon-button danger-icon" aria-label={`Quitar ${song.title} del repertorio activo`} title="Quitar del repertorio activo" onClick={() => setRemoveTarget({ song })}><Trash2 size={15} /></button>}</div>)}</div> : <div className="empty-large"><Circle size={30} /><h3>Tu repertorio está vacío</h3><p>Agrega canciones desde la biblioteca y comienza a organizar los ensayos.</p></div>}
      {removeTarget && <ConfirmDialog title="¿Quitar del repertorio activo?" message={`“${removeTarget.song.title}” se quitará del repertorio de ${activeBand?.name || 'esta banda'}, pero seguirá en el catálogo de canciones.`} confirmLabel="Quitar del repertorio" busyLabel="Quitando..." onConfirm={confirmRemove} onCancel={() => setRemoveTarget(null)} />}
    </div>
  );
}
