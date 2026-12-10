import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, ZoomIn, ZoomOut } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { resolveScoreUrl } from '../lib/scoreFiles';

function describePdfError(error) {
  if (error?.name === 'InvalidPDFException' || error?.name === 'FormatError') {
    return 'El archivo no parece ser un PDF válido o está dañado.';
  }
  if (error?.name === 'MissingPDFException' || error?.status === 404) {
    return 'No se encontró el PDF. Puede que se haya eliminado o movido.';
  }
  return `No se pudo abrir el PDF. Verifica que el enlace y los permisos de lectura sigan vigentes.${error?.message ? ` Detalle: ${error.message}` : ''}`;
}

export default function PdfViewer({ source, fileName }) {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const renderTaskRef = useRef(null);
  const [pdfDocument, setPdfDocument] = useState(null);
  const [resolvedSource, setResolvedSource] = useState('');
  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [fitWidth, setFitWidth] = useState(true);
  const [containerWidth, setContainerWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const observer = new ResizeObserver(([entry]) => {
      setContainerWidth(entry.contentRect.width);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    let loadingTask;

    setPdfDocument(null);
    setResolvedSource('');
    setPageNumber(1);
    setPageCount(0);
    setLoading(true);
    setError('');

    async function loadPdf() {
      try {
        const url = await resolveScoreUrl(source, supabase);
        if (cancelled) return;

        setResolvedSource(url);
        const [pdfjs, worker] = await Promise.all([
          import('pdfjs-dist'),
          import('pdfjs-dist/build/pdf.worker.min.mjs?url')
        ]);
        if (cancelled) return;
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
        loadingTask = pdfjs.getDocument({ url });
        const document = await loadingTask.promise;
        if (cancelled) {
          await document.destroy();
          return;
        }

        setPdfDocument(document);
        setPageCount(document.numPages);
      } catch (loadError) {
        if (!cancelled) setError(describePdfError(loadError));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    if (source) {
      loadPdf();
    } else {
      setError('No hay un archivo PDF asociado a esta canción.');
      setLoading(false);
    }

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      if (loadingTask) loadingTask.destroy();
    };
  }, [source]);

  useEffect(() => {
    if (!pdfDocument || !canvasRef.current || !containerWidth) return undefined;

    let cancelled = false;
    let renderTask;

    async function renderPage() {
      setRendering(true);
      try {
        const page = await pdfDocument.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const baseScale = fitWidth
          ? Math.min(containerWidth / baseViewport.width, 3)
          : 1;
        const viewport = page.getViewport({ scale: baseScale * zoom });
        const outputScale = window.devicePixelRatio || 1;
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');

        canvas.width = Math.floor(viewport.width * outputScale);
        canvas.height = Math.floor(viewport.height * outputScale);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        renderTask = page.render({
          canvasContext: context,
          viewport,
          transform: outputScale === 1 ? null : [outputScale, 0, 0, outputScale, 0, 0]
        });
        renderTaskRef.current = renderTask;
        await renderTask.promise;
      } catch (renderError) {
        if (!cancelled && renderError?.name !== 'RenderingCancelledException') {
          setError(describePdfError(renderError));
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    }

    renderPage();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDocument, pageNumber, zoom, fitWidth, containerWidth]);

  function changeZoom(amount) {
    setZoom((current) => Math.min(3, Math.max(0.5, Math.round((current + amount) * 100) / 100)));
  }

  return (
    <section className="pdf-viewer" aria-label="Visor de partitura PDF">
      <div className="pdf-viewer-toolbar">
        <div className="pdf-viewer-pages">
          <button type="button" className="quiet-button" onClick={() => setPageNumber((page) => page - 1)} disabled={!pdfDocument || pageNumber <= 1} aria-label="Página anterior">
            <ChevronLeft size={16} /> Anterior
          </button>
          <span aria-live="polite">Página {pageCount ? pageNumber : '—'} de {pageCount || '—'}</span>
          <button type="button" className="quiet-button" onClick={() => setPageNumber((page) => page + 1)} disabled={!pdfDocument || pageNumber >= pageCount} aria-label="Página siguiente">
            Siguiente <ChevronRight size={16} />
          </button>
        </div>
        <div className="pdf-viewer-zoom">
          <button type="button" className="icon-button" onClick={() => changeZoom(-0.2)} disabled={!pdfDocument || zoom <= 0.5} aria-label="Reducir zoom">
            <ZoomOut size={17} />
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" className="icon-button" onClick={() => changeZoom(0.2)} disabled={!pdfDocument || zoom >= 3} aria-label="Aumentar zoom">
            <ZoomIn size={17} />
          </button>
          <button type="button" className={`quiet-button ${fitWidth ? 'selected' : ''}`} onClick={() => { setFitWidth(true); setZoom(1); }} disabled={!pdfDocument}>
            Ajustar al ancho
          </button>
        </div>
      </div>
      {fileName && <div className="pdf-viewer-filename">{fileName}</div>}
      {resolvedSource && (
        <a className="pdf-viewer-open" href={resolvedSource} target="_blank" rel="noreferrer">
          <ExternalLink size={14} /> Abrir aparte
        </a>
      )}
      <div className="pdf-viewer-page" ref={containerRef}>
        {loading && <p className="pdf-viewer-message" role="status">Cargando partitura…</p>}
        {!loading && error && <p className="pdf-viewer-message error-alert" role="alert">{error}</p>}
        {!loading && !error && rendering && <p className="pdf-viewer-rendering" role="status">Renderizando página…</p>}
        <canvas
          ref={canvasRef}
          className="pdf-viewer-canvas"
          aria-label={`Página ${pageNumber} de ${pageCount}: ${fileName || 'partitura'}`}
          hidden={loading || Boolean(error)}
        />
      </div>
    </section>
  );
}
