// Research tools that run on this server: Wikipedia search and reading a web page.
import { lookup } from 'node:dns/promises';
import net from 'node:net';
import { ToolError } from './noteDocument.js';

const USER_AGENT = 'SmartNotes/1.0 (student notes app; https://github.com/jashan37/SmartNotes)';
const TIMEOUT_MS = 10_000;
const MAX_PAGE_BYTES = 2_000_000;
const MAX_PAGE_TEXT = 15_000; // characters of page text handed to the AI
const MAX_REDIRECTS = 3;

// ---------- Safety: never let the AI make the server fetch private addresses ----------
// Without this check, "read http://localhost:27017" or a cloud metadata address would let
// anyone who can type a prompt probe our own network (server-side request forgery).
const privateRanges = new net.BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4],
]) {
  privateRanges.addSubnet(address, prefix, 'ipv4');
}
for (const [address, prefix] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) {
  privateRanges.addSubnet(address, prefix, 'ipv6');
}

function isPrivateAddress(address) {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i); // IPv4 written as IPv6
  if (mapped) return privateRanges.check(mapped[1], 'ipv4');
  return privateRanges.check(address, net.isIPv6(address) ? 'ipv6' : 'ipv4');
}

async function assertPublicUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new ToolError('That is not a valid URL.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new ToolError('Only http and https pages can be read.');
  if (url.username || url.password) throw new ToolError('URLs with a username or password are not allowed.');

  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new ToolError(`Could not find the website ${url.hostname}.`);
  if (addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new ToolError('That address points to a private network and cannot be read.');
  }
  return url;
}

// ---------- HTML to readable text ----------
const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…' };

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function htmlToText(html) {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style|noscript|svg|nav|footer|header|form|aside|template)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article|\/blockquote)\b[^>]*>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '\n- ')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n\s*\n\s*/g, '\n\n')
    .trim();
}

// Prefer the page's main content over menus and sidebars.
function mainContent(html) {
  for (const tag of ['main', 'article', 'body']) {
    const match = html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*)</${tag}>`, 'i'));
    if (match) return match[1];
  }
  return html;
}

async function readLimited(response) {
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_PAGE_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

const withTimeout = (signal) => AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);

// ---------- Tools ----------

// Searches Wikipedia. Returns [{ title, url, snippet }].
export async function searchWikipedia(query, signal) {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query',
    list: 'search',
    srsearch: query,
    srlimit: '6',
    srprop: 'snippet',
    format: 'json',
    utf8: '1',
  }).toString();

  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: withTimeout(signal) });
  if (!response.ok) throw new ToolError(`Wikipedia search failed (HTTP ${response.status}).`);
  const data = await response.json();

  return (data.query?.search ?? []).map((result) => ({
    title: result.title,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(result.title.replace(/ /g, '_'))}`,
    snippet: htmlToText(result.snippet ?? ''),
  }));
}

// Fetches a public URL, following redirects by hand so every hop is checked against private addresses.
async function fetchPublic(rawUrl, signal, accept) {
  let url = await assertPublicUrl(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetch(url, {
      redirect: 'manual',
      headers: { 'User-Agent': USER_AGENT, Accept: accept },
      signal: withTimeout(signal),
    });

    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      url = await assertPublicUrl(new URL(location, url).href);
      continue;
    }
    if (!response.ok) throw new ToolError(`The address returned HTTP ${response.status}.`);
    return { response, url };
  }
  throw new ToolError('The address redirected too many times.');
}

// Downloads a public file (used for images). Resolves with { buffer, url }.
export async function fetchPublicFile(rawUrl, signal) {
  const { response, url } = await fetchPublic(rawUrl, signal, 'image/*,*/*;q=0.5');
  return { buffer: await readLimited(response), url: url.href };
}

// Downloads a public web page and returns { url, title, text }.
export async function readWebpage(rawUrl, signal) {
  const { response, url } = await fetchPublic(rawUrl, signal, 'text/html,text/plain;q=0.9,*/*;q=0.5');

  const type = response.headers.get('content-type') ?? '';
  if (!/text\/|json|xml/.test(type)) throw new ToolError(`Can't read this kind of file (${type || 'unknown type'}).`);

  const body = (await readLimited(response)).toString('utf8');
  const isHtml = /html|xml/.test(type);
  const title = isHtml ? decodeEntities(body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').trim() : '';
  const text = (isHtml ? htmlToText(mainContent(body)) : body.trim()).slice(0, MAX_PAGE_TEXT);

  return { url: url.href, title: title || url.hostname, text };
}
