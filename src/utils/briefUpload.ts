// Leave room for JSON fields after base64 encoding within Express's 4 MiB limit.
export const MAX_PDF_BYTES = 3_000_000;
export const MAX_TEXT_CHARS = 120_000;

export function hasPdfMarkers(header: Uint8Array, trailer: Uint8Array): boolean {
  const decoder = new TextDecoder();
  return /^%PDF-\d\.\d/.test(decoder.decode(header)) &&
    /%%EOF[\r\n\t\f ]*$/.test(decoder.decode(trailer));
}
