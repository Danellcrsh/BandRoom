const SCORE_BUCKET = 'scores';
const STORAGE_URL_PREFIX = `storage://${SCORE_BUCKET}/`;
const STORAGE_OBJECT_PREFIXES = [
  `/storage/v1/object/public/${SCORE_BUCKET}/`,
  `/storage/v1/object/sign/${SCORE_BUCKET}/`,
  `/storage/v1/object/authenticated/${SCORE_BUCKET}/`
];

function decodePath(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function getScoreStoragePath(scoreUrl) {
  if (!scoreUrl) return null;
  if (scoreUrl.startsWith(STORAGE_URL_PREFIX)) {
    return decodePath(scoreUrl.slice(STORAGE_URL_PREFIX.length));
  }

  try {
    const url = new URL(scoreUrl);
    const projectUrl = new URL(import.meta.env.VITE_SUPABASE_URL);
    if (url.origin !== projectUrl.origin) return null;

    const prefix = STORAGE_OBJECT_PREFIXES.find((item) => url.pathname.startsWith(item));
    return prefix ? decodePath(url.pathname.slice(prefix.length)) : null;
  } catch {
    return null;
  }
}

export function getScoreFileName(scoreUrl, savedName) {
  if (savedName) return savedName;

  const storagePath = getScoreStoragePath(scoreUrl);
  if (storagePath) {
    const name = storagePath.split('/').pop() ?? '';
    return decodePath(name).replace(/^\d{13}-/, '') || 'Documento PDF';
  }

  try {
    const url = new URL(scoreUrl);
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      return decodePath(url.pathname.split('/').pop() ?? '') || 'Documento PDF';
    }
  } catch {
    return 'Documento PDF';
  }

  return 'Documento PDF';
}

export async function resolveScoreUrl(scoreUrl, supabase) {
  const path = getScoreStoragePath(scoreUrl);
  if (!path || !supabase) return scoreUrl;

  const { data, error } = await supabase.storage.from(SCORE_BUCKET).createSignedUrl(path, 60 * 60);
  if (error) {
    const details = [
      error.code ? `Código ${error.code}` : '',
      error.message,
      error.details ? `Detalles: ${error.details}` : '',
      error.hint ? `Sugerencia: ${error.hint}` : ''
    ].filter(Boolean).join(' — ');
    throw new Error(`No se pudo generar un enlace seguro para la partitura: ${details}`);
  }
  if (!data?.signedUrl) throw new Error('Supabase no devolvió una URL para el PDF.');
  return data.signedUrl;
}
