import { useEffect, useState } from 'react';
import { ArrowLeft, CalendarDays, Music2, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useBand } from '../context/BandContext';
import { supabase } from '../lib/supabase';

function formatError(error) {
  return [error?.code ? `Código ${error.code}` : '', error?.message].filter(Boolean).join(' — ');
}

export default function PublicProfilePage({ userId }) {
  const { user, demoMode } = useAuth();
  const { profile: ownProfile, songs: localSongs } = useBand();
  const [profile, setProfile] = useState(null);
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      setLoading(true);
      setError('');

      if (demoMode) {
        if (userId === user?.id) {
          setProfile({
            id: user.id,
            full_name: ownProfile?.full_name || user.user_metadata?.full_name || 'Músico Demo',
            avatar_url: ownProfile?.avatar_url ?? null,
            primary_instrument: ownProfile?.primary_instrument ?? null,
            bio: ownProfile?.bio ?? null,
            created_at: null
          });
          setSongs(localSongs.filter((song) => song.created_by === userId && song.visibility === 'public'));
        } else {
          setProfile(null);
          setSongs([]);
        }
        setLoading(false);
        return;
      }

      if (!supabase) {
        setError('No hay una conexión de Supabase configurada para consultar perfiles públicos.');
        setLoading(false);
        return;
      }

      try {
        const [profileResult, songsResult] = await Promise.all([
          supabase.rpc('get_public_profile', { target_user_id: userId }),
          supabase
            .from('songs')
            .select('id, title, composer, instrument, bpm, time_signature, musical_key, difficulty, created_by, created_at')
            .eq('created_by', userId)
            .eq('visibility', 'public')
            .is('band_id', null)
            .order('created_at', { ascending: false })
        ]);
        if (profileResult.error) throw profileResult.error;
        if (songsResult.error) throw songsResult.error;
        if (cancelled) return;

        const profileRow = Array.isArray(profileResult.data) ? profileResult.data[0] : profileResult.data;
        setProfile(profileRow ?? null);
        setSongs(songsResult.data ?? []);
      } catch (loadError) {
        if (!cancelled) setError(`No se pudo cargar el perfil público: ${formatError(loadError)}`);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadProfile();
    return () => { cancelled = true; };
  }, [demoMode, userId, user?.id]);

  if (loading) {
    return <div className="page-content"><div className="loading-strip" role="status">Cargando perfil público...</div></div>;
  }

  if (error) {
    return <div className="page-content"><a className="quiet-button public-back-link" href="/"><ArrowLeft size={15} /> Volver a BandRoom</a><p className="form-alert error-alert" role="alert">{error}</p></div>;
  }

  if (!profile) {
    return <div className="page-content"><a className="quiet-button public-back-link" href="/"><ArrowLeft size={15} /> Volver a BandRoom</a><div className="empty-large"><UserRound size={30} /><h3>Perfil no encontrado</h3><p>Este perfil no existe o ya no está disponible.</p></div></div>;
  }

  return (
    <div className="page-content">
      <a className="quiet-button public-back-link" href="/"><ArrowLeft size={15} /> Volver a BandRoom</a>
      <section className="panel public-profile-hero">
        <div className="public-profile-avatar">
          {profile.avatar_url ? <img src={profile.avatar_url} alt={`Foto de ${profile.full_name}`} /> : <UserRound size={36} />}
        </div>
        <div className="public-profile-copy">
          <span className="eyebrow">PERFIL DE MÚSICO</span>
          <h1>{profile.full_name || 'Músico'}</h1>
          {profile.primary_instrument && <p className="public-profile-instrument"><Music2 size={15} /> {profile.primary_instrument}</p>}
          {profile.bio && <p className="public-profile-bio">{profile.bio}</p>}
          {profile.created_at && <span className="public-profile-date"><CalendarDays size={14} /> En BandRoom desde {new Date(profile.created_at).toLocaleDateString('es-CO', { year: 'numeric', month: 'long' })}</span>}
        </div>
      </section>

      <section className="public-profile-publications">
        <div className="section-heading">
          <div><span className="eyebrow">BIBLIOTECA ABIERTA</span><h2>Canciones públicas</h2></div>
          <span className="results-count">{songs.length} publicaciones</span>
        </div>
        {songs.length ? <div className="song-grid">
          {songs.map((song, index) => <article className="song-card public-song-card" key={song.id}>
            <div className={`song-art art-${index % 4}`}><Music2 size={27} /><span>{song.instrument || 'Repertorio general'}</span><i>{song.bpm || '—'} BPM</i></div>
            <div className="song-card-body">
              <h3><a href={`/song/${song.id}`}>{song.title}</a></h3>
              <p>{song.composer || 'Compositor no registrado'}</p>
              <div className="song-meta"><span>{song.time_signature || '—'}</span><span>{song.musical_key || 'Sin tonalidad'}</span><span>{song.difficulty || 'Sin nivel'}</span></div>
              <a className="public-song-open" href={`/song/${song.id}`}>Ver detalle de la canción</a>
            </div>
          </article>)}
        </div> : <div className="empty-large"><Music2 size={30} /><h3>Sin publicaciones todavía</h3><p>Este músico aún no ha publicado canciones para la comunidad.</p></div>}
      </section>
    </div>
  );
}
