// Client-side defense-in-depth adult-link detector & safe link renderer filter.
// Authoritative enforcement happens server-side in Edge Functions + PostgreSQL triggers.

const BLOCKED_ADULT_DOMAINS: ReadonlySet<string> = new Set([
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
  'brazzers.com', 'bangbros.com', 'realitykings.com', 'naughtyamerica.com',
  'mofos.com', 'blacked.com', 'tushy.com', 'vixen.com', 'deeper.com',
  'wicked.com', 'evilangel.com', 'kink.com', 'digitalplayground.com',
  'twistys.com', 'babes.com', 'teamskeet.com', 'joymii.com', 'metart.com',
  'onlyfans.com', 'fansly.com', 'fancentro.com', 'loyalfans.com',
  'justfor.fans', 'manyvids.com', 'clips4sale.com', 'iwantclips.com',
  'avn.com', 'modelhub.com', 'patreonxxx.com',
  'chaturbate.com', 'stripchat.com', 'camsoda.com', 'cam4.com',
  'myfreecams.com', 'bongacams.com', 'livejasmin.com', 'flirt4free.com',
  'imlive.com', 'jerkmate.com', 'streamate.com', 'camwhores.tv',
  'camwhoresbay.com', 'recurbate.com', 'cameraboys.com',
  'nhentai.net', 'nhentai.to', 'hanime.tv', 'hentaihaven.xxx',
  'hentaihaven.org', 'hentaigasm.com', 'hentai2read.com', 'tsumino.com',
  'hitomi.la', 'e-hentai.org', 'exhentai.org', 'fakku.net',
  'rule34.xxx', 'rule34.paheal.net', 'e621.net', 'gelbooru.com',
  'danbooru.donmai.us', 'literotica.com', 'asstr.org', 'luscious.net',
  'sankakucomplex.com', 'adultfriendfinder.com', 'fetlife.com', 'ashleymadison.com',
  'skipthegames.com', 'tryst.link', 'slixa.com', 'eros.com',
  'leolist.cc', 'megapersonals.eu', 'listcrawler.eu',
  'imagefap.com', 'imgsrc.ru', 'redgifs.com',
]);

const BLOCKED_ADULT_TLDS: ReadonlySet<string> = new Set([
  'xxx', 'porn', 'adult', 'sex', 'sexy', 'webcam',
]);

const EXPLICIT_URL_TOKEN_RX =
  /(?:pornhub|xvideos|xnxx|xhamster|redtube|youporn|chaturbate|stripchat|bongacams|livejasmin|onlyfans|fansly|hentai|rule34|nhentai|redgifs|spankbang|brazzers|bangbros|nsfw|camgirl|escort)/i;

function normalizeTextForLinks(raw: string): string {
  return raw
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s*(\[\.\]|\(dot\)|\{dot\}|\[dot\])\s*/gi, '.')
    .replace(/hxxps?:\/\//gi, (m) => m.toLowerCase().replace('hxxp', 'http'));
}

export function isBlockedAdultUrl(candidate: string): boolean {
  const normalized = normalizeTextForLinks(candidate);
  const withScheme = /^https?:\/\//i.test(normalized) ? normalized : `https://${normalized}`;
  try {
    const parsed = new URL(withScheme);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const parts = host.split('.');
    const tld = parts[parts.length - 1] ?? '';
    if (BLOCKED_ADULT_TLDS.has(tld)) return true;

    for (const domain of BLOCKED_ADULT_DOMAINS) {
      if (host === domain || host.endsWith(`.${domain}`)) return true;
    }

    const fullPath = `${host}${parsed.pathname}${parsed.search}`;
    if (EXPLICIT_URL_TOKEN_RX.test(fullPath)) return true;
  } catch {
    // Fallback token check if malformed URL
    if (EXPLICIT_URL_TOKEN_RX.test(normalized)) return true;
  }
  return false;
}

export function detectAdultLinkInText(text: string): { blocked: boolean; reason: string } {
  if (!text) return { blocked: false, reason: '' };
  const normalized = normalizeTextForLinks(text);
  const rx =
    /(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+|\b(?:[a-z0-9-]+\.)+[a-z]{2,24}(?:\/[^\s<>"{}|\\^`[\]]*)?/gi;

  for (const m of normalized.matchAll(rx)) {
    const idx = m.index ?? 0;
    if (idx > 0 && normalized[idx - 1] === '@') continue;
    const candidate = m[0].replace(/[.,!?;:'")\]}]+$/, '');
    if (candidate && isBlockedAdultUrl(candidate)) {
      return {
        blocked: true,
        reason: 'Links to explicit adult or NSFW websites are not permitted on oneUPONzero.',
      };
    }
  }

  return { blocked: false, reason: '' };
}
