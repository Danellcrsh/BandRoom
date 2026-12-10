const STORAGE_KEY = 'bandroom-demo-v1';

const initialData = {
  scores: [],
  bands: [
    { id: 'band-1', name: 'The Midnight Notes', description: 'Rock alternativo · Ensayos semanales', invite_code: 'MIDNIGHT', role: 'Administrador' },
    { id: 'band-2', name: 'Ensamble Central', description: 'Repertorio instrumental', invite_code: 'CENTRAL', role: 'Músico' }
  ],
  activeBandId: 'band-1',
  folders: [
    { id: 'folder-1', band_id: 'band-1', name: 'Rock clásico' },
    { id: 'folder-2', band_id: 'band-1', name: 'Temas propios' },
    { id: 'folder-3', band_id: 'band-2', name: 'Repertorio sinfónico' }
  ],
  songs: [
    { id: 'song-1', folder_id: 'folder-1', band_id: 'band-1', title: 'Dreams', composer: 'Fleetwood Mac', bpm: 120, time_signature: '4/4', musical_key: 'F mayor', instrument: 'Batería', difficulty: 'Intermedio', status: 'En ensayo', visibility: 'private', reference_url: '', score_url: '' },
    { id: 'song-2', folder_id: 'folder-1', band_id: 'band-1', title: 'Do I Wanna Know?', composer: 'Arctic Monkeys', bpm: 85, time_signature: '4/4', musical_key: 'G menor', instrument: 'Batería', difficulty: 'Intermedio', status: 'En preparación', visibility: 'private', reference_url: '', score_url: '' },
    { id: 'song-3', folder_id: 'folder-2', band_id: 'band-1', title: 'Take Five', composer: 'Paul Desmond', bpm: 174, time_signature: '5/4', musical_key: 'Eb menor', instrument: 'Piano', difficulty: 'Avanzado', status: 'Por estudiar', visibility: 'private', reference_url: '', score_url: '' },
    { id: 'song-4', folder_id: 'folder-3', band_id: 'band-2', title: 'Libertango', composer: 'Astor Piazzolla', bpm: 128, time_signature: '4/4', musical_key: 'A menor', instrument: 'Ensamble', difficulty: 'Avanzado', status: 'Lista para presentación', visibility: 'private', reference_url: '', score_url: '' }
  ],
  messages: [
    { id: 'msg-1', band_id: 'band-1', author: 'Sofía', content: '¿Revisamos el final de Dreams en el próximo ensayo?', kind: 'message', created_at: new Date(Date.now() - 1000 * 60 * 45).toISOString() },
    { id: 'msg-2', band_id: 'band-1', author: 'Director', content: 'Ensayo confirmado para el jueves. Lleguemos 15 minutos antes.', kind: 'announcement', created_at: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString() }
  ],
  events: [
    { id: 'event-1', band_id: 'band-1', title: 'Ensayo general', event_date: dateAfter(2), start_time: '18:00', end_time: '20:00', location: 'Sala principal', event_type: 'Ensayo', description: 'Revisar repertorio activo.' },
    { id: 'event-2', band_id: 'band-1', title: 'Presentación acústica', event_date: dateAfter(9), start_time: '19:30', end_time: '21:00', location: 'Auditorio', event_type: 'Presentación', description: 'Llegar con instrumentos y accesorios.' }
  ],
  repertoire: [
    { id: 'rep-1', band_id: 'band-1', song_id: 'song-1', status: 'En ensayo' },
    { id: 'rep-2', band_id: 'band-1', song_id: 'song-2', status: 'En preparación' }
  ],
  profile: { full_name: 'Músico Demo', primary_instrument: 'Batería', bio: 'Músico y parte de varias agrupaciones.' }
};

function dateAfter(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

export function loadDemoData() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch (error) {
    console.error('No se pudieron leer los datos locales:', error);
  }
  saveDemoData(initialData);
  return structuredClone(initialData);
}

export function saveDemoData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error('No se pudieron guardar los datos locales:', error);
    return false;
  }
}

export function resetDemoData() {
  const fresh = structuredClone(initialData);
  saveDemoData(fresh);
  return fresh;
}
