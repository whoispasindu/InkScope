import { getDocument, PDFWorker, PixelsPerInch, type PageViewport, type PDFDocumentLoadingTask, type PDFPageProxy } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

export interface PdfPage {
  page: PDFPageProxy
  viewport: PageViewport
}

export interface Pdf {
  pages: PdfPage[]
  /** Keep the document open while this picture is on screen. */
  keep: () => () => void
}

async function readPages(task: PDFDocumentLoadingTask) {
  const pdf = await task.promise
  const pages: PdfPage[] = []
  // Read page sizes in small batches so a long paper can be stopped.
  while (pages.length < pdf.numPages && !task.destroyed) {
    const count = Math.min(32, pdf.numPages - pages.length)
    const batch = Array.from({ length: count }, (_, index) => pdf.getPage(pages.length + index + 1))
    for (const page of await Promise.all(batch)) {
      const viewport = page.getViewport({ scale: PixelsPerInch.PDF_TO_CSS_UNITS })
      const { width, height } = viewport
      if (!Number.isFinite(width + height) || width <= 0 || height <= 0) throw new Error('Invalid page size.')
      pages.push({ page, viewport })
    }
  }
  if (!pages.length) throw new Error('The PDF has no pages.')
  return pages
}

function load(data: Uint8Array, worker: PDFWorker) {
  return getDocument({
    data: new Uint8Array(data),
    worker,
    useWasm: false,
    enableXfa: false,
    stopAtErrors: false,
    maxImageSize: 100_000_000,
  })
}

export function openPdf(data: Uint8Array, show: (pdf: Pdf) => void, onProblem: (words: string) => void) {
  let port: Worker | undefined
  let worker: PDFWorker | undefined
  let task: PDFDocumentLoadingTask
  let closed = false
  let pictures = 0

  function stopWorker() {
    worker?.destroy()
    port?.terminate()
  }

  try {
    // Under file:// PDF.js would wrap the worker in a blob URL, which the app blocks.
    port = new Worker(workerUrl, { type: 'module' })
    worker = PDFWorker.create({ port })
    task = load(data, worker)
  } catch {
    stopWorker()
    onProblem('The PDF reader could not start.')
    return
  }

  function closeIfUnused() {
    if (closed && !pictures) void task.destroy().then(stopWorker, stopWorker)
  }

  function keep() {
    pictures++
    return () => {
      pictures--
      closeIfUnused()
    }
  }

  function close() {
    if (closed) return
    closed = true
    closeIfUnused()
  }

  port.onerror = () => {
    if (!closed) onProblem('The PDF reader could not start.')
    close()
    stopWorker()
  }
  readPages(task).then(
    (pages) => {
      if (!closed) show({ pages, keep })
    },
    () => {
      if (!closed) onProblem('The PDF could not be opened.')
      close()
    },
  )
  return close
}
