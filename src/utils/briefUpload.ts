// Leave room for JSON fields after base64 encoding within Express's 4 MiB limit.
export const MAX_PDF_BYTES = 3_000_000;
export const MAX_TEXT_CHARS = 120_000;

export function hasPdfMarkers(header: Uint8Array, trailer: Uint8Array): boolean {
  const decoder = new TextDecoder();
  return /^%PDF-\d\.\d/.test(decoder.decode(header)) &&
    /%%EOF[\r\n\t\f ]*$/.test(decoder.decode(trailer));
}

export interface PdfUpload {
  fileName: string;
  pdfBase64: string;
}

export async function readPdfUpload(file: File): Promise<PdfUpload | { error: string }> {
  if (file.size === 0) {
    return { error: 'Tệp PDF đang rỗng. Vui lòng chọn tệp hợp lệ.' };
  }
  if (file.size > MAX_PDF_BYTES) {
    return { error: 'Tệp vượt quá giới hạn 3 MB. Vui lòng nén nhỏ hơn hoặc dán văn bản.' };
  }
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return { error: 'Chỉ hỗ trợ tệp định dạng PDF (.pdf).' };
  }

  try {
    const [header, trailer] = await Promise.all([
      file.slice(0, 8).arrayBuffer(),
      file.slice(-1024).arrayBuffer(),
    ]);
    if (!hasPdfMarkers(new Uint8Array(header), new Uint8Array(trailer))) {
      return { error: 'Tệp tải lên không đúng định dạng PDF hợp lệ.' };
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject();
      reader.onerror = () => reject();
      reader.readAsDataURL(file);
    });
    return { fileName: file.name, pdfBase64: dataUrl.slice(dataUrl.indexOf(',') + 1) };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Không đọc được tệp trên trình duyệt. Vui lòng thử lại.' };
  }
}
