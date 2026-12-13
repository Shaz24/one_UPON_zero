// Shared adult/NSFW domain, TLD, and live URL metadata safety inspection for Edge Functions.

export const ADULT_DOMAINS: ReadonlySet<string> = new Set([
  // Major adult video & tube platforms
  'pornhub.com', 'pornhubpremium.com', 'pornhub.org',
  'xvideos.com', 'xvideos2.com', 'xvideos.es',
  'xnxx.com', 'xnxx.tv', 'xnxx2.com',
  'xhamster.com', 'xhamster2.com', 'xhamster.desi', 'xhamsterlive.com',
  'redtube.com', 'youporn.com', 'tube8.com', 'xtube.com',
  'spankbang.com', 'eporner.com', 'hqporner.com', 'beeg.com',
  'motherless.com', 'heavy-r.com', 'efukt.com', 'daftsex.com',
  'txxx.com', 'hclips.com', 'upornia.com', 'hotmovs.com', 'vporn.com',
  'drtuber.com', 'keezmovies.com', 'extremetube.com', 'porn.com',
  'pornone.com', 'porntrex.com', 'youjizz.com', 'jizzbunker.com',
  'sunporno.com', 'nuvid.com', 'slutload.com', 'thumbzilla.com',
  'fapello.com', 'erome.com', 'bunkr.si', 'bunkr.sk', 'bunkr.is',
  'coomer.su', 'coomer.party', 'kemono.su', 'kemono.party',
  'simpcity.su', 'thothub.to', 'thothub.ch', 'leakedmodels.com',
  // Studios & paywall adult creator sites
  'brazzers.com', 'bangbros.com', 'realitykings.com', 'naughtyamerica.com',
  'mofos.com', 'blacked.com', 'tushy.com', 'vixen.com', 'deeper.com',
  'wicked.com', 'evilangel.com', 'kink.com', 'digitalplayground.com',
  'twistys.com', 'babes.com', 'teamskeet.com', 'joymii.com', 'metart.com',
  'onlyfans.com', 'fansly.com', 'fancentro.com', 'loyalfans.com',
  'justfor.fans', 'manyvids.com', 'clips4sale.com', 'iwantclips.com',
  'avn.com', 'modelhub.com', 'patreonxxx.com',
  // Live adult cam sites
  'chaturbate.com', 'stripchat.com', 'camsoda.com', 'cam4.com',
  'myfreecams.com', 'bongacams.com', 'livejasmin.com', 'flirt4free.com',
  'imlive.com', 'jerkmate.com', 'streamate.com', 'camwhores.tv',
  'camwhoresbay.com', 'recurbate.com', 'cameraboys.com',
  // Hentai / explicit anime / NSFW art & forums
  'nhentai.net', 'nhentai.to', 'hanime.tv', 'hentaihaven.xxx',
  'hentaihaven.org', 'hentaigasm.com', 'hentai2read.com', 'tsumino.com',
  'hitomi.la', 'e-hentai.org', 'exhentai.org', 'fakku.net',
  'rule34.xxx', 'rule34.paheal.net', 'e621.net', 'gelbooru.com',
  'danbooru.donmai.us', 'literotica.com', 'asstr.org', 'luscious.net',
  'gelbooru.org', 'sankakucomplex.com',
  // Adult dating / escort / hookup directories
  'adultfriendfinder.com', 'fetlife.com', 'ashleymadison.com',
  'skipthegames.com', 'tryst.link', 'slixa.com', 'eros.com',
  'leolist.cc', 'megapersonals.eu', 'listcrawler.eu',
  'imagefap.com', 'imgsrc.ru', 'redgifs.com',
]);

export const ADULT_TLDS: ReadonlySet<string> = new Set([
  'xxx', 'porn', 'adult', 'sex', 'sexy', 'webcam',
]);

export const URL_SHORTENER_DOMAINS: ReadonlySet<string> = new Set([
  'bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd',
  'cutt.ly', 'rb.gy', 'rebrand.ly', 'shorturl.at', 'tiny.cc',
  'buff.ly', 'bl.ink', 's.id', 'clck.ru', 'v.gd',
]);

const EXPLICIT_URL_TOKEN_RX =
  /(?:pornhub|xvideos|xnxx|xhamster|redtube|youporn|chaturbate|stripchat|bongacams|livejasmin|onlyfans|fansly|hentai|rule34|nhentai|redgifs|spankbang|brazzers|bangbros|nsfw|camgirl|escort|milf|blowjob|handjob|gangbang|creampie|deepthroat)/i;

