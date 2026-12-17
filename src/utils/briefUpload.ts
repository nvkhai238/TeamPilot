export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_TEXT_CHARS = 120_000;

export function hasPdfMarkers(header: Uint8Array, trailer: Uint8Array): boolean {
  const decoder = new TextDecoder();
  return /^%PDF-\d\.\d/.test(decoder.decode(header)) &&
    /%%EOF[\r\n\t\f ]*$/.test(decoder.decode(trailer));
}
