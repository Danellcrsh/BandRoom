import { useState } from 'react';
import { Megaphone, MessageCircle, Send, Trash2 } from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import { useBand } from '../context/BandContext';
import { useAuth } from '../context/AuthContext';
import { relativeTime } from '../lib/format';

export default function MessagesPage() {
  const { messages, addMessage, deleteMessage, activeBand } = useBand();
  const { user, demoMode } = useAuth();
  const [text, setText] = useState('');
  const [kind, setKind] = useState('message');
  const [error, setError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [notice, setNotice] = useState('');
  const sorted = [...messages].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

  async function submit(event) {
    event.preventDefault();
    setError('');
    try { await addMessage(text, kind); setText(''); setKind('message'); }
    catch (err) { setError(err.message); }
  }

  function removeMessage(id) { const message = messages.find((item) => item.id === id); if (message) setDeleteTarget(message); }
  async function confirmRemoveMessage() { await deleteMessage(deleteTarget.id); setNotice('Mensaje eliminado.'); }

  return (
    <div className="page-content messages-page">
      <div className="page-title-row"><div><span className="eyebrow">COMUNICACIÓN DE LA BANDA</span><h1>Mensajes</h1><p>Ideas, avisos y detalles para que todos estén en la misma página.</p></div><span className="context-chip">{activeBand?.name || 'Sin banda seleccionada'}</span></div>
      <section className="panel chat-panel">
        <div className="chat-header"><div className="chat-band-icon"><MessageCircle size={20} /></div><div><strong>{activeBand?.name || 'Tu banda'}</strong><span>Tablón de comunicación</span></div></div>
        <div className="chat-messages">
          {sorted.length ? sorted.map((message) => <article className={`chat-message ${message.kind === 'announcement' ? 'announcement-message' : ''}`} key={message.id}><div className="avatar">{(message.author || 'M')[0].toUpperCase()}</div><div className="chat-message-body"><div className="chat-message-meta"><strong>{message.author || 'Músico'}</strong><span>{relativeTime(message.created_at)}</span>{message.kind === 'announcement' && <span className="announcement-tag"><Megaphone size={12} /> ANUNCIO</span>}</div><p>{message.content}</p></div>{(demoMode || message.user_id === user?.id) && <button className="icon-button delete-message" aria-label="Eliminar mensaje" onClick={() => removeMessage(message.id)}><Trash2 size={15} /></button>}</article>) : <div className="empty-state"><p>Todavía no hay mensajes. Puedes dejar aquí el primer aviso.</p></div>}
        </div>
        <form className="chat-composer" onSubmit={submit}><select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Tipo de mensaje"><option value="message">Mensaje</option><option value="announcement">Anuncio</option></select><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Escribe algo para tu banda..." maxLength="1000" /><button className="primary-button" disabled={!text.trim()}><Send size={16} /> Enviar</button></form>
        {error && <p className="form-alert error-alert chat-error">{error}</p>}
      </section>
      {notice && <p className="form-alert success-alert">{notice}</p>}
      {deleteTarget && <ConfirmDialog title="¿Eliminar mensaje?" message="Esta acción eliminará el mensaje de la conversación de la banda." confirmLabel="Eliminar mensaje" busyLabel="Eliminando mensaje..." onConfirm={confirmRemoveMessage} onCancel={() => setDeleteTarget(null)} />}
      {demoMode && <p className="mode-note">Modo demo: los mensajes se guardan solamente en este navegador. Con Supabase configurado se comparten entre integrantes.</p>}
    </div>
  );
}