const RTA_META_RX = /RTA-5042-1996-1400-1577-RTA|<meta[^>]+name=["']rating["'][^>]+content=["'](?:adult|mature|restricted|18\+|nsfw)["']/i;

export function deobfuscateLinkText(text: string): string {
  return text
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s*(\[\.\]|\(dot\)|\{dot\}|\[dot\])\s*/gi, '.')
    .replace(/hxxps?:\/\//gi, (m) => m.toLowerCase().replace('hxxp', 'http'));
}

export function extractUrlCandidates(rawText: string): Array<{ raw: string; href: string; host: string; path: string }> {
  const normalized = deobfuscateLinkText(rawText);
  const rx =
    /(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+|\b(?:[a-z0-9-]+\.)+[a-z]{2,24}(?:\/[^\s<>"{}|\\^`[\]]*)?/gi;

  const results: Array<{ raw: string; href: string; host: string; path: string }> = [];
  const seen = new Set<string>();

  for (const m of normalized.matchAll(rx)) {
    const idx = m.index ?? 0;
    // Skip email addresses like name@gmail.com
    if (idx > 0 && normalized[idx - 1] === '@') continue;
    const candidate = m[0].replace(/[.,!?;:'")\]}]+$/, '');
    if (!candidate) continue;

    const withScheme = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
    try {
      const u = new URL(withScheme);
      const host = u.hostname.toLowerCase().replace(/^www\./, '');
      if (!host || !host.includes('.')) continue;
      if (seen.has(u.href)) continue;
      seen.add(u.href);
      results.push({ raw: candidate, href: u.href, host, path: `${u.pathname}${u.search}`.toLowerCase() });
    } catch {
      // Ignore malformed non-URLs like version numbers 1.2.3
    }
  }
  return results;
}

export function matchesAdultHostOrPath(host: string, path: string): { matched: boolean; reason: string; category: string } {
  const cleanHost = host.toLowerCase().replace(/^www\./, '');
  const parts = cleanHost.split('.');
  const tld = parts[parts.length - 1] ?? '';

  if (ADULT_TLDS.has(tld)) {
    return {
      matched: true,
      category: 'adult_tld',
      reason: `Links to adult-designated domains (.${tld}) are not permitted on oneUPONzero.`,
    };
  }

  for (const domain of ADULT_DOMAINS) {
    if (cleanHost === domain || cleanHost.endsWith(`.${domain}`)) {
      return {
        matched: true,
        category: 'adult_domain',
        reason: 'Links to explicit adult or sexually explicit websites are not permitted on oneUPONzero.',
      };
    }
  }

  if (EXPLICIT_URL_TOKEN_RX.test(cleanHost) || EXPLICIT_URL_TOKEN_RX.test(path)) {
    return {
      matched: true,
      category: 'explicit_url',
      reason: 'This link appears to point to explicit adult or NSFW content, which is not permitted.',
    };
  }

  return { matched: false, category: '', reason: '' };
}

function isPrivateOrUnsafeHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.startsWith('[::')
  ) {
    return true;
  }
  // Reject raw IPv4 private/link-local ranges
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (
      a === 10 ||
      a === 127 ||
      a === 0 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    ) {
      return true;
    }
  }
  return false;
}

export async function inspectLinkDestination(href: string): Promise<{
  outcome: 'clean' | 'rejected' | 'quarantined';
  reason: string;
  category: string;
  extractedMetadataText: string;
}> {
  let parsed: URL;
  try {
    parsed = new URL(href);
  } catch {
    return { outcome: 'clean', reason: '', category: '', extractedMetadataText: '' };
  }

  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || isPrivateOrUnsafeHost(parsed.hostname)) {
    return { outcome: 'clean', reason: '', category: '', extractedMetadataText: '' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const isShortener = Array.from(URL_SHORTENER_DOMAINS).some((d) => host === d || host.endsWith(`.${d}`));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3200);

  try {
    const res = await fetch(parsed.href, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'oneUPONzeroSafetyBot/1.0 (+https://oneuponzero.com)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
      },
    });
    clearTimeout(timer);

    // Check final destination URL after redirects
    if (res.url) {
      const finalUrl = new URL(res.url);
      const destCheck = matchesAdultHostOrPath(finalUrl.hostname, `${finalUrl.pathname}${finalUrl.search}`);
      if (destCheck.matched) {
        return {
          outcome: 'rejected',
          reason: 'This shortened or redirected link leads to an explicit adult website, which is not permitted.',
          category: destCheck.category,
          extractedMetadataText: '',
        };
      }
    }

    const contentType = res.headers.get('content-type') ?? '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
      return { outcome: 'clean', reason: '', category: '', extractedMetadataText: '' };
    }

    // Read up to ~24 KB for title/meta rating inspection
    const reader = res.body?.getReader();
    let htmlSnippet = '';
    if (reader) {
      const decoder = new TextDecoder();
      while (htmlSnippet.length < 24576) {
        const { done, value } = await reader.read();
        if (done) break;
        htmlSnippet += decoder.decode(value, { stream: true });
      }
      try {
        await reader.cancel();
      } catch {
        // Ignore cancel errors
      }
    }

    if (RTA_META_RX.test(htmlSnippet)) {
      return {
        outcome: 'rejected',
        reason: 'The linked website is labeled as Restricted to Adults (RTA / 18+), which is not permitted on oneUPONzero.',
        category: 'rta_adult_site',
        extractedMetadataText: '',
      };
    }

    const titleMatch = htmlSnippet.match(/<title[^>]*>([\s\S]{1,300}?)<\/title>/i);
    const descMatch = htmlSnippet.match(
      /<meta[^>]+(?:name=["']description["']|property=["']og:description["'])[^>]+content=["']([^"']{1,400})["']/i
    );
    const ogTitleMatch = htmlSnippet.match(
      /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']{1,300})["']/i
    );

    const metaSummary = [titleMatch?.[1], ogTitleMatch?.[1], descMatch?.[1]]
      .filter(Boolean)
      .map((s) => String(s).replace(/\s+/g, ' ').trim())
      .join(' — ');

    return {
      outcome: 'clean',
      reason: '',
      category: '',
      extractedMetadataText: metaSummary,
    };
  } catch {
    clearTimeout(timer);
    if (isShortener) {
      return {
        outcome: 'quarantined',
        reason: 'This shortened link could not be automatically verified and is held for moderator review.',
        category: 'unverified_shortlink',
        extractedMetadataText: '',
      };
    }
    // Non-shortened unknown domain unreachable within 3.2s -> let text moderation proceed cleanly unless flagged elsewhere
    return { outcome: 'clean', reason: '', category: '', extractedMetadataText: '' };
  }
}
