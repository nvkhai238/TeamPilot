import test from 'node:test';
import assert from 'node:assert/strict';
import { hasPdfMarkers } from './briefUpload.ts';

test('PDF markers reject empty or truncated files and disguised text', () => {
  const encode = (text: string) => new TextEncoder().encode(text);
  assert.equal(hasPdfMarkers(encode('%PDF-1.7'), encode('startxref\n42\n%%EOF\n')), true);
  assert.equal(hasPdfMarkers(encode('%PDF-1.7'), encode('truncated')), false);
  assert.equal(hasPdfMarkers(encode('plain text'), encode('%%EOF')), false);
  assert.equal(hasPdfMarkers(encode(''), encode('')), false);
});
