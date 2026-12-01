// The game's patch and its version (server/patch.ts) and how the distribution answers the game's update check.
import { describe, expect, test } from 'bun:test';
import { isDistributionPath } from './app';
import { fnv1a32, patchInfo, patchManifest, sha256Hex } from './patch';
import { setup } from './uwapo/test-fixtures';

const PLUGIN = new TextEncoder().encode('3GX$0002 plugin bytes');
const INFO = { buildId: '3DD3168A', sha256: sha256Hex(PLUGIN), source: 'lanai-custom-stages 3dd3168' };

async function freePort(): Promise<number> {
  const probe = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: () => new Response() });
  const port = probe.port!;
  await probe.stop(true);
  return port;
}

async function distributing(options: Parameters<typeof setup>[0]) {
  const env = await setup(options);
  const port = await freePort();
  await env.request('/api/local/config', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ distribution: { enabled: true, port } }),
  });
  return { ...env, lan: (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${port}${path}`, init) };
}

describe('the game patch', () => {
  test('FNV-1a 32', () => {
    expect(fnv1a32(new Uint8Array())).toBe(0x811c9dc5);
    expect(fnv1a32(new TextEncoder().encode('a'))).toBe(0xe40c292c);
    expect(fnv1a32(new TextEncoder().encode('foobar'))).toBe(0xbf9cf968);
  });

  test('the version comes from the JSON only when its sha256 is the plugin', () => {
    const r = patchInfo(PLUGIN, INFO);
    expect(r).toEqual({
      info: {
        buildId: '3dd3168a',
        size: PLUGIN.length,
        fnv1a: fnv1a32(PLUGIN),
        sha256: INFO.sha256,
        source: INFO.source,
      },
    });
    expect(patchInfo(PLUGIN, { ...INFO, sha256: '0'.repeat(64) })).toHaveProperty('error');
    expect(patchInfo(PLUGIN, { ...INFO, buildId: 'xyz' })).toHaveProperty('error');
    expect(patchInfo(PLUGIN, null)).toHaveProperty('error');
  });

  test('patch.bin is 16 bytes: LCSP, build ID, size, FNV-1a', () => {
    const r = patchInfo(PLUGIN, INFO);
    if (!('info' in r)) throw new Error(r.error);
    const bin = patchManifest(r.info);
    const view = new DataView(bin.buffer);
    expect(bin.length).toBe(16);
    expect(new TextDecoder().decode(bin.subarray(0, 4))).toBe('LCSP');
    expect(view.getUint32(4, true)).toBe(fnv1a32(PLUGIN)); // the plugin compares its own file's FNV-1a
    expect(view.getUint32(8, true)).toBe(PLUGIN.length);
    expect(view.getUint32(12, true)).toBe(fnv1a32(PLUGIN));
  });

  test('the distribution answers the update check and the patch', async () => {
    const { lan, request } = await distributing({ patch: PLUGIN, patchInfo: INFO });
    const bin = new Uint8Array(await (await lan('/api/patch.bin')).arrayBuffer());
    expect(new DataView(bin.buffer).getUint32(4, true)).toBe(fnv1a32(PLUGIN));
    const ips = await lan('/api/patch/lanai-cs.3gx');
    expect(ips.status).toBe(200);
    expect(ips.headers.get('content-disposition')).toBeNull();
    expect(new Uint8Array(await ips.arrayBuffer())).toEqual(PLUGIN);
    expect((await lan('/api/patch.bin', { method: 'POST' })).status).toBe(405);
    const status = await (await request('/api/local/status')).json();
    expect(status).toMatchObject({ patch: true, patchBuildId: '3dd3168a', patchError: null });
    const download = await request('/api/local/patch');
    expect(download.headers.get('content-disposition')).toContain('lanai-cs.3gx');
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(PLUGIN);
  });

  test('without a known version the game is told nothing; the editor still offers the patch', async () => {
    const { lan, request } = await distributing({ patch: PLUGIN, patchInfo: { ...INFO, sha256: '0'.repeat(64) } });
    expect((await lan('/api/patch.bin')).status).toBe(404);
    expect((await lan('/api/patch/lanai-cs.3gx')).status).toBe(404);
    expect((await request('/api/local/patch')).status).toBe(200);
    const status = await (await request('/api/local/status')).json();
    expect(status).toMatchObject({ patch: true, patchBuildId: null });
    expect(status.patchError).toContain('sha256');
  });

  test('without the patch', async () => {
    const { lan, request } = await distributing({});
    expect((await lan('/api/patch.bin')).status).toBe(404);
    await expect((await request('/api/local/status')).json()).resolves.toMatchObject({
      patch: false,
      patchBuildId: null,
    });
  });

  test('the distribution paths', () => {
    expect(isDistributionPath('/api/patch.bin')).toBe(true);
    expect(isDistributionPath('/api/patch/lanai-cs.3gx')).toBe(true);
    expect(isDistributionPath('/api/patch/code.ips')).toBe(false);
    expect(isDistributionPath('/api/patch')).toBe(false);
    expect(isDistributionPath('/api/local/patch')).toBe(false);
  });
});
