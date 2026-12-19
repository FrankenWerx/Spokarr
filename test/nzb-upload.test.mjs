// "Send the NZB file": Spokarr fetches a release's NZB itself and hands SABnzbd and NZBGet the file, not the
// link – a client behind a VPN container could not reach Prowlarr or the indexer and hung on the URL.
// The default stays "send the link", as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'spk-nzb-'));
const { state, loadState } = await import('../src/store.mjs');
await loadState();
const { sendToNzbget } = await import('../src/nzbget.mjs');
const { sendToSab } = await import('../src/sab.mjs');
const { fetchNzb } = await import('../src/nzbfile.mjs');

const NZB = '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE nzb PUBLIC "-//newzBin//DTD NZB 1.1//EN" "http://www.newzbin.com/DTD/nzb/nzb-1.1.dtd">\n<nzb xmlns="http://www.newzbin.com/DTD/2003/nzb"><file subject="x"></file></nzb>';
const answers = {
  '/ok': () => new Response(NZB, { headers: { 'content-type': 'application/x-nzb' } }),
  '/redirect': () => new Response(null, { status: 302, headers: { location: 'http://ix.test/ok' } }),
  '/gz': () => new Response(gzipSync(Buffer.from(NZB)), { headers: { 'content-type': 'application/x-gzip' } }),
  '/limit': () => new Response('<?xml version="1.0"?><error code="429" description="Request limit reached"/>'),
  '/html': () => new Response('<html><head><title>Just a moment...</title></head><body>checking</body></html>'),
  '/gone': () => new Response('Not Found', { status: 404 }),
};
const calls = [];
globalThis.fetch = async (u, init = {}) => {
  const url = new URL(String(u));
  if (url.hostname === 'ix.test') {
    const a = answers[url.pathname];
    if (!a) throw new TypeError('fetch failed');
    // fetch follows a redirect on its own; the mock does it the same way
    const r = a();
    if (r.status === 302 && init.redirect !== 'manual') return globalThis.fetch(r.headers.get('location'), init);
    return r;
  }
  if (url.hostname === 'nzbget.test') {
    const body = JSON.parse(init.body);
    calls.push({ client: 'nzbget', body });
    return Response.json({ result: body.method === 'append' ? 42 : null });
  }
  if (url.hostname === 'sab.test') {
    const f = init.body?.get?.('name');
    calls.push({ client: 'sab', mode: url.searchParams.get('mode'), method: init.method, file: f && { name: f.name, text: await f.text() }, nzbname: url.searchParams.get('nzbname'), cat: url.searchParams.get('cat') });
    return Response.json({ status: true, nzo_ids: ['SABnzbd_nzo_1'] });
  }
  throw new Error('network blocked: ' + u);
};
Object.assign(state.settings.nzbget, { enabled: true, url: 'http://nzbget.test', username: 'u', password: 'p', category: 'books' });
Object.assign(state.settings.sab, { enabled: true, url: 'http://sab.test', apiKey: 'k', category: 'spokarr' });
const book = { title: 'Project Hail Mary', authors: ['Andy Weir'] };
const rel = (p) => ({ link: `http://ix.test${p}`, indexer: 'NZBgeek (Prowlarr)', protocol: 'usenet' });

test('by default the link is sent and the client fetches the NZB, as before', async () => {
  assert.equal(state.settings.nzbget.nzbSend, 'url');
  assert.equal(state.settings.sab.nzbSend, 'url');
  calls.length = 0;
  // a link Spokarr itself could not use: it is passed on untouched, Spokarr does not fetch it
  await sendToNzbget(book, rel('/unreachable'));
  assert.equal(calls.find((c) => c.body?.method === 'append').body.params[1], 'http://ix.test/unreachable');
  const origFetch = globalThis.fetch;
  let sabUrl;
  globalThis.fetch = async (u, init) => { if (new URL(String(u)).hostname === 'sab.test') sabUrl = new URL(String(u)); return origFetch(u, init); };
  try { await sendToSab(book, rel('/unreachable')); } finally { globalThis.fetch = origFetch; }
  assert.equal(sabUrl.searchParams.get('mode'), 'addurl');
  assert.equal(sabUrl.searchParams.get('name'), 'http://ix.test/unreachable');
  state.settings.nzbget.nzbSend = 'file';
  state.settings.sab.nzbSend = 'file';
});

test('NZBGet gets the NZB content (base64), not the URL', async () => {
  calls.length = 0;
  assert.equal(await sendToNzbget(book, rel('/ok')), '42');
  const { params } = calls.find((c) => c.body.method === 'append').body;
  assert.equal(params[0], 'Andy Weir - Project Hail Mary.nzb');
  assert.equal(Buffer.from(params[1], 'base64').toString('utf8'), NZB);
  assert.equal(params[2], 'books');
});

test('SABnzbd gets the NZB uploaded with addfile, name and category as before', async () => {
  calls.length = 0;
  assert.equal(await sendToSab(book, rel('/ok')), 'SABnzbd_nzo_1');
  const c = calls.find((x) => x.client === 'sab');
  assert.equal(c.mode, 'addfile');
  assert.equal(c.method, 'POST');
  assert.equal(c.file.name, 'Andy Weir - Project Hail Mary.nzb');
  assert.equal(c.file.text, NZB);
  assert.equal(c.nzbname, 'Andy Weir - Project Hail Mary');
  assert.equal(c.cat, 'spokarr');
});

test('redirects are followed and a gzipped NZB is unpacked', async () => {
  assert.equal((await fetchNzb(rel('/redirect'))).toString('utf8'), NZB);
  assert.equal((await fetchNzb(rel('/gz'))).toString('utf8'), NZB);
});

test('an error page instead of an NZB fails with the indexer and the reason, and nothing is sent', async () => {
  calls.length = 0;
  const cases = [['/limit', /Request limit reached/], ['/html', /Just a moment/], ['/gone', /HTTP 404/], ['/unreachable', /not reachable/]];
  for (const [p, why] of cases) {
    await assert.rejects(sendToNzbget(book, rel(p)), (e) => {
      assert.equal(e.code, 'nzb_fetch_failed');
      assert.equal(e.params.indexer, 'NZBgeek (Prowlarr)');
      assert.match(e.params.error, why);
      assert.match(e.message, /^NZB from NZBgeek \(Prowlarr\): /);
      return true;
    }, p);
    await assert.rejects(sendToSab(book, rel(p)), { code: 'nzb_fetch_failed' }, p);
  }
  assert.deepEqual(calls, [], 'no download client was called');
});
