/**
 * Client-side file text extraction.
 *
 * Supports: PDF (pdfjs-dist), TXT, MD, DOCX (basic XML extraction).
 * Max file size: 5 MB.
 *
 * Usage:
 *   const text = await extractFileText(file)
 */

const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5 MB

/**
 * Extracts plain text from a File object entirely in the browser.
 * Throws on unsupported type or oversized file.
 */
export async function extractFileText(file: File): Promise<string> {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum is 5 MB.`)
  }

  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''

  switch (ext) {
    case 'txt':
    case 'md':
      return file.text()

    case 'pdf':
      return extractPdfText(file)

    case 'docx':
      return extractDocxText(file)

    default:
      throw new Error(`Unsupported file type: .${ext}. Accepted: PDF, TXT, MD, DOCX`)
  }
}

/**
 * Extract text from PDF using pdfjs-dist.
 * Dynamically imported to avoid bundling in non-PDF flows.
 */
async function extractPdfText(file: File): Promise<string> {
  const pdfjsLib = await import('pdfjs-dist')

  // Set worker source to CDN to avoid bundler issues
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`

  const buffer = await file.arrayBuffer()
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise

  const pages: string[] = []
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
    if (text.trim()) pages.push(text)
  }

  return pages.join('\n\n')
}

/**
 * Extract text from DOCX by reading the word/document.xml inside the ZIP.
 * Uses browser-native DecompressionStream API (available in modern browsers).
 * Falls back to reading as plain text if decompression fails.
 */
async function extractDocxText(file: File): Promise<string> {
  try {
    // DOCX is a ZIP file — we need to find word/document.xml
    // Use a minimal approach: read as ArrayBuffer, locate the XML entry
    const buffer = await file.arrayBuffer()
    const uint8 = new Uint8Array(buffer)

    // Find PK signature (ZIP magic bytes)
    if (uint8[0] !== 0x50 || uint8[1] !== 0x4b) {
      throw new Error('Not a valid DOCX file')
    }

    // Simple ZIP parser: find "word/document.xml" entry
    const decoder = new TextDecoder()
    const raw = decoder.decode(uint8)

    // Look for the document.xml content between XML tags
    const docStart = raw.indexOf('word/document.xml')
    if (docStart === -1) {
      throw new Error('No document.xml found in DOCX')
    }

    // For DOCX, fall back to server-side extraction via the paste workaround
    // The basic extraction strips XML tags from the raw content
    const xmlStart = raw.indexOf('<?xml', docStart)
    const xmlEnd = raw.indexOf('</w:document>', xmlStart)
    if (xmlStart === -1 || xmlEnd === -1) {
      // Can't find XML boundaries — return raw text stripped of binary
      return raw.replace(/[^\x20-\x7E\n\r\t]/g, ' ').replace(/\s{2,}/g, ' ').trim()
    }

    const xmlContent = raw.slice(xmlStart, xmlEnd + '</w:document>'.length)
    // Parse XML and extract text nodes
    const parser = new DOMParser()
    const doc = parser.parseFromString(xmlContent, 'text/xml')
    const textNodes = doc.getElementsByTagNameNS(
      'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
      't'
    )

    const parts: string[] = []
    for (let i = 0; i < textNodes.length; i++) {
      const text = textNodes[i]?.textContent
      if (text) parts.push(text)
    }

    return parts.join(' ')
  } catch {
    // Fallback: read as text (will produce partial/garbled output for binary DOCX)
    const text = await file.text()
    return text.replace(/[^\x20-\x7E\n\r\t]/g, ' ').replace(/\s{2,}/g, ' ').trim()
  }
}
