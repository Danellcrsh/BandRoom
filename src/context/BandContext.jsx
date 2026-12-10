import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { supabase } from '../lib/supabase';
import { loadDemoData, resetDemoData, saveDemoData } from '../lib/storage';

const BandContext = createContext(null);

function formatSupabaseError(error) {
  return [
    error?.code ? `Código ${error.code}` : '',
    error?.message,
    error?.details ? `Detalles: ${error.details}` : '',
    error?.hint ? `Sugerencia: ${error.hint}` : ''
  ].filter(Boolean).join(' — ');
}

function formatBandScoreError(error) {
  const details = formatSupabaseError(error);
  if (error?.code === 'PGRST205') {
    return `PostgREST no encuentra public.band_song_scores en su esquema visible. La migración puede estar pendiente; si la tabla ya existe, recarga el schema cache de PostgREST. Detalle: ${details}`;
  }
  return details;
}

async function getAuthenticatedUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) throw new Error(`No se pudo verificar la sesión: ${formatSupabaseError(error)}`);
  if (!data.user) throw new Error('Tu sesión expiró. Inicia sesión de nuevo.');
  return data.user;
}

export function BandProvider({ children }) {
  const { user, demoMode } = useAuth();
  const [data, setData] = useState(() => {
    const initialData = loadDemoData();
    return supabase ? { ...initialData, bands: [] } : initialData;
  });
  const [activeBandId, setActiveBandId] = useState(() => supabase ? null : loadDemoData().activeBandId);
  const [loadingBands, setLoadingBands] = useState(false);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteSongs, setRemoteSongs] = useState([]);
  const [remoteFolders, setRemoteFolders] = useState([]);
  const [remoteMessages, setRemoteMessages] = useState([]);
  const [remoteEvents, setRemoteEvents] = useState([]);
  const [remoteRepertoire, setRemoteRepertoire] = useState([]);
  const [remoteScores, setRemoteScores] = useState([]);
  const [remoteProfile, setRemoteProfile] = useState(null);
  const [remoteFavorites, setRemoteFavorites] = useState([]);
  const [remoteError, setRemoteError] = useState('');
  const refreshSequence = useRef(0);

  const activeBand = data.bands.find((band) => band.id === activeBandId) ?? data.bands[0] ?? null;

  const persist = useCallback((next) => {
    if ((demoMode || !supabase) && !saveDemoData(next)) {
      throw new Error('No se pudieron guardar los datos en este navegador. Libera espacio e inténtalo de nuevo.');
    }
    setData(next);
  }, [demoMode]);

  const refreshRemote = useCallback(async () => {
    const requestId = ++refreshSequence.current;
    if (!supabase || demoMode) {
      setRemoteSongs([]);
      setRemoteFolders([]);
      setRemoteMessages([]);
      setRemoteEvents([]);
      setRemoteRepertoire([]);
      setRemoteScores([]);
      setRemoteFavorites([]);
      setRemoteProfile(null);
      setRemoteError('');
      setLoadingRemote(false);
      return;
    }

    if (!user || !activeBandId) {
      setLoadingRemote(true);
      try {
        const [publicSongs, publicScores] = await Promise.all([
          supabase
            .from('songs')
            .select('id, band_id, title, composer, bpm, time_signature, musical_key, instrument, difficulty, reference_url, visibility, created_by, created_at')
            .eq('visibility', 'public')
            .is('band_id', null)
            .order('created_at', { ascending: false }),
          supabase
            .from('band_song_scores')
            .select('*')
            .eq('visibility', 'public')
        ]);
        if (requestId !== refreshSequence.current) return;

        const queryError = publicSongs.error || publicScores.error;
        setRemoteSongs(publicSongs.error ? [] : publicSongs.data ?? []);
        setRemoteScores(publicScores.error ? [] : publicScores.data ?? []);
        setRemoteFolders([]);
        setRemoteMessages([]);
        setRemoteEvents([]);
        setRemoteRepertoire([]);
        setRemoteFavorites([]);
        setRemoteProfile(null);
        setRemoteError(queryError
          ? `No se pudieron cargar las canciones y partes públicas: ${formatSupabaseError(queryError)}`
          : '');
      } catch (error) {
        if (requestId === refreshSequence.current) {
          setRemoteError(`No se pudieron cargar las canciones y partes públicas: ${formatSupabaseError(error)}`);
        }
      } finally {
        if (requestId === refreshSequence.current) setLoadingRemote(false);
      }
      return;
    }

    setLoadingRemote(true);
    try {
      const results = await Promise.all([
        supabase.from('songs').select('*').or(`band_id.eq.${activeBandId},and(band_id.is.null,visibility.eq.public)`).order('created_at', { ascending: false }),
        supabase.from('band_song_scores').select('*').or(`band_id.eq.${activeBandId},visibility.eq.public`),
        supabase.from('folders').select('*').eq('band_id', activeBandId).order('name'),
        supabase.from('messages').select('*, profiles(full_name, avatar_url)').eq('band_id', activeBandId).order('created_at', { ascending: true }),
        supabase.from('events').select('*').eq('band_id', activeBandId).order('event_date', { ascending: true }),
        supabase.from('active_repertoire').select('*, songs(*)').eq('band_id', activeBandId),
        supabase.from('favorites').select('song_id').eq('user_id', user.id),
        supabase.from('profiles').select('id, full_name, avatar_url, primary_instrument, bio, created_at').eq('id', user.id).maybeSingle()
      ]);
      if (requestId !== refreshSequence.current) return;

      const queryError = results.filter((_, index) => index !== 1).find((result) => result.error)?.error;
      if (queryError) {
        setRemoteError(`No se pudieron sincronizar los datos de la banda: ${formatSupabaseError(queryError)}`);
        return;
      }

      const [songs, scores, folders, messages, events, repertoire, favorites, profileResult] = results;
      setRemoteError(scores.error
        ? `No se pudieron cargar las partituras por banda: ${formatBandScoreError(scores.error)}`
        : '');
      setRemoteSongs(songs.data ?? []);
      setRemoteScores(scores.error ? [] : scores.data ?? []);
      setRemoteFolders(folders.data ?? []);
      setRemoteMessages((messages.data ?? []).map((item) => ({ ...item, author: item.profiles?.full_name ?? 'Músico' })));
      setRemoteEvents(events.data ?? []);
      setRemoteRepertoire(repertoire.data ?? []);
      setRemoteFavorites((favorites.data ?? []).map((item) => item.song_id));
      setRemoteProfile(profileResult.data ?? null);
    } catch (error) {
      if (requestId === refreshSequence.current) {
        setRemoteError(`No se pudieron sincronizar los datos de la banda: ${formatSupabaseError(error)}`);
      }
    } finally {
      if (requestId === refreshSequence.current) setLoadingRemote(false);
    }
  }, [user, demoMode, activeBandId]);

  useEffect(() => {
    if (!user || demoMode || !supabase) return;
    let cancelled = false;
    async function loadBands() {
      setLoadingBands(true);
      setData((current) => ({ ...current, bands: [] }));
      setActiveBandId(null);
      try {
        const { data: memberships, error } = await supabase
          .from('band_members')
          .select('role, bands(id, name, description, created_by, created_at)')
          .eq('user_id', user.id);
        if (error) throw error;
        if (cancelled) return;
        const bands = (memberships ?? []).map((item) => ({ ...item.bands, role: item.role }));
        setData((current) => ({ ...current, bands }));
        setActiveBandId(bands[0]?.id ?? null);
        setRemoteError('');
      } catch (error) {
        if (!cancelled) setRemoteError(`No se pudieron cargar tus bandas: ${error.message}`);
      } finally {
        if (!cancelled) setLoadingBands(false);
      }
    }
    loadBands();
    return () => { cancelled = true; };
  }, [user, demoMode]);

  useEffect(() => {
    refreshRemote();
  }, [refreshRemote]);

  useEffect(() => {
    if (!user || demoMode || !supabase || !activeBandId) return undefined;
    const channel = supabase.channel(`bandroom-${activeBandId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `band_id=eq.${activeBandId}` }, refreshRemote)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events', filter: `band_id=eq.${activeBandId}` }, refreshRemote)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'band_song_scores', filter: `band_id=eq.${activeBandId}` }, refreshRemote)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, demoMode, activeBandId, refreshRemote]);

  const songs = demoMode || !supabase
    ? data.songs
      .filter((song) => song.band_id === activeBandId || song.visibility === 'public')
      .map((song) => {
        const scoreParts = (data.scores ?? [])
        .filter((item) => item.song_id === song.id && (
          item.band_id === activeBandId ||
          (song.visibility === 'public' && item.visibility === 'public')
        ));
        const score = scoreParts[0];
        return {
          ...song,
          score_parts: scoreParts,
          score_url: score?.score_url ?? null,
          score_name: score?.file_name ?? score?.score_name ?? null
        };
      })
    : remoteSongs.map((song) => {
      const scoreParts = remoteScores
        .filter((item) => item.song_id === song.id && (
          item.band_id === activeBandId ||
          (song.visibility === 'public' && item.visibility === 'public')
        ))
        .map((item) => ({
          ...item,
          score_url: `storage://scores/${item.score_path}`
        }));
      const score = scoreParts[0];
      return {
        ...song,
        score_parts: scoreParts,
        score_url: score?.score_url ?? null,
        score_name: score?.file_name ?? null
      };
    });
  const folders = demoMode || !supabase ? (data.folders ?? []).filter((folder) => folder.band_id === activeBandId) : remoteFolders;
  const messages = demoMode || !supabase ? data.messages.filter((message) => message.band_id === activeBandId) : remoteMessages;
  const events = demoMode || !supabase ? data.events.filter((event) => event.band_id === activeBandId) : remoteEvents;
  const repertoire = demoMode || !supabase
    ? data.repertoire.filter((item) => item.band_id === activeBandId)
    : remoteRepertoire.map((item) => ({ ...item, song: item.songs }));

  function switchBand(id) {
    setActiveBandId(id);
    if (demoMode || !supabase) {
      const next = { ...data, activeBandId: id };
      persist(next);
    }
  }

  function requireActiveBand() {
    if (!activeBandId || !data.bands.some((band) => band.id === activeBandId)) {
      throw new Error('Crea o selecciona una banda antes de agregar contenido.');
    }
  }

  async function createBand(name, description = '') {
    if (!name.trim()) throw new Error('Escribe el nombre de la banda.');
    if (supabase && !demoMode) {
      const { data: bandId, error } = await supabase.rpc('create_band', { band_name: name.trim(), band_description: description.trim() });
      if (error) throw error;
      const inviteCode = await getBandInviteCode(bandId);
      const nextBand = { id: bandId, name: name.trim(), description, created_by: user.id, role: 'admin', invite_code: inviteCode };
      setData((current) => ({ ...current, bands: [...current.bands, nextBand] }));
      setActiveBandId(bandId);
      return nextBand;
    }
    const band = { id: crypto.randomUUID(), name: name.trim(), description, created_by: user?.id, invite_code: Math.random().toString(36).slice(2, 9).toUpperCase(), role: 'Administrador' };
    const next = { ...data, bands: [...data.bands, band], activeBandId: band.id };
    persist(next);
    setActiveBandId(band.id);
    return band;
  }

  async function getBandInviteCode(bandId) {
    if (demoMode || !supabase) {
      const band = data.bands.find((item) => item.id === bandId);
      const role = String(band?.role ?? '').trim().toLowerCase();
      const isCreator = band?.created_by === user?.id;
      const isAdmin = ['admin', 'administrador'].includes(role);

      if (!band || (!isCreator && !isAdmin)) {
        throw new Error('Solo el creador o los administradores de la banda pueden consultar su código de invitación.');
      }

      if (!band.invite_code) {
        throw new Error('Esta banda no tiene un código de invitación disponible.');
      }

      return band.invite_code;
    }

    const { data: inviteCode, error } = await supabase.rpc(
      'get_creator_band_invite_code',
      { target_band_id: bandId }
    );

    if (error) {
      throw new Error(
        `No se pudo consultar el código de invitación: ${formatSupabaseError(error)}`
      );
    }

    if (!inviteCode) {
      throw new Error('Supabase no devolvió un código de invitación válido.');
    }

    return inviteCode;
  }

  async function joinBand(code) {
    if (!code.trim()) throw new Error('Escribe el código de invitación.');
    if (supabase && !demoMode) {
      const { data: bandId, error } = await supabase.rpc('join_band', { invite_code_input: code.trim().toUpperCase() });
      if (error) throw error;
      await refreshRemote();
      const { data: memberships, error: membershipsError } = await supabase.from('band_members').select('role, bands(id, name, description, created_by, created_at)').eq('user_id', user.id);
      if (membershipsError) throw membershipsError;
      const bands = (memberships ?? []).map((item) => ({ ...item.bands, role: item.role }));
      setData((current) => ({ ...current, bands }));
      setActiveBandId(bandId);
      return;
    }
    const found = data.bands.find((band) => band.invite_code?.toUpperCase() === code.trim().toUpperCase());
    if (!found) throw new Error('No encontramos esa banda en este navegador. En modo demo no se comparten invitaciones entre dispositivos.');
    switchBand(found.id);
  }

  async function addFolder(name) {
    if (!name.trim()) throw new Error('Escribe un nombre para la carpeta.');
    requireActiveBand();
    if (supabase && !demoMode) {
      const { error } = await supabase.from('folders').insert({ band_id: activeBandId, name: name.trim(), created_by: user.id });
      if (error) throw error;
      await refreshRemote();
      return;
    }
    const folder = { id: crypto.randomUUID(), band_id: activeBandId, name: name.trim() };
    persist({ ...data, folders: [...(data.folders ?? []), folder] });
  }

  async function addSong(song) {
    const visibility = song.visibility ?? 'private';
    if (visibility !== 'public') requireActiveBand();
    const payload = { ...song, band_id: visibility === 'public' ? null : activeBandId, folder_id: visibility === 'public' ? null : (song.folder_id || null), visibility };
    if (supabase && !demoMode) {
      const { data: created, error } = await supabase.from('songs').insert({ ...payload, created_by: user.id }).select('*').single();
      if (error) throw error;
      setRemoteSongs((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      await refreshRemote();
      return created.id;
    }
    const id = crypto.randomUUID();
    persist({ ...data, songs: [{ ...payload, id, created_by: user?.id }, ...data.songs] });
    return id;
  }

  async function updateSong(songId, changes) {
    const existingSong = remoteSongs.find((item) => item.id === songId) || data.songs.find((item) => item.id === songId) || {};
    const visibility = changes.visibility ?? existingSong.visibility ?? 'private';
    const normalized = { ...changes, band_id: visibility === 'public' ? null : (changes.band_id ?? existingSong.band_id ?? activeBandId), folder_id: visibility === 'public' ? null : (changes.folder_id ?? existingSong.folder_id ?? null) };
    if (supabase && !demoMode) {
      const authenticatedUser = await getAuthenticatedUser();
      const isLeader = ['admin', 'director'].includes(data.bands.find((band) => band.id === activeBandId)?.role);
      if (existingSong.created_by !== authenticatedUser.id && !(existingSong.band_id === activeBandId && isLeader)) {
        throw new Error(existingSong.band_id
          ? 'Solo quien creó esta canción o un administrador/director de su banda puede editarla.'
          : 'Las canciones públicas solo pueden ser editadas por quien las creó.');
      }
      if (visibility !== existingSong.visibility && existingSong.created_by !== authenticatedUser.id) {
        throw new Error('Solo quien creó la canción puede cambiar su visibilidad o moverla entre bibliotecas.');
      }

      let update = supabase
        .from('songs')
        .update({ ...normalized, updated_at: new Date().toISOString() })
        .eq('id', songId);
      update = existingSong.band_id
        ? update.eq('band_id', existingSong.band_id)
        : update.is('band_id', null).eq('visibility', 'public');
      const { data: updated, error } = await update.select('*').maybeSingle();
      if (error) throw new Error(`No se pudo actualizar la canción: ${formatSupabaseError(error)}`);
      if (!updated) throw new Error('Supabase no devolvió la canción actualizada. La fila puede estar protegida por RLS o haber cambiado.');
      setRemoteSongs((current) => current.map((song) => song.id === songId ? updated : song));
      await refreshRemote();
      return;
    }
    persist({ ...data, songs: data.songs.map((song) => song.id === songId ? { ...song, ...normalized } : song) });
  }

  async function deleteSong(songId) {
    if (supabase && !demoMode) {
      const song = remoteSongs.find((item) => item.id === songId);
      if (!song || (song.band_id && song.band_id !== activeBandId) || (!song.band_id && song.visibility !== 'public')) {
        throw new Error('La canción no pertenece a la banda seleccionada o ya no está disponible.');
      }
      const authenticatedUser = await getAuthenticatedUser();
      const isLeader = ['admin', 'director'].includes(data.bands.find((band) => band.id === activeBandId)?.role);
      if (song.created_by !== authenticatedUser.id && !(song.band_id === activeBandId && isLeader)) {
        throw new Error(song.band_id
          ? 'Solo quien creó esta canción o un administrador/director de su banda puede eliminarla.'
          : 'Esta canción pública pertenece a otro usuario. Un administrador de banda no puede eliminar canciones globales ajenas.');
      }

      let deletion = supabase.from('songs').delete().eq('id', songId);
      deletion = song.band_id
        ? deletion.eq('band_id', activeBandId)
        : deletion.is('band_id', null).eq('visibility', 'public');
      const { data: deleted, error } = await deletion.select('id');
      if (error) throw new Error(`No se pudo eliminar la canción: ${formatSupabaseError(error)}`);
      if (!deleted?.some((item) => item.id === songId)) {
        console.error('DELETE de canción sin fila devuelta por Supabase.', {
          songId,
          bandId: song.band_id,
          createdBy: song.created_by,
          userId: authenticatedUser.id,
          role: data.bands.find((band) => band.id === activeBandId)?.role
        });
        throw new Error('Supabase no confirmó la eliminación. La fila puede estar protegida por RLS o haber cambiado; no se modificó la biblioteca local.');
      }

      setRemoteSongs((current) => current.filter((item) => item.id !== songId));
      setRemoteRepertoire((current) => current.filter((item) => item.song_id !== songId));
      setRemoteFavorites((current) => current.filter((id) => id !== songId));

      const cleanupWarning = 'No se eliminaron objetos de Storage automáticamente. Si había una partitura asociada, debe revisarse manualmente.';

      setRemoteScores((current) => current.filter((item) => item.song_id !== songId));
      await refreshRemote();
      return cleanupWarning;
    }

    const song = data.songs.find((item) => item.id === songId);
    if (!song || (song.band_id !== activeBandId && song.visibility !== 'public')) {
      throw new Error('La canción no pertenece a la banda seleccionada o ya no está disponible.');
    }
    persist({
      ...data,
      songs: data.songs.filter((item) => item.id !== songId),
      repertoire: data.repertoire.filter((item) => item.song_id !== songId),
      favorites: (data.favorites ?? []).filter((id) => id !== songId),
      scores: (data.scores ?? []).filter((item) => item.song_id !== songId)
    });
    return '';
  }

  async function toggleFavorite(songId) {
    if (supabase && !demoMode) { const exists = remoteFavorites.includes(songId); const result = exists ? await supabase.from('favorites').delete().eq('song_id', songId).eq('user_id', user.id) : await supabase.from('favorites').insert({ song_id: songId, user_id: user.id }); if (result.error) throw result.error; setRemoteFavorites((current) => exists ? current.filter((id) => id !== songId) : [...current, songId]); return; }
    const current = data.favorites ?? []; const exists = current.includes(songId); const favorites = exists ? current.filter((id) => id !== songId) : [...current, songId]; persist({ ...data, favorites });
  }

  async function saveProfile(changes) {
    if (supabase && !demoMode) {
      if (!user?.id) throw new Error('Tu sesión expiró. Inicia sesión de nuevo.');
      const allowedChanges = {
        full_name: changes.full_name,
        avatar_url: changes.avatar_url,
        primary_instrument: changes.primary_instrument,
        bio: changes.bio
      };
      const { data: updated, error } = await supabase
        .from('profiles')
        .update(allowedChanges)
        .eq('id', user.id)
        .select('id')
        .maybeSingle();
      if (error) throw new Error(`No se pudo actualizar tu perfil: ${formatSupabaseError(error)}`);
      if (!updated) throw new Error('No se encontró tu perfil para actualizar. Cierra sesión e inicia sesión de nuevo.');
      setRemoteProfile((current) => ({ ...current, ...allowedChanges }));
      return;
    }
    persist({ ...data, profile: { ...data.profile, ...changes } });
  }

  async function updateEvent(eventId, changes) {
    const normalized = { ...changes, end_time: changes.end_time || null };
    if (supabase && !demoMode) { const { error } = await supabase.from('events').update(normalized).eq('id', eventId); if (error) throw error; await refreshRemote(); return; }
    persist({ ...data, events: data.events.map((item) => item.id === eventId ? { ...item, ...normalized } : item) });
  }

  async function deleteEvent(eventId) {
    if (supabase && !demoMode) { const { error } = await supabase.from('events').delete().eq('id', eventId); if (error) throw error; await refreshRemote(); return; }
    persist({ ...data, events: data.events.filter((item) => item.id !== eventId) });
  }

  async function uploadScore(songId, file, options = {}) {
    requireActiveBand();
    if (!file || (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf'))) {
      throw new Error('Selecciona un archivo PDF válido.');
    }
    const maxSize = supabase && !demoMode ? 8 * 1024 * 1024 : 3 * 1024 * 1024;
    if (file.size > maxSize) throw new Error(`El PDF debe pesar máximo ${demoMode || !supabase ? '3' : '8'} MB en este modo.`);
    const header = new TextDecoder().decode(await file.slice(0, 1024).arrayBuffer());
    if (!header.includes('%PDF-')) throw new Error('El archivo seleccionado no contiene una cabecera PDF válida.');

    const sourceSongs = supabase && !demoMode ? remoteSongs : data.songs;
let song = sourceSongs.find((item) => item.id === songId);

if (!song && supabase && !demoMode) {
  const { data: fetchedSong, error: songError } = await supabase
    .from('songs')
    .select('id, band_id, visibility')
    .eq('id', songId)
    .maybeSingle();

  if (songError) {
    throw new Error(
      `No se pudo verificar la canción: ${formatSupabaseError(songError)}`
    );
  }

  song = fetchedSong;
}

if (
  !song ||
  (song.band_id && song.band_id !== activeBandId) ||
  (supabase && !demoMode && !song.band_id && song.visibility !== 'public')
) {
  throw new Error('No se encontró la canción dentro de la banda seleccionada.');
}

    if (supabase && !demoMode) {
      const isLeader = ['admin', 'director'].includes(data.bands.find((band) => band.id === activeBandId)?.role);
      if (!isLeader) throw new Error('Solo los administradores y directores pueden adjuntar o reemplazar partituras de la banda.');
      const authenticatedUser = await getAuthenticatedUser();
      const requestedPartName = String(options.partName || 'General').trim() || 'General';
      const requestedVisibility = options.visibility === 'public' ? 'public' : 'private';
      const partKey = String(options.partKey || 'general')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64) || 'general';
      const previousScore = remoteScores.find((item) =>
        item.song_id === songId &&
        item.band_id === activeBandId &&
        item.part_key === partKey
      );
      const path = `${activeBandId}/${songId}/${crypto.randomUUID()}-${partKey}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`;
      const storage = supabase.storage.from('scores');
      const { error: uploadError } = await storage.upload(path, file, { contentType: 'application/pdf' });
      if (uploadError) throw new Error(`No se pudo subir el PDF a Storage: ${formatSupabaseError(uploadError)}`);

      let associationError = null;
      try {
        const payload = {
          band_id: activeBandId,
          song_id: songId,
          part_key: partKey,
          part_name: requestedPartName,
          visibility: requestedVisibility,
          score_path: path,
          file_name: file.name,
          attached_by: authenticatedUser.id,
          updated_at: new Date().toISOString()
        };

        const existingAssociation = await supabase
          .from('band_song_scores')
          .select('band_id, song_id, part_key')
          .eq('band_id', activeBandId)
          .eq('song_id', songId)
          .eq('part_key', partKey)
          .maybeSingle();
        if (existingAssociation.error) throw existingAssociation.error;

        const association = existingAssociation.data
          ? await supabase
            .from('band_song_scores')
            .update(payload)
            .eq('band_id', activeBandId)
            .eq('song_id', songId)
            .eq('part_key', partKey)
            .select('*')
            .maybeSingle()
          : await supabase
            .from('band_song_scores')
            .insert(payload)
            .select('*')
            .single();
        const savedScore = association.data;
        const saveError = association.error;
        if (saveError) {
          associationError = saveError;
          throw new Error(formatBandScoreError(saveError));
        }
        if (!savedScore) throw new Error('Supabase no devolvió la relación canción-partitura guardada.');
        setRemoteScores((current) => [
        ...current.filter((item) => !(item.song_id === songId && item.part_key === partKey)),
          savedScore
        ]);
      } catch (metadataError) {
        let currentScore = null;
        let verificationError = null;
        try {
          const verification = await supabase
            .from('band_song_scores')
            .select('*')
            .eq('band_id', activeBandId)
            .eq('song_id', songId)
            .eq('part_key', partKey)
            .maybeSingle();
          if (verification.error) throw verification.error;
          currentScore = verification.data;
        } catch (error) {
          verificationError = error;
        }

        if (currentScore?.score_path === path) {
          setRemoteScores((current) => [
            ...current.filter((item) => !(item.song_id === songId && item.part_key === partKey)),
            currentScore
          ]);
          await refreshRemote();
          return {
            warning: 'Supabase confirmó la nueva asociación tras una respuesta ambigua; la partitura anterior no se eliminó de Storage.'
          };
        }

        setRemoteScores((current) => [
          ...current.filter((item) => !(item.song_id === songId && item.part_key === partKey)),
          ...(currentScore ? [currentScore] : [])
        ]);

        if (verificationError && associationError?.code !== 'PGRST205') {
          const verificationMessage = formatSupabaseError(verificationError);
          const warning = `No se pudo confirmar el resultado de la asociación. El PDF recién subido se conservó para evitar romper una posible referencia. Verificación: ${verificationMessage}`;
          setRemoteError(warning);
          console.error(warning, { path, error: verificationError, associationError });
          throw new Error(`El PDF se subió, pero no se pudo confirmar su asociación: ${metadataError.message}. ${warning}`);
        }

        let cleanupMessage = '';
        try {
          const { error: cleanupError } = await storage.remove([path]);
          if (cleanupError) throw cleanupError;
        } catch (cleanupError) {
          cleanupMessage = ` No se pudo limpiar el archivo recién subido: ${formatSupabaseError(cleanupError)}`;
          setRemoteError(cleanupMessage.trim());
          console.error('Falló la limpieza del PDF recién subido tras fallar su asociación.', {
            path,
            error: cleanupError
          });
        }
        throw new Error(`El PDF se subió, pero no se pudo asociar a esta banda: ${metadataError.message}.${cleanupMessage}`);
      }
      await refreshRemote();
      return previousScore ? { warning: 'La partitura anterior se conservó en Storage; solo se cambió la referencia de esta banda.' } : undefined;
    }
    const dataUrl = await new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('No se pudo leer el archivo PDF.')); reader.readAsDataURL(file); });
    const requestedPartName = String(options.partName || 'General').trim() || 'General';
    const requestedVisibility = options.visibility === 'public' ? 'public' : 'private';
    const partKey = String(options.partKey || 'general').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'general';
    const score = {
      band_id: activeBandId,
      song_id: songId,
      part_key: partKey,
      part_name: requestedPartName,
      visibility: requestedVisibility,
      score_url: dataUrl,
      file_name: file.name
    };
    const scores = [...(data.scores ?? []).filter((item) => !(item.band_id === activeBandId && item.song_id === songId && item.part_key === partKey)), score];
    persist({ ...data, scores });
  }

  async function deleteScore(songId, partKey = 'general') {
    requireActiveBand();
    if (supabase && !demoMode) {
      const isLeader = ['admin', 'director'].includes(data.bands.find((band) => band.id === activeBandId)?.role);
      if (!isLeader) throw new Error('Solo los administradores y directores pueden eliminar partituras de la banda.');
      await getAuthenticatedUser();
      const { data: deleted, error } = await supabase
        .from('band_song_scores')
        .delete()
        .eq('band_id', activeBandId)
        .eq('song_id', songId)
        .eq('part_key', partKey)
        .select('band_id, song_id, part_key')
        .maybeSingle();
      if (error) throw new Error(`No se pudo quitar la partitura de la banda: ${formatSupabaseError(error)}`);
      if (!deleted) throw new Error('Supabase no confirmó que la partitura estuviera asociada a esta banda.');

      setRemoteScores((current) => current.filter((item) => !(item.song_id === songId && item.part_key === partKey)));
      await refreshRemote();
      return 'El archivo permanece en Storage para evitar borrar una partitura que todavía pueda tener otra referencia válida.';
    }

    persist({ ...data, scores: (data.scores ?? []).filter((item) => !(item.band_id === activeBandId && item.song_id === songId && item.part_key === partKey)) });
    return '';
  }

  async function addMessage(content, kind = 'message') {
    if (!content.trim()) return;
    requireActiveBand();
    if (supabase && !demoMode) {
      const { error } = await supabase.from('messages').insert({ band_id: activeBandId, user_id: user.id, content: content.trim(), kind });
      if (error) throw error;
      await refreshRemote();
      return;
    }
    const message = { id: crypto.randomUUID(), band_id: activeBandId, author: user?.user_metadata?.full_name ?? 'Músico Demo', content: content.trim(), kind, created_at: new Date().toISOString() };
    persist({ ...data, messages: [...data.messages, message] });
  }

  async function addEvent(event) {
    requireActiveBand();
    const normalized = { ...event, end_time: event.end_time || null };
    if (supabase && !demoMode) {
      const { error } = await supabase.from('events').insert({ ...normalized, band_id: activeBandId, created_by: user.id });
      if (error) throw error;
      await refreshRemote();
      return;
    }
    persist({ ...data, events: [...data.events, { ...normalized, id: crypto.randomUUID(), band_id: activeBandId }] });
  }

  async function updateRepertoire(songId, status) {
    requireActiveBand();
    if (supabase && !demoMode) {
      const current = remoteRepertoire.find((item) => item.song_id === songId);
      const result = current
        ? await supabase.from('active_repertoire').update({ status }).eq('id', current.id)
        : await supabase.from('active_repertoire').insert({ band_id: activeBandId, song_id: songId, status, added_by: user.id });
      if (result.error) throw result.error;
      await refreshRemote();
      return;
    }
    const exists = data.repertoire.find((item) => item.band_id === activeBandId && item.song_id === songId);
    const repertoire = exists
      ? data.repertoire.map((item) => item.id === exists.id ? { ...item, status } : item)
      : [...data.repertoire, { id: crypto.randomUUID(), band_id: activeBandId, song_id: songId, status }];
    persist({ ...data, repertoire });
  }

  async function removeFromRepertoire(songId) {
    requireActiveBand();
    if (supabase && !demoMode) {
      const { data: removed, error } = await supabase
        .from('active_repertoire')
        .delete()
        .eq('band_id', activeBandId)
        .eq('song_id', songId)
        .select('id')
        .maybeSingle();
      if (error) throw new Error(`No se pudo quitar la canción del repertorio activo: ${formatSupabaseError(error)}`);
      if (!removed) throw new Error('Supabase no confirmó que la canción se quitara del repertorio activo.');
      setRemoteRepertoire((current) => current.filter((item) => item.song_id !== songId));
      await refreshRemote();
      return;
    }

    const exists = data.repertoire.some((item) => item.band_id === activeBandId && item.song_id === songId);
    if (!exists) throw new Error('La canción ya no está en el repertorio activo.');
    persist({
      ...data,
      repertoire: data.repertoire.filter((item) => !(item.band_id === activeBandId && item.song_id === songId))
    });
  }

  async function deleteMessage(messageId) {
    if (supabase && !demoMode) {
      const { error } = await supabase.from('messages').delete().eq('id', messageId);
      if (error) throw error;
      await refreshRemote();
      return;
    }
    persist({ ...data, messages: data.messages.filter((item) => item.id !== messageId) });
  }

  function resetDemo() {
    const fresh = resetDemoData();
    setData(fresh);
    setActiveBandId(fresh.activeBandId);
  }

  const value = useMemo(() => ({
    bands: data.bands, activeBand, activeBandId, switchBand, songs, folders, messages, events,
    repertoire, loadingBands: loadingBands || loadingRemote, createBand, getBandInviteCode, joinBand, addFolder, addSong, updateSong, deleteSong, uploadScore, deleteScore, toggleFavorite, favorites: (demoMode || !supabase ? (data.favorites ?? []) : remoteFavorites), addMessage, addEvent, updateEvent, deleteEvent,
    updateRepertoire, removeFromRepertoire, deleteMessage, refreshRemote, profile: (demoMode || !supabase ? data.profile : remoteProfile), saveProfile, notifications: messages.filter((item) => item.kind === 'announcement').slice(-8).reverse(), resetDemo,
    demoMode, remoteError
  }), [data, activeBand, activeBandId, songs, folders, messages, events, repertoire, loadingBands, loadingRemote, demoMode, user, refreshRemote, persist, remoteFavorites, remoteProfile, remoteError]);

  return <BandContext.Provider value={value}>{children}</BandContext.Provider>;
}

export function useBand() {
  const context = useContext(BandContext);
  if (!context) throw new Error('useBand debe usarse dentro de BandProvider');
  return context;
}
 