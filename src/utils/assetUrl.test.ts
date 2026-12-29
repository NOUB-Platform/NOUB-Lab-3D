import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveAssetUrl,
  getAssetUrlCandidates,
  setPreferPublicPrefix,
  isPreferPublicPrefix,
  fetchJsonWithAssetFallback,
  loadGltfWithAssetFallback,
} from './assetUrl';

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

test('getAssetUrlCandidates generates both standard and public-prefixed candidates', () => {
  setPreferPublicPrefix(false);
  const candidates = getAssetUrlCandidates('/models/anatomy_proto/catalog.json');
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0], './models/anatomy_proto/catalog.json');
  assert.equal(candidates[1], './public/models/anatomy_proto/catalog.json');
});

test('getAssetUrlCandidates prioritizes public prefix when preferPublicPrefix is true', () => {
  setPreferPublicPrefix(true);
  assert.equal(isPreferPublicPrefix(), true);
  const candidates = getAssetUrlCandidates('/models/anatomy_proto/catalog.json');
  assert.equal(candidates.length, 2);
  assert.equal(candidates[0], './public/models/anatomy_proto/catalog.json');
  assert.equal(candidates[1], './models/anatomy_proto/catalog.json');
  setPreferPublicPrefix(false);
});

test('getAssetUrlCandidates handles path already starting with public', () => {
  setPreferPublicPrefix(false);
  const candidates = getAssetUrlCandidates('/public/models/athletes/01_emma.glb');
  assert.equal(candidates[0], './models/athletes/01_emma.glb');
  assert.equal(candidates[1], './public/models/athletes/01_emma.glb');
});

test('fetchJsonWithAssetFallback falls back to candidate 2 if candidate 1 returns 404', async () => {
  setPreferPublicPrefix(false);
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const urlStr = String(input);
      if (urlStr.includes('/public/models/test.json')) {
        return new Response(JSON.stringify({ success: true, from: 'public' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('Not found', { status: 404 });
    };

    const data = await fetchJsonWithAssetFallback<{ success: boolean; from: string }>(
      '/models/test.json',
    );
    assert.equal(data.success, true);
    assert.equal(data.from, 'public');
    assert.equal(isPreferPublicPrefix(), true);
  } finally {
    globalThis.fetch = originalFetch;
    setPreferPublicPrefix(false);
  }
});

test('loadGltfWithAssetFallback falls back if first candidate fails', async () => {
  setPreferPublicPrefix(false);
  const fakeLoader = {
    load: (
      url: string,
      onLoad: (data: any) => void,
      _onProgress?: unknown,
      onError?: (err: unknown) => void,
    ) => {
      if (url.includes('/public/')) {
        onLoad({ scene: { name: 'loaded_scene' } });
      } else {
        onError?.(new Error('404 Not Found'));
      }
    },
  };

  const result = await loadGltfWithAssetFallback<{ scene: { name: string } }>(
    fakeLoader,
    '/models/test.glb',
  );
  assert.equal(result.scene.name, 'loaded_scene');
  assert.equal(isPreferPublicPrefix(), true);
  setPreferPublicPrefix(false);
});
