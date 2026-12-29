import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAssetUrl } from './assetUrl';

test('resolveAssetUrl converts root-leading path to relative path', () => {
  const resolved = resolveAssetUrl('/models/athletes/01_emma.glb');
  assert.equal(resolved, './models/athletes/01_emma.glb');
});

test('resolveAssetUrl leaves external URLs unchanged', () => {
  const httpsUrl = 'https://example.com/model.glb';
  assert.equal(resolveAssetUrl(httpsUrl), httpsUrl);

  const dataUrl = 'data:application/json;base64,eyJuYW1lIjoiZXhhbXBsZSJ9';
  assert.equal(resolveAssetUrl(dataUrl), dataUrl);

  const blobUrl = 'blob:http://localhost:3000/uuid-test';
  assert.equal(resolveAssetUrl(blobUrl), blobUrl);
});

test('resolveAssetUrl handles empty strings gracefully', () => {
  assert.equal(resolveAssetUrl(''), '');
});
