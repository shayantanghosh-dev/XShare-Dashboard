/* ────────────────────────────────────────────────────────────────────────────
   Client-side resume text extraction for the ATS checker.
     • PDF  → pdf.js (pdfjs-dist v6), worker wired through Vite's ?url import
     • DOCX → mammoth (browser build), raw text
     • TXT  → read directly
   Returns { text, words, parseable, kind }. `parseable` is false when extraction
   yields almost nothing (e.g. a scanned/image-only PDF), so the UI can warn.
─────────────────────────────────────────────────────────────────────────────*/


// Null bytes + non-breaking spaces. Built from char codes so the source file
// contains no literal control characters.
const MAX_EXTRACTED_CHARS = 250_000
const JUNK_CHARS = new RegExp('[' + String.fromCharCode(0) + String.fromCharCode(160) + ']', 'g')

async function extractPdf(file) {
  const [pdfjsLib, { default: workerUrl }] = await Promise.all([
    import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  ])
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl
  const buf = await file.arrayBuffer()
  const task = pdfjsLib.getDocument({ data: buf, isEvalSupported: false })
  try {
  const pdf = await task.promise
  if (pdf.numPages > 50) throw new Error("PDF exceeds 50 pages.")
  let out = ''
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p)
    const content = await page.getTextContent()
    for (const item of content.items) {
      out += item.str || ''
      out += item.hasEOL ? '\n' : ' '
      if (out.length > MAX_EXTRACTED_CHARS) throw new Error('Resume text exceeds 250,000 characters.')
    }
    out += '\n'
  }
  return out
  } finally { await task.destroy() }
}

async function extractDocx(file) {
  const { default: mammoth } = await import('mammoth/mammoth.browser')
  const arrayBuffer = await file.arrayBuffer()
  const { value } = await mammoth.extractRawText({ arrayBuffer })
  return value || ''
}

export async function extractText(file) {
  if (file.size > 10 * 1024 * 1024) throw new Error("File exceeds 10 MB.")
  const name = (file.name || '').toLowerCase()
  const ext = name.includes('.') ? name.split('.').pop() : ''

  let text
  let kind

  if (ext === 'pdf' || file.type === 'application/pdf') {
    kind = 'pdf'
    text = await extractPdf(file)
  } else if (ext === 'docx') {
    kind = 'docx'
    text = await extractDocx(file)
  } else if (ext === 'doc') {
    throw new Error('Legacy ".doc" files are not supported — please upload a PDF or .docx.')
  } else if (ext === 'txt' || file.type === 'text/plain') {
    kind = 'txt'
    text = await file.text()
  } else {
    throw new Error("Only PDF, DOCX and TXT files are supported.")
  }

  if ((text || '').length > MAX_EXTRACTED_CHARS) throw new Error('Resume text exceeds 250,000 characters.')
  const clean = (text || '')
    .replace(JUNK_CHARS, ' ')           // null bytes + nbsp -> space
    .replace(/[ \t]+/g, ' ')            // collapse runs of spaces/tabs
    .replace(/[ \t]*\n[ \t]*/g, '\n')   // trim spaces around line breaks
    .replace(/\n{3,}/g, '\n\n')         // cap blank lines
    .trim()

  const words = clean ? clean.split(/\s+/).length : 0
  return { text: clean, words, parseable: words >= 40, kind }
}
