export function formatDate(value, options = { day: 'numeric', month: 'short' }) {
  if (!value) return 'Sin fecha';
  return new Intl.DateTimeFormat('es-CO', options).format(new Date(`${value}T12:00:00`));
}

export function formatTime(value) {
  if (!value) return '';
  return value.slice(0, 5);
}

export function relativeTime(value) {
  const date = new Date(value);
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (minutes < 1) return 'Ahora';
  if (minutes < 60) return `Hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Hace ${hours} h`;
  return formatDate(value.slice(0, 10));
}
