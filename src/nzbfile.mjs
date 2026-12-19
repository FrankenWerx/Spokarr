// The NZB of a usenet release, fetched by Spokarr and handed to SABnzbd or NZBGet as file content.
// Passing the link instead left the fetching to the download client, and a client that cannot reach the
// indexer (NZBGet or SABnzbd behind a VPN container, Prowlarr on the LAN) hung on it until it gave up,
// while the request said "downloading". Spokarr found the release, so it can reach the link (as Radarr does).
import { gunzipSync } from 'node:zlib';
import { UserError } from './util.mjs';

const MAX_BYTES = 50 * 1024 * 1024;

function failed(rel, error) {
  const indexer = rel.indexer || 'indexer';
  const e = new UserError('nzb_fetch_failed', { indexer, error }, 502);
  // readable in the request's "Download failed: …" line and the log, which show the message
  e.message = `NZB from ${indexer}: ${error}`;
  return e;
}

/** What an indexer sent instead of an NZB: its error text, the page title, or the start of the body */
function reason(text) {
  const nz = text.match(/<error[^>]*description="([^"]+)"/i);
  if (nz) return nz[1];
  try {
    const j = JSON.parse(text);
    const m = j?.error?.message || j?.error || j?.message;
    if (typeof m === 'string' && m) return m;
  } catch { /* not JSON */ }
  const title = text.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (title && title[1].trim()) return title[1].replace(/\s+/g, ' ').trim().slice(0, 160);
  const plain = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return plain ? plain.slice(0, 160) : 'empty answer';
}

/** Downloads the release's NZB and checks it is one. Returns the file's bytes. */
export async function fetchNzb(rel) {
  if (!rel?.link || !/^https?:/i.test(rel.link)) throw failed(rel, 'no download link');
  let r;
  try {
    r = await fetch(rel.link, { redirect: 'follow', signal: AbortSignal.timeout(60000) });
  } catch (e) {
    throw failed(rel, e?.name === 'TimeoutError' ? 'no answer within 60 s' : `not reachable (${e?.cause?.code || e?.message || e})`);
  }
  if (!r.ok) {
    const text = await r.text().catch(() => '');
    throw failed(rel, `HTTP ${r.status}${text.trim() ? ` – ${reason(text)}` : ''}`);
  }
  let buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > MAX_BYTES) throw failed(rel, 'the file is too large for an NZB');
  // some indexers send the NZB gzipped as a file (.nzb.gz), not as Content-Encoding fetch undoes itself
  if (buf[0] === 0x1f && buf[1] === 0x8b) {
    try { buf = gunzipSync(buf, { maxOutputLength: MAX_BYTES }); } catch { throw failed(rel, 'a broken gzip file'); }
  }
  const text = buf.toString('utf8');
  // an API limit, a wrong key or a removed release comes back as an error page with HTTP 200
  if (!/<nzb[\s>]/i.test(text)) throw failed(rel, `not an NZB – ${reason(text)}`);
  return buf;
}
