import { useEffect, useMemo, useState } from 'react';
import { Search, Plus, Music2, ExternalLink, SlidersHorizontal, X, FolderPlus, ListMusic, Heart, Pencil, Trash2, FileUp, Eye, Download } from 'lucide-react';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import PdfViewer from '../components/PdfViewer';
import { useAuth } from '../context/AuthContext';
import { useBand } from '../context/BandContext';
import { getScoreFileName, resolveScoreUrl } from '../lib/scoreFiles';
import { supabase } from '../lib/supabase';

const emptyForm = { title: '', composer: '', bpm: '120', time_signature: '4/4', musical_key: '', instrument: '', difficulty: 'Intermedio', reference_url: '', visibility: 'private', folder_id: '' };
const leaderRoles = ['admin', 'director'];

function normalizePartKey(value) {
  return String(value || 'General')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || 'general';
}

export default function LibraryPage() {
  const { user, demoMode } = useAuth();
  const { songs, folders, addSong, updateSong, deleteSong, uploadScore, deleteScore, toggleFavorite, favorites, addFolder, updateRepertoire, activeBand, profile } = useBand();
  const [query, setQuery] = useState('');
  const [instrument, setInstrument] = useState('Todos');
  const [folder, setFolder] = useState('Todas');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [scoreFile, setScoreFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [uploadingSongs, setUploadingSongs] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [creatorNames, setCreatorNames] = useState({});
  const [creatorError, setCreatorError] = useState('');
  const [partsSong, setPartsSong] = useState(null);
  const [partName, setPartName] = useState('');
  const [partFile, setPartFile] = useState(null);
  const [partVisibility, setPartVisibility] = useState('private');
  const [replaceTarget, setReplaceTarget] = useState(null);

  const instruments = ['Todos', ...new Set(songs.map((song) => song.instrument).filter(Boolean))];
  const filtered = useMemo(() => songs.filter((song) =>
    `${song.title} ${song.composer ?? ''} ${song.bpm ?? ''}`.toLowerCase().includes(query.toLowerCase()) &&
    (instrument === 'Todos' || song.instrument === instrument) &&
    (folder === 'Todas' || song.folder_id === folder) &&
    (!favoritesOnly || favorites.includes(song.id))
  ), [songs, query, instrument, folder, favoritesOnly, favorites]);
  const canManageScores = demoMode || leaderRoles.includes(activeBand?.role);
  const canManageRepertoire = demoMode || leaderRoles.includes(activeBand?.role);
  const creatorIdsKey = [...new Set(songs
    .filter((song) => song.visibility === 'public' && song.created_by)
    .map((song) => song.created_by))].sort().join(',');

  useEffect(() => {
    let cancelled = false;
    const creatorIds = creatorIdsKey ? creatorIdsKey.split(',') : [];
    setCreatorError('');

    if (!creatorIds.length) {
      setCreatorNames({});
      return () => { cancelled = true; };
    }

    if (demoMode || !supabase) {
      const currentName = profile?.full_name || user?.user_metadata?.full_name;
      setCreatorNames(Object.fromEntries(creatorIds.map((id) => [id, id === user?.id ? currentName : null])));
      return () => { cancelled = true; };
    }

    Promise.all(creatorIds.map(async (id) => {
      const { data: result, error: profileError } = await supabase.rpc('get_public_profile', { target_user_id: id });
      if (profileError) throw profileError;
      const row = Array.isArray(result) ? result[0] : result;
      return [id, row?.full_name ?? null];
    })).then((entries) => {
      if (!cancelled) setCreatorNames(Object.fromEntries(entries));
    }).catch((profileError) => {
      if (!cancelled) setCreatorError(`No se pudieron cargar los nombres de los creadores: ${profileError.code ? `Código ${profileError.code} — ` : ''}${profileError.message}`);
    });

    return () => { cancelled = true; };
  }, [creatorIdsKey, demoMode, profile?.full_name, user?.id, user?.user_metadata?.full_name]);

  function canManageSong(song) {
    if (demoMode || song.created_by === user?.id) return true;
    return song.band_id === activeBand?.id && leaderRoles.includes(activeBand?.role);
  }

  function openNew() {
    setEditingId(null);
    setForm(emptyForm);
    setScoreFile(null);
    setError('');
    setShowModal(true);
  }

  function openEdit(song) {
    const editableSong = { ...song };
    delete editableSong.score_url;
    delete editableSong.score_name;
    delete editableSong.score_parts;
    setEditingId(song.id);
    setForm({ ...emptyForm, ...editableSong, bpm: String(song.bpm ?? '') });
    setScoreFile(null);
    setError('');
    setShowModal(true);
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const payload = { ...form, bpm: Number(form.bpm) || null, folder_id: form.folder_id || null };
      const id = editingId || await addSong(payload);
      if (editingId) await updateSong(editingId, payload);
      else setEditingId(id);
      const uploadResult = scoreFile && id ? await uploadScore(id, scoreFile, { partKey: 'general', partName: 'General' }) : null;
      setShowModal(false);
      setNotice(uploadResult?.warning || (scoreFile
        ? 'Partitura cargada para esta banda.'
        : editingId ? 'Canción actualizada.' : 'Canción agregada a la biblioteca.'));
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitFolder(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await addFolder(folderName);
      setFolderName('');
      setShowFolderModal(false);
      setNotice('Carpeta creada.');
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  }

  async function addToSetlist(song) {
    try {
      await updateRepertoire(song.id, 'Por estudiar');
      setNotice(`${song.title} agregada al repertorio activo.`);
      setError('');
    } catch (operationError) {
      setError(operationError.message);
    }
  }

  async function confirmDelete() {
    const { type, item } = deleteTarget;
    if (type === 'score') {
      const warning = await deleteScore(item.song.id, item.score.part_key);
      setNotice(warning || `La parte ${item.score.part_name || 'General'} de ${item.song.title} fue eliminada. Las demás partes permanecen disponibles.`);
      setPreview((current) => current?.score_record?.part_key === item.score.part_key ? null : current);
    } else {
      const warning = await deleteSong(item.id);
      setNotice(warning ? `Canción eliminada. ${warning}` : 'Canción eliminada.');
    }
    setError('');
  }

  async function uploadPdf(song, file, partName = 'General', visibility = 'private') {
    if (!file) return false;
    setError('');
    setNotice('');
    setUploadingSongs((current) => ({ ...current, [song.id]: true }));
    try {
      const partKey = normalizePartKey(partName);
      const result = await uploadScore(song.id, file, { partKey, partName: partName.trim() || 'General', visibility });
      setNotice(result?.warning || `Parte ${partName.trim() || 'General'} cargada para esta banda.`);
      return true;
    } catch (uploadError) {
      setError(uploadError.message || 'No se pudo cargar la partitura.');
      return false;
    } finally {
      setUploadingSongs((current) => {
        const next = { ...current };
        delete next[song.id];
        return next;
      });
    }
  }

  function openParts(song) {
    setPartsSong(song);
    setPartName('');
    setPartFile(null);
    setPartVisibility('private');
    setError('');
  }

  async function requestPartUpload() {
    if (!partsSong || !partFile) return;
    const name = partName.trim() || 'General';
    const key = normalizePartKey(name);
    const existing = (partsSong.score_parts ?? []).find((score) => score.part_key === key);
    if (existing) {
      setReplaceTarget({ song: partsSong, score: existing, file: partFile, partName: name, partKey: key, visibility: partVisibility });
    } else {
      await uploadPartImmediately();
    }
  }

  async function uploadPartImmediately() {
    if (!partsSong || !partFile) return;
    const uploaded = await uploadPdf(partsSong, partFile, partName.trim() || 'General', partVisibility);
    if (uploaded) {
      setPartsSong(null);
      setPartFile(null);
      setPartName('');
    }
  }

  async function confirmReplace() {
    const uploaded = await uploadPdf(replaceTarget.song, replaceTarget.file, replaceTarget.partName, replaceTarget.visibility);
    if (uploaded) {
      setReplaceTarget(null);
      setPartsSong(null);
      setPartFile(null);
      setPartName('');
    } else {
      setReplaceTarget(null);
    }
  }

  async function downloadScore(score, title) {
    setError('');
    try {
      const url = await resolveScoreUrl(score.score_url, supabase);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.target = '_blank';
      anchor.rel = 'noreferrer';
      anchor.download = getScoreFileName(score.score_url, score.file_name);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (downloadError) {
      setError(downloadError.message || `No se pudo descargar la partitura de ${title}.`);
    }
  }

  async function favorite(song) {
    try {
      await toggleFavorite(song.id);
    } catch (operationError) {
      setError(operationError.message);
    }
  }

  return <div className="page-content">
    <div className="page-title-row">
      <div>
        <span className="eyebrow">SALA DE ENSAYO</span>
        <h1>Biblioteca musical</h1>
        <p>Todo el material de {activeBand?.name || 'tu banda'}, organizado y a la mano.</p>
      </div>
      <div className="title-actions">
        <button className="quiet-button folder-create-button" onClick={() => setShowFolderModal(true)}><FolderPlus size={16} /> Nueva carpeta</button>
        <button className="primary-button" onClick={openNew}><Plus size={17} /> Agregar canción</button>
      </div>
    </div>

    <section className="folder-strip">
      <button className={`folder-chip ${folder === 'Todas' && !favoritesOnly ? 'selected' : ''}`} onClick={() => { setFolder('Todas'); setFavoritesOnly(false); }}><ListMusic size={14} /> Todas las canciones</button>
      <button className={`folder-chip ${favoritesOnly ? 'selected' : ''}`} onClick={() => { setFolder('Todas'); setFavoritesOnly(true); }}><Heart size={14} /> Favoritas</button>
      {folders.map((item) => <button className={`folder-chip ${folder === item.id ? 'selected' : ''}`} key={item.id} onClick={() => { setFolder(item.id); setFavoritesOnly(false); }}><FolderPlus size={13} /> {item.name}</button>)}
    </section>

    <section className="library-toolbar">
      <div className="search-field">
        <Search size={17} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar canción, compositor o BPM..." />
        <button type="button" onClick={() => setQuery('')} aria-label="Limpiar búsqueda"><X size={14} /></button>
      </div>
      <div className="filter-select">
        <SlidersHorizontal size={16} />
        <select value={instrument} onChange={(event) => setInstrument(event.target.value)}>
          {instruments.map((item) => <option key={item}>{item}</option>)}
        </select>
      </div>
      <span className="results-count">{filtered.length} canciones</span>
    </section>

    {error && <p className="form-alert error-alert" role="alert">{error}</p>}
    {creatorError && <p className="form-alert error-alert" role="alert">{creatorError}</p>}
    {notice && <p className="form-alert success-alert" role="status">{notice}</p>}

    {filtered.length ? <div className="song-grid">
      {filtered.map((song, index) => <article className="song-card" key={song.id}>
        <div className={`song-art art-${index % 4}`}>
          <Music2 size={29} />
          <span>{song.instrument || 'Repertorio general'}</span>
          <i>{song.bpm || '—'} BPM</i>
        </div>
        <div className="song-card-body">
          <div className="song-title-line">
            <div>
              <h3>{song.visibility === 'public' ? <a href={`/song/${song.id}`}>{song.title}</a> : song.title}</h3>
              <p>{song.composer || 'Compositor no registrado'}</p>
              {song.visibility === 'public' && song.created_by && <p className="creator-byline">Publicada por <a href={`/profile/${song.created_by}`}>{creatorNames[song.created_by] || 'Ver perfil del creador'}</a></p>}
            </div>
            <button className={`icon-button ${favorites.includes(song.id) ? 'favorite-active' : ''}`} onClick={() => favorite(song)} aria-label="Guardar en favoritos">
              <Heart size={17} fill={favorites.includes(song.id) ? 'currentColor' : 'none'} />
            </button>
          </div>
          <div className="song-meta">
            <span>{song.time_signature || '—'}</span>
            <span>{song.musical_key || 'Sin tonalidad'}</span>
            <span>{song.instrument || 'General'}</span>
          </div>
          <div className="song-score-line">
            {uploadingSongs[song.id]
              ? <span className="score-upload-status" role="status">Subiendo partitura...</span>
              : <button className="quiet-button" onClick={() => openParts(song)}><Eye size={14} /> Ver partes disponibles</button>}
            <span>{song.score_parts?.length ? `${song.score_parts.length} ${song.score_parts.length === 1 ? 'parte disponible' : 'partes disponibles'}` : 'Sin partituras'}</span>
          </div>
          <div className="song-card-footer">
            <span className="difficulty-label">{song.difficulty || 'Sin nivel'}</span>
            <div className="song-actions">
              {song.reference_url && <a href={song.reference_url} target="_blank" rel="noreferrer" aria-label="Abrir referencia"><ExternalLink size={15} /></a>}
              {canManageRepertoire && <button className="add-setlist-button" onClick={() => addToSetlist(song)}><Plus size={14} /> Repertorio</button>}
              {canManageSong(song) && <>
                <button className="icon-button" onClick={() => openEdit(song)} aria-label="Editar canción" title="Editar canción"><Pencil size={15} /></button>
                <button className="quiet-button delete-song-button" onClick={() => setDeleteTarget({ type: 'song', item: song })} aria-label={`Eliminar definitivamente ${song.title}`} title="Eliminar definitivamente"><Trash2 size={14} /> Eliminar</button>
              </>}
            </div>
          </div>
        </div>
      </article>)}
    </div> : <div className="empty-large">
      <Music2 size={30} />
      <h3>No encontramos canciones</h3>
      <p>Prueba otra búsqueda o agrega una nueva canción a la biblioteca.</p>
      <button className="primary-button" onClick={openNew}><Plus size={16} /> Agregar canción</button>
    </div>}

    {showModal && <Modal title={editingId ? 'Editar canción' : 'Agregar canción'} onClose={() => setShowModal(false)}>
      <form className="modal-form" onSubmit={submit}>
        <div className="form-grid">
          <label className="span-two">Título<input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label>Artista o compositor<input value={form.composer || ''} onChange={(event) => setForm({ ...form, composer: event.target.value })} /></label>
          <label>Tempo (BPM)<input type="number" min="1" max="400" value={form.bpm || ''} onChange={(event) => setForm({ ...form, bpm: event.target.value })} /></label>
          <label>Compás<input value={form.time_signature || ''} onChange={(event) => setForm({ ...form, time_signature: event.target.value })} /></label>
          <label>Tonalidad<input value={form.musical_key || ''} onChange={(event) => setForm({ ...form, musical_key: event.target.value })} /></label>
          <label>Instrumento<input value={form.instrument || ''} onChange={(event) => setForm({ ...form, instrument: event.target.value })} /></label>
          <label>Dificultad<select value={form.difficulty || 'Intermedio'} onChange={(event) => setForm({ ...form, difficulty: event.target.value })}><option>Principiante</option><option>Intermedio</option><option>Avanzado</option></select></label>
          <label>Carpeta<select value={form.folder_id || ''} onChange={(event) => setForm({ ...form, folder_id: event.target.value })}><option value="">Sin carpeta</option>{folders.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
          <label className="span-two">Enlace de referencia<input type="url" value={form.reference_url || ''} onChange={(event) => setForm({ ...form, reference_url: event.target.value })} placeholder="https://..." /></label>
          <label>Visibilidad<select value={form.visibility || 'private'} onChange={(event) => setForm({ ...form, visibility: event.target.value })}><option value="private">Privada de la banda</option><option value="public">Pública en BandRoom</option></select></label>
          <label className="span-two">Archivo PDF de partitura<input type="file" accept="application/pdf,.pdf" disabled={busy || !canManageScores} onChange={(event) => setScoreFile(event.target.files?.[0] || null)} /></label>
        </div>
        {!canManageScores && <p className="form-hint">Solo administradores y directores pueden adjuntar partituras; los músicos pueden consultarlas.</p>}
        {error && <p className="form-alert error-alert" role="alert">{error}</p>}
        <button className="primary-button form-submit" disabled={busy}>{busy ? scoreFile ? 'Subiendo partitura...' : 'Guardando...' : editingId ? 'Guardar cambios' : 'Guardar canción'}</button>
      </form>
    </Modal>}

    {showFolderModal && <Modal title="Crear carpeta" onClose={() => setShowFolderModal(false)}>
      <form className="modal-form" onSubmit={submitFolder}>
        <label>Nombre de la carpeta<input required maxLength="50" value={folderName} onChange={(event) => setFolderName(event.target.value)} placeholder="Ej. Rock clásico" /></label>
        {error && <p className="form-alert error-alert" role="alert">{error}</p>}
        <button className="primary-button form-submit" disabled={busy}>Crear carpeta <FolderPlus size={15} /></button>
      </form>
    </Modal>}

    {partsSong && <Modal title={`Partes disponibles · ${partsSong.title}`} onClose={() => setPartsSong(null)} className="parts-modal">
      <div className="score-parts-list">
        {partsSong.score_parts?.length ? partsSong.score_parts.map((score) => <article className="score-part-row" key={`${score.band_id}-${score.song_id}-${score.part_key}`}>
          <div>
            <strong>{score.part_name || 'General'}</strong>
            <span>{getScoreFileName(score.score_url, score.file_name || score.score_name)}</span>
          </div>
          <div className="score-part-actions">
            <button className="quiet-button" type="button" onClick={() => setPreview({
              title: partsSong.title,
              score_url: score.score_url,
              score_name: score.file_name || score.score_name,
              score_record: score
            })}><Eye size={14} /> Visualizar</button>
            <button className="quiet-button" type="button" onClick={() => downloadScore(score, partsSong.title)}><Download size={14} /> Descargar</button>
            {canManageScores && <button className="icon-button danger-icon" type="button" onClick={() => setDeleteTarget({
              type: 'score',
              item: { song: partsSong, score }
            })} aria-label={`Eliminar parte ${score.part_name || 'General'}`}><Trash2 size={15} /></button>}
          </div>
        </article>) : <div className="score-empty-state">
          <Music2 size={28} />
          <h3>No hay partes disponibles para esta canción</h3>
          <p>{canManageScores ? 'Carga la primera parte instrumental desde el formulario siguiente.' : 'Cuando un administrador o director agregue una parte, aparecerá aquí.'}</p>
        </div>}
      </div>

      {canManageScores && <form className="modal-form score-part-upload" onSubmit={(event) => { event.preventDefault(); requestPartUpload(); }}>
        <h3>Agregar o reemplazar una parte</h3>
        <div className="form-grid">
          <label className="span-two">Instrumento o nombre de la parte
            <input required maxLength="64" value={partName} onChange={(event) => {
              const nextName = event.target.value;
              const existing = (partsSong.score_parts ?? []).find((score) => score.part_key === normalizePartKey(nextName));
              setPartName(nextName);
              setPartVisibility(existing?.visibility || 'private');
            }} placeholder="Ej. Piano, Guitarra, Bajo, Voz" />
          </label>
          <label className="span-two">Archivo PDF
            <input required type="file" accept="application/pdf,.pdf" onChange={(event) => setPartFile(event.target.files?.[0] || null)} />
          </label>
          {partsSong.visibility === 'public' && <label className="span-two">Visibilidad de esta parte
            <select value={partVisibility} onChange={(event) => setPartVisibility(event.target.value)}>
              <option value="private">Privada de la banda</option>
              <option value="public">Pública con la canción</option>
            </select>
          </label>}
        </div>
        {error && <p className="form-alert error-alert" role="alert">{error}</p>}
        <button className="primary-button form-submit" type="submit" disabled={!partFile || uploadingSongs[partsSong.id]}>
          <FileUp size={15} /> {uploadingSongs[partsSong.id] ? 'Subiendo...' : 'Guardar parte'}
        </button>
      </form>}
    </Modal>}

    {preview && <Modal title={`Partitura · ${preview.title}`} onClose={() => setPreview(null)} className="pdf-modal">
      <div className="score-preview"><PdfViewer source={preview.score_url} fileName={getScoreFileName(preview.score_url, preview.score_name)} /></div>
    </Modal>}

    {deleteTarget && <ConfirmDialog
      title={deleteTarget.type === 'score' ? '¿Eliminar esta parte instrumental?' : '¿Eliminar canción?'}
      message={deleteTarget.type === 'score'
        ? `Se eliminará únicamente la parte “${deleteTarget.item.score.part_name || 'General'}” de “${deleteTarget.item.song.title}”. La canción y las demás partes no se modificarán. El archivo privado no se borrará automáticamente para proteger otras referencias válidas.`
        : `Se eliminará “${deleteTarget.item.title}” del catálogo y de los repertorios activos que la incluyan. No se borrarán objetos de Storage automáticamente; cualquier partitura asociada deberá revisarse manualmente.`}
      confirmLabel={deleteTarget.type === 'score' ? 'Eliminar partitura' : 'Eliminar canción'}
      busyLabel={deleteTarget.type === 'score' ? 'Eliminando partitura...' : 'Eliminando canción...'}
      onConfirm={confirmDelete}
      onCancel={() => setDeleteTarget(null)}
    />}
    {replaceTarget && <ConfirmDialog
      title="¿Reemplazar esta parte?"
      message={`Ya existe la parte “${replaceTarget.partName}”. Si continúas, se reemplazará su PDF sin modificar las demás partes de “${replaceTarget.song.title}”.`}
      confirmLabel="Reemplazar parte"
      busyLabel="Reemplazando parte..."
      onConfirm={confirmReplace}
      onCancel={() => setReplaceTarget(null)}
    />}
  </div>;
}
