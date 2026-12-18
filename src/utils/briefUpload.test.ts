import test from 'node:test';
import assert from 'node:assert/strict';
import { hasPdfMarkers, MAX_PDF_BYTES, readPdfUpload } from './briefUpload.ts';

test('PDF markers reject empty or truncated files and disguised text', () => {
  const encode = (text: string) => new TextEncoder().encode(text);
  assert.equal(hasPdfMarkers(encode('%PDF-1.7'), encode('startxref\n42\n%%EOF\n')), true);
  assert.equal(hasPdfMarkers(encode('%PDF-1.7'), encode('truncated')), false);
  assert.equal(hasPdfMarkers(encode('plain text'), encode('%%EOF')), false);
  assert.equal(hasPdfMarkers(encode(''), encode('')), false);
});

test('PDF upload preserves validation order and Vietnamese errors', async () => {
  for (const [file, error] of [
    [new File([], 'empty.txt'), 'Tệp PDF đang rỗng. Vui lòng chọn tệp hợp lệ.'],
    [new File([new Uint8Array(MAX_PDF_BYTES + 1)], 'large.pdf'), 'Tệp vượt quá giới hạn 3 MB. Vui lòng nén nhỏ hơn hoặc dán văn bản.'],
    [new File(['%PDF-1.7\n%%EOF'], 'text.txt'), 'Chỉ hỗ trợ tệp định dạng PDF (.pdf).'],
    [new File(['%PDF-1.7\ntruncated'], 'bad.pdf'), 'Tệp tải lên không đúng định dạng PDF hợp lệ.'],
  ] as const) {
    assert.deepEqual(await readPdfUpload(file), { error });
  }
});

test('PDF upload accepts the extension or MIME type and strips the FileReader prefix', async (t) => {
  const content = '%PDF-1.7\n%%EOF\n';
  const pdfBase64 = Buffer.from(content).toString('base64');
  // Node provides File and Blob but no FileReader.
  Object.assign(globalThis, { FileReader: class {
    result = `data:application/pdf;base64,${pdfBase64}`;
    onload!: () => void;
    readAsDataURL() { this.onload(); }
  } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'FileReader'); });
  for (const file of [new File([content], 'CV.PDF'), new File([content], 'brief', { type: 'application/pdf' })]) {
    assert.deepEqual(await readPdfUpload(file), { fileName: file.name, pdfBase64 });
  }
});
