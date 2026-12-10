import { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Modal({
  title,
  onClose,
  children,
  className = '',
  closeOnEscape = true,
  closeOnBackdrop = true,
  showCloseButton = true
}) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (closeOnEscape && event.key === 'Escape') onClose();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, closeOnEscape]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => closeOnBackdrop && event.target === event.currentTarget && onClose()}>
      <section className={`modal-card ${className}`.trim()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-heading">
          <h2>{title}</h2>
          {showCloseButton && <button className="icon-button" type="button" onClick={onClose} aria-label="Cerrar ventana"><X size={18} /></button>}
        </div>
        {children}
      </section>
    </div>
  );
}
