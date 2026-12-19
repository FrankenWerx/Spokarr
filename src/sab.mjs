// SABnzbd download client (usenet)
import { fetchNzb } from './nzbfile.mjs';
import { state } from './store.mjs';
import { cleanTitle, safeName, trimUrl, UserError } from './util.mjs';

export const sabEnabled = (conf = state.settings.sab) => conf.enabled !== false && !!(conf.url && conf.apiKey);

/** A call to SABnzbd's API; `body` (FormData) makes it a POST, as an uploaded NZB needs */
export async function sab(params, conf = state.settings.sab, body = null) {
  if (!conf.url || !conf.apiKey) throw new UserError('sab_not_configured');
  // relative 'api' keeps a URL base such as http://host/sabnzbd
  const u = new URL('api', trimUrl(conf.url) + '/');
  for (const [k, v] of Object.entries({ ...params, apikey: conf.apiKey, output: 'json' })) u.searchParams.set(k, v);
  let r;
  try { r = await fetch(u, body ? { method: 'POST', body, signal: AbortSignal.timeout(30000) } : { signal: AbortSignal.timeout(15000) }); } catch { throw new UserError('sab_unreachable', { url: conf.url }); }
  // SABnzbd 4.x refuses a wrong key and a failed hostname check with HTTP 403 and plain text, not JSON:
  // both were reported as "not reachable", which sent people to check the network (#255)
  if (r.status === 401 || r.status === 403) {
    const text = (await r.text().catch(() => '')).trim().slice(0, 200);
    if (/api key/i.test(text)) throw new UserError('sab_bad_key');
    throw new UserError('sab_denied', { error: text || `HTTP ${r.status}` });
  }
  if (!r.ok) throw new UserError('sab_unreachable', { url: conf.url });
  const d = await r.json().catch(() => { throw new UserError('sab_unreachable', { url: conf.url }); });
  if (d.status === false && /api key/i.test(d.error || '')) throw new UserError('sab_bad_key');
  return d;
}

/** Connection test: version and whether the configured category exists. */
export async function testSab(conf) {
  const v = await sab({ mode: 'version' }, conf);
  const cats = await sab({ mode: 'get_cats' }, conf);
  return { version: v.version, categories: cats.categories || [], categoryExists: (cats.categories || []).includes(conf.category) };
}

export async function sendToSab(book, rel) {
  const conf = state.settings.sab;
  const name = safeName(`${book.authors[0] || 'Unknown'} - ${cleanTitle(book.title)}`);
  let d;
  if (conf.nzbSend === 'file') {
    // "send the NZB file": Spokarr fetches it and uploads it, for a SABnzbd that cannot reach the indexer
    // itself (behind a VPN container, see nzbfile.mjs)
    const form = new FormData();
    form.append('name', new Blob([await fetchNzb(rel)], { type: 'application/x-nzb' }), `${name}.nzb`);
    d = await sab({ mode: 'addfile', cat: conf.category, nzbname: name }, undefined, form);
  } else {
    d = await sab({ mode: 'addurl', name: rel.link, cat: conf.category, nzbname: name });
  }
  if (!d.status || !d.nzo_ids?.length) throw new UserError('sab_rejected');
  return d.nzo_ids[0];
}

/** State of one job: downloading (with progress), done (with path), failed, or missing. */

// SABnzbd writes the "ENCRYPTED" label in its own interface language (T("ENCRYPTED") in
// sabnzbd/nzb/object.py); the queue has no other sign of it. Every translation SABnzbd 5.1.3 ships (#251)
const ENCRYPTED = new Set(['ENCRYPTED', 'ŠIFROVANÉ', 'KRYPTEREDE', 'VERSCHLÜSSELT', 'ENCRIPTADO', 'SALATTU', 'CRYPTÉ', 'מוצפן',
  'CRITTOGRAFATO', 'KRYPTERT', 'VERSLEUTELD', 'ZASZYFROWANY', 'CRIPTOGRAFADO', 'ENCRIPTAT', 'ЗАШИФРОВАН', 'ШИФРИРАНО',
  'KRYPTERAT', 'ŞİFRELENMİŞ', '*加密*']);

export async function sabStatus(nzo) {
  // Only this job: a page of the queue ("limit: 200") missed jobs queued behind 200 others, which then
  // counted as missing and failed while SABnzbd kept downloading them (#41). A version that ignores
  // nzo_ids answers with the whole queue (no limit), and the job is still found by its id.
  const q = await sab({ mode: 'queue', nzo_ids: nzo });
  const s = (q.queue?.slots || []).find((x) => x.nzo_id === nzo);
  if (s) {
    // SABnzbd pauses a job with a password-protected RAR (pause_on_pwrar, on by default) – a release that
    // will never unpack, not a pause someone chose: it stayed "Paused" for good, without a stall alert (#251)
    if ((s.labels || []).some((l) => ENCRYPTED.has(String(l)))) return { state: 'failed', message: 'encrypted RAR (paused by SABnzbd)' };
    // the whole queue paused: the jobs stay "Queued" with "0:00:00" left, only the queue says paused (#253)
    const paused = s.status === 'Paused' || q.queue?.paused === true;
    return { state: 'downloading', progress: Number(s.percentage) || 0, eta: paused ? '' : s.timeleft || '', paused, queued: s.status === 'Queued' };
  }
  const h = await sab({ mode: 'history', nzo_ids: nzo });
  let slot = h.history?.slots?.[0];
  // "Archive all completed jobs" (SABnzbd 4.2+): a finished job is only listed with archive=1, and the
  // download counted as missing and failed while the book sat in the complete folder (#252)
  if (!slot) slot = (await sab({ mode: 'history', nzo_ids: nzo, archive: 1 })).history?.slots?.[0];
  if (!slot) return { state: 'missing' };
  if (slot.status === 'Completed') return { state: 'done', path: slot.storage };
  if (slot.status === 'Failed') return { state: 'failed', message: slot.fail_message || '' };
  return { state: 'downloading', progress: 100, eta: '', message: slot.status };
}

/** Removes a job from the queue (or history) including its files – used when retrying a stalled download. */
export async function sabRemove(nzo) {
  await sab({ mode: 'queue', name: 'delete', value: nzo, del_files: 1 }).catch(() => {});
  await sab({ mode: 'history', name: 'delete', value: nzo, del_files: 1 }).catch(() => {});
}
