import test from 'node:test';
import assert from 'node:assert/strict';
import { filterLibraryTips, LIBRARY_TIPS } from './prompt-library.ts';

test('filterLibraryTips returns all tips for todas with empty query', () => {
  const result = filterLibraryTips('todas', '');
  assert.equal(result.length, LIBRARY_TIPS.length);
});

test('filterLibraryTips filters by category cleanly', () => {
  const result = filterLibraryTips('codigo', '');
  assert.ok(result.length >= 2);
  assert.ok(result.every((t) => t.category === 'codigo'));
});

test('filterLibraryTips matches accent-insensitively on title and prompt', () => {
  const result = filterLibraryTips('todas', 'economica');
  assert.ok(result.some((t) => t.id === 'dia-lista-compras'));

  const ggufResult = filterLibraryTips('todas', 'termux');
  assert.ok(ggufResult.some((t) => t.id === 'codigo-termux-gguf'));
});
