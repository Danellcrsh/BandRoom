import { useRef, useState } from 'react';
import Modal from './Modal';

export default function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  busyLabel = 'Procesando...',
  onConfirm,
  onCancel
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);

  async function confirm() {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');

    try {
      await onConfirm();
      onCancel();
    } catch (confirmError) {
      setError(confirmError?.message || 'No se pudo completar la operación.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function closeIfIdle() {
    if (!submitting.current) onCancel();
  }

  return (
    <Modal
      title={title}
      onClose={closeIfIdle}
      className="confirm-modal"
      closeOnEscape={!busy}
      closeOnBackdrop={!busy}
      showCloseButton={!busy}
    >
      <p className="confirm-message">{message}</p>
      {error && <p className="form-alert error-alert" role="alert">{error}</p>}
      <div className="confirm-actions">
        <button className="quiet-button" type="button" onClick={closeIfIdle} disabled={busy}>
          {cancelLabel}
        </button>
        <button className="danger-button" type="button" onClick={confirm} disabled={busy}>
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
