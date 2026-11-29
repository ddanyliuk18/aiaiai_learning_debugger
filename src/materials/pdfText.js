// Page-aware PDF text extraction in the browser with pdf.js (vendored in vendor/pdfjs/).
// The PDF file never leaves the device: only the extracted text is kept (in this browser) and,
// in live mode, sent to the server for analysis. Loaded lazily, only when a PDF is added in
// live mode.

export class PdfExtractionError extends Error {
  constructor(message) { super(message); this.name = 'UserError'; }
}

export async function extractPdfPages(file, { maxPages = 150, maxChars = 60000, pageChars = 3500 } = {}) {
  let pdfjs;
  try {
    pdfjs = await import('../../vendor/pdfjs/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('../../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  } catch {
    throw new PdfExtractionError('The PDF reader could not be loaded. Check your connection and try again.');
  }
  let doc;
  try {
    const data = new Uint8Array(await file.arrayBuffer());
    doc = await pdfjs.getDocument({ data, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, enableXfa: false }).promise;
  } catch (err) {
    if (err?.name === 'PasswordException') throw new PdfExtractionError('This PDF is password-protected. Remove the password and upload it again.');
    throw new PdfExtractionError('This PDF could not be read. It may be damaged.');
  }
  const pages = [];
  let total = 0;
  let truncated = false;
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      if (i > maxPages || total >= maxChars) { truncated = true; break; }
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      let text = tc.items.map((it) => (typeof it.str === 'string' ? it.str + (it.hasEOL ? '\n' : ' ') : '')).join('')
        .replace(/[ \t ]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      page.cleanup();
      if (!text) continue;
      if (text.length > pageChars) { text = text.slice(0, pageChars); truncated = true; }
      if (total + text.length > maxChars) { text = text.slice(0, maxChars - total); truncated = true; }
      total += text.length;
      pages.push({ page: i, text });
    }
    return { pages, pageCount: doc.numPages, truncated, chars: total };
  } finally {
    doc.destroy();
  }
}
