import { useEffect, useState } from 'react';
import { ArrowLeft, Download, Music2, UserRound, Eye } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBand } from '../context/BandContext';
import { supabase } from '../lib/supabase';
import { getScoreFileName, resolveScoreUrl } from '../lib/scoreFiles';

function formatError(error) {
  return [error?.code ? `Código ${error.code}` : '', error?.message].filter(Boolean).join(' — ');
}

export default function PublicSongDetailPage({ songId }) {
  const { user, demoMode } = useAuth();
  const { songs: localSongs, profile: ownProfile } = useBand();
  const [song, setSong] = useState(null);
  const [creator, setCreator] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creatorError, setCreatorError] = useState('');
  const [publicParts, setPublicParts] = useState([]);
  const [previewUrl, setPreviewUrl] = useState('');
  const [partsError, setPartsError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadSong() {
      setLoading(true);
      setError('');
      setCreatorError('');

      if (demoMode) {
        const demoSong = localSongs.find((item) => item.id === songId && item.visibility === 'public' && item.band_id == null);
        if (!cancelled) {
          setSong(demoSong ?? null);
          setPublicParts((demoSong?.score_parts ?? []).filter((score) => score.visibility === 'public'));
          setCreator(demoSong?.created_by === user?.id
            ? {
              id: user.id,
              full_name: ownProfile?.full_name || user.user_metadata?.full_name || 'Músico Demo',
              avatar_url: ownProfile?.avatar_url ?? null
            }
            : null);
          setLoading(false);
        }
        return;
      }

      if (!supabase) {
        setError('No hay una conexión de Supabase configurada para consultar canciones públicas.');
        setLoading(false);
        return;
      }

      try {
        const { data: publicSong, error: songError } = await supabase
          .from('songs')
          .select('id, title, composer, instrument, bpm, time_signature, musical_key, difficulty, created_by, created_at, visibility, band_id')
          .eq('id', songId)
          .eq('visibility', 'public')
          .is('band_id', null)
          .maybeSingle();
        if (songError) throw songError;
        if (cancelled) return;
        setSong(publicSong ?? null);

        if (publicSong) {
          const { data: parts, error: partsQueryError } = await supabase
            .from('band_song_scores')
            .select('band_id, song_id, part_key, part_name, visibility, score_path, file_name, updated_at')
            .eq('song_id', publicSong.id)
            .eq('visibility', 'public');
          if (!cancelled) {
            setPublicParts(partsQueryError ? [] : (parts ?? []).map((part) => ({
              ...part,
              score_url: `storage://scores/${part.score_path}`
            })));
            setPartsError(partsQueryError
              ? `No se pudieron cargar las partes públicas: ${formatError(partsQueryError)}`
              : '');
          }
        } else {
          setPublicParts([]);
          setPartsError('');
        }

        if (publicSong?.created_by && user) {
          const { data: profileData, error: profileError } = await supabase.rpc('get_public_profile', { target_user_id: publicSong.created_by });
          if (profileError) {
            setCreatorError(`No se pudo cargar el perfil del creador: ${formatError(profileError)}`);
          } else {
            const profileRow = Array.isArray(profileData) ? profileData[0] : profileData;
            setCreator(profileRow ?? null);
          }
        }
      } catch (loadError) {
        if (!cancelled) setError(`No se pudo cargar la canción pública: ${formatError(loadError)}`);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadSong();
    return () => { cancelled = true; };
  }, [demoMode, songId, user?.id]);

  async function openPublicPart(score) {
    setPartsError('');
    try {
      setPreviewUrl(await resolveScoreUrl(score.score_url, supabase));
    } catch (openError) {
      setPartsError(openError.message || 'No se pudo abrir la partitura pública.');
    }
  }

  async function downloadPublicPart(score) {
    setPartsError('');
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
      setPartsError(downloadError.message || 'No se pudo descargar la partitura pública.');
    }
  }

  if (loading) {
    return <div className="page-content"><div className="loading-strip" role="status">Cargando canción...</div></div>;
  }

  if (error) {
    return <div className="page-content"><a className="quiet-button public-back-link" href="/public/songs"><ArrowLeft size={15} /> Volver a canciones públicas</a><p className="form-alert error-alert" role="alert">{error}</p></div>;
  }

  if (!song) {
    return <div className="page-content"><a className="quiet-button public-back-link" href="/public/songs"><ArrowLeft size={15} /> Volver a canciones públicas</a><div className="empty-large"><Music2 size={30} /><h3>Canción no disponible</h3><p>La canción no existe o no está publicada como contenido público.</p></div></div>;
  }

  return (
    <div className="page-content">
      <a className="quiet-button public-back-link" href="/public/songs"><ArrowLeft size={15} /> Volver a canciones públicas</a>
      <article className="panel public-song-detail">
        <span className="eyebrow">CANCIÓN PÚBLICA</span>
        <h1>{song.title}</h1>
        <p className="public-song-composer">{song.composer || 'Compositor no registrado'}</p>
        <div className="public-song-metadata">
          <div><span>INSTRUMENTO</span><strong>{song.instrument || 'General'}</strong></div>
          <div><span>TEMPO</span><strong>{song.bpm ? `${song.bpm} BPM` : 'Sin dato'}</strong></div>
          <div><span>COMPÁS</span><strong>{song.time_signature || 'Sin dato'}</strong></div>
          <div><span>TONALIDAD</span><strong>{song.musical_key || 'Sin dato'}</strong></div>
          <div><span>DIFICULTAD</span><strong>{song.difficulty || 'Sin dato'}</strong></div>
          {song.created_at && <div><span>PUBLICADA</span><strong>{new Date(song.created_at).toLocaleDateString('es-CO')}</strong></div>}
        </div>
        {song.created_by && <div className="public-song-creator">
          {creator?.avatar_url
            ? <img src={creator.avatar_url} alt="" />
            : <span className="public-song-creator-icon"><UserRound size={17} /></span>}
          <span>Publicada por </span>
          <a href={`/profile/${song.created_by}`}>{creator?.full_name || 'Ver perfil del creador'}</a>
        </div>}
        {creatorError && <p className="form-alert error-alert" role="status">{creatorError}</p>}
        <section className="public-song-parts">
          <div className="section-heading">
            <div><span className="eyebrow">PARTITURAS ABIERTAS</span><h2>Partes disponibles</h2></div>
          </div>
          {partsError && <p className="form-alert error-alert" role="alert">{partsError}</p>}
          {publicParts.length ? <div className="score-parts-list">
            {publicParts.map((score) => <article className="score-part-row" key={`${score.band_id}-${score.song_id}-${score.part_key}`}>
              <div>
                <strong>{score.part_name || 'General'}</strong>
                <span>{getScoreFileName(score.score_url, score.file_name)}</span>
              </div>
              <div className="score-part-actions">
                <button className="quiet-button" type="button" onClick={() => openPublicPart(score)}><Eye size={14} /> Visualizar</button>
                <button className="quiet-button" type="button" onClick={() => downloadPublicPart(score)}><Download size={14} /> Descargar</button>
              </div>
            </article>)}
          </div> : !partsError && <div className="score-empty-state">
            <Music2 size={28} />
            <h3>No hay partes disponibles para esta canción</h3>
          </div>}
        </section>
        {previewUrl && <div className="public-pdf-preview">
          <div className="public-pdf-preview-heading">
            <strong>Vista previa del PDF</strong>
            <button className="icon-button" type="button" onClick={() => setPreviewUrl('')} aria-label="Cerrar vista previa">×</button>
          </div>
          <iframe title="Vista previa pública de partitura" src={previewUrl} />
        </div>}
      </article>
    </div>
  );
}
