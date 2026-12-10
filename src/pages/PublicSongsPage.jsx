import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Music2, Search, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

export default function PublicSongsPage() {
  const [songs, setSongs] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadPublicSongs() {
      if (!supabase) {
        setError('No hay una conexión de Supabase configurada para buscar canciones públicas.');
        setLoading(false);
        return;
      }

      try {
        const { data, error: queryError } = await supabase
          .from('songs')
          .select('id, title, composer, instrument, bpm, time_signature, musical_key, difficulty, created_at')
          .eq('visibility', 'public')
          .is('band_id', null)
          .order('created_at', { ascending: false });
        if (queryError) throw queryError;
        if (!cancelled) setSongs(data ?? []);
      } catch (loadError) {
        if (!cancelled) {
          setError(`No se pudieron cargar las canciones públicas: ${loadError.message || 'Error desconocido.'}`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPublicSongs();
    return () => { cancelled = true; };
  }, []);

  const filteredSongs = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    if (!normalizedQuery) return songs;
    return songs.filter((song) =>
      `${song.title} ${song.composer ?? ''} ${song.instrument ?? ''}`
        .toLocaleLowerCase()
        .includes(normalizedQuery)
    );
  }, [songs, query]);

  return <div className="page-content public-songs-page">
    <div className="page-title-row">
      <div>
        <span className="eyebrow">BIBLIOTECA ABIERTA</span>
        <h1>Canciones públicas</h1>
        <p>Busca canciones compartidas por la comunidad y consulta sus partes públicas.</p>
      </div>
      <a className="quiet-button public-back-link" href="/"><ArrowLeft size={15} /> Iniciar sesión</a>
    </div>
    <section className="library-toolbar">
      <div className="search-field">
        <Search size={17} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar canción, compositor o instrumento..." />
        <button type="button" onClick={() => setQuery('')} aria-label="Limpiar búsqueda"><X size={14} /></button>
      </div>
      <span className="results-count">{filteredSongs.length} canciones</span>
    </section>

    {error && <p className="form-alert error-alert" role="alert">{error}</p>}
    {loading && <div className="loading-strip" role="status">Cargando canciones públicas...</div>}
    {!loading && !error && filteredSongs.length > 0 && <div className="song-grid">
      {filteredSongs.map((song, index) => <article className="song-card public-song-card" key={song.id}>
        <div className={`song-art art-${index % 4}`}>
          <Music2 size={27} />
          <span>{song.instrument || 'Repertorio general'}</span>
          <i>{song.bpm || '—'} BPM</i>
        </div>
        <div className="song-card-body">
          <h3>{song.title}</h3>
          <p>{song.composer || 'Compositor no registrado'}</p>
          <div className="song-meta">
            <span>{song.time_signature || '—'}</span>
            <span>{song.musical_key || 'Sin tonalidad'}</span>
            <span>{song.difficulty || 'Sin nivel'}</span>
          </div>
          <a className="public-song-open" href={`/song/${song.id}`}>Ver canción y partes públicas</a>
        </div>
      </article>)}
    </div>}
    {!loading && !error && filteredSongs.length === 0 && <div className="empty-large">
      <Music2 size={30} />
      <h3>{songs.length ? 'No encontramos canciones' : 'Sin publicaciones todavía'}</h3>
      <p>{songs.length ? 'Prueba con otro título, compositor o instrumento.' : 'Cuando se publiquen canciones, aparecerán aquí.'}</p>
    </div>}
  </div>;
}
