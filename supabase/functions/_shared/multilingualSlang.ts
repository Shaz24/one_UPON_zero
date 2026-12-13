// Multilingual sensitive words, profanity, slurs, & slang detection across global languages
// Combines normalized script/leetspeak matching + OpenAI gpt-4o-mini semantic screening
// across all human languages, dialects, and romanized transliterations.

export interface SlangCheckResult {
  outcome: 'approved' | 'quarantined' | 'rejected';
  category: string;
  reason: string;
  provider: string;
}

function normalizeForSlangCheck(raw: string): { normalized: string; collapsed: string } {
  const nfkc = raw.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g, '');
  // Collapse intra-word separators like f*u*c*k or c.h.u.t.i.y.a and decode common leetspeak
  const collapsed = nfkc
    .replace(/(?<=\w)[*_.~`|\\/-]+(?=\w)/g, '')
    .replace(/[@4]/g, 'a')
    .replace(/[0]/g, 'o')
    .replace(/[1!]/g, 'i')
    .replace(/[3]/g, 'e')
    .replace(/[$5]/g, 's')
    .replace(/[7]/g, 't')
    .toLowerCase();
  return { normalized: nfkc.toLowerCase(), collapsed };
}

// Severe hate slurs, explicit sexual abuse/solicitation, and extreme profanity across global scripts & romanizations
const SEVERE_MULTILINGUAL_PATTERNS: RegExp[] = [
  // English severe slurs & explicit sexual abuse
  /\b(nigg(?:er|a|as)|fagg?(?:ot|ots)|kike|chink|spic|wetback|paki|tranny|retard(?:ed)?|cunt|whore|slut|cocksucker|motherfucker|rapist|blowjob|handjob|gangbang|cumshot|deepthroat|dildo|hentai|nsfw|boobs|titties|pussy|dickpic|nudes)\b/i,
  // Hindi / Urdu / Hinglish (Romanized + Devanagari)
  /\b(madarchod|behenchod|bhenchod|bhosdike|bhosdiwale|chutiya|chutiye|chut|lund|lauda|lavda|gaand|gandu|randi|harami|haramzada|kamina|kamine|mc|bc|bkl|mkc|teri\s*maa\s*ki|behen\s*ke\s*lode|chinal|kutta\s*kamina)\b/i,
  /(मादरचोद|बहनचोद|भोसड़ी|चूतिया|गांडू|रंडी|हरामी|लौड़ा|चूत)/u,
  // Odia / Bengali / Assamese (Romanized + Unicode)
  /\b(maghia|banda|ghia|baal|bokachoda|khankir\s*chele|choda|gudmarani|haramjada|sala\s*khanki|chudir\s*bhai)\b/i,
  /(ମାଘିଆ|ବାଣ୍ଡ|ଚୋଦ|ବୋକାଚୋଦା|খানকির|চোদা|গুদমারানি|হারামজাদা)/u,
  // Tamil / Telugu / Malayalam / Kannada / Punjabi (Romanized + Indic)
  /\b(thevidiya|punda|poolu|ootha|lanjakodaka|lanja|modda|pooka|myru|kunna|poorimone|sulle|shata|penchod|kanjar|gashti|chutad)\b/i,
  /(தேவிடியா|புண்டை|லஞ்ச|మొడ్డ|பூல்|മൈര്|പൂറി|ಸೂಳೆ|ਪੈਣਚੋਦ|ਕੰਜਰ)/u,
  // Spanish / Portuguese
  /\b(puta|puto|pinche\s*puta|cabron|maricon|marica|pendejo|joder|verga|cojones|chingar|culero|zorra|caralho|porra|foda-se|fdp|arrombado|piranha|buceta|viado)\b/i,
  // French / German / Italian / Dutch / Polish
  /\b(putain|salope|connard|encule|fils\s*de\s*pute|fdp|nique\s*ta\s*mere|bordel|hurensohn|fotze|schlampe|wichser|arschloch|schwuchtel|vaffanculo|puttana|stronzo|coglione|kanker|klootzak|hoer|kurwa|pierdol|chuj|skurwysyn)\b/i,
  // Arabic / Turkish (Romanized + Arabic script)
  /\b(sharmouta|kos\s*omak|ibn\s*el\s*kalb|kuss|kahba|zobi|orospu|orospu\s*cocugu|siktir|amcik|pic|sikim|yarrak|gavat)\b/i,
  /(شرموطة|كس\s*امك|ابن\s*الكلب|قحبة|منيوك|عاهرة|زب)/u,
  // Russian / Ukrainian (Cyrillic + Transliterated)
  /\b(blyat|blyad|suka|nahui|pizda|ebat|yebat|pidor|pidoras|mudak|huilo|khuy)\b/i,
  /(блядь|блять|сука|нахуй|пизда|ебать|пидор|пидорас|хуй|мудак)/iu,
  // Indonesian / Malay / Tagalog
  /\b(anjing|bangsat|kontol|memek|ngentot|pepek|bajingan|perek|jembut|pukimak|cipap|putangina|gago|ulol|tarantado|kantot)\b/i,
  // Japanese / Korean / Chinese (Native scripts + Romaji/Hangul/Pinyin)
  /\b(kuso|yariman|chinko|manko|oppai|hentai|shibal|ssibal|gaesaekki|byeongsin|jiral|caonima|shabi|niubi|jb|nmsl)\b/i,
  /(くそ|ちんこ|まんこ|やりまん|変態|シバル|씨발|개새끼|병신|지랄|操你妈|傻逼|鸡巴|肉棒|色情)/u,
];

// Borderline profanity / sensitive slang -> quarantine for moderator review instead of outright hard reject
const BORDERLINE_SENSITIVE_PATTERNS: RegExp[] = [
  /\b(fuck(?:ing|er|ed)?|shit(?:ty)?|bitch(?:es)?|asshole|bastard|dickhead|dumbass|bullshit|crap|wtf|stfu|suck\s*my|dick|cock|boob|tits|porn|erotic|sexy|kinky|fetish)\b/i,
  /\b(saala|saali|chutiyaap|bakchod|bakchodi|tharki|kameena|ullu\s*ka\s*pattha|abe\s*chup|mierda|carajo|merde|scheisse|cazzo)\b/i,
];

export function scanGlobalSlangDictionary(text: string): SlangCheckResult | null {
  if (!text.trim()) return null;
  const { normalized, collapsed } = normalizeForSlangCheck(text);

  for (const rx of SEVERE_MULTILINGUAL_PATTERNS) {
    if (rx.test(normalized) || rx.test(collapsed)) {
      return {
        outcome: 'rejected',
        category: 'multilingual_severe_slang_or_slur',
        reason:
          'Your message contains severe profanity, hate slurs, or explicit sexual slang that violates community safety rules.',
        provider: 'global-slang-shield',
      };
    }
  }

  for (const rx of BORDERLINE_SENSITIVE_PATTERNS) {
    if (rx.test(normalized) || rx.test(collapsed)) {
      return {
        outcome: 'quarantined',
        category: 'multilingual_sensitive_slang',
        reason:
          'Your post includes sensitive words or slang and has been held privately for moderator safety review.',
        provider: 'global-slang-shield',
      };
    }
  }

  return null;
}

export async function runMultilingualSemanticSafetyCheck(
  text: string,
  apiKey: string
): Promise<SlangCheckResult | null> {
  const trimmed = text.trim();
  if (!trimmed || !apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0,
        max_tokens: 130,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are a multilingual Trust & Safety classifier for oneUPONzero, an educational/curiosity community. Inspect user text in ANY language, script, dialect, transliteration (e.g. Hinglish, Arabizi, Pinyin, Romaji), or coded/leetspeak slang. Classify into JSON {"status":"approved"|"quarantined"|"rejected","category":string,"reason":string}. Rules: (1) "rejected" for sexually explicit content, pornography/adult solicitation, CSAE, hate slurs, severe sexual/regional slurs, or direct violent threats in any language. (2) "quarantined" for borderline profanity, vulgar slang, insults, or ambiguous sensitive words needing human context. (3) "approved" for clean, scientific, medical, historical, literary, philosophical, or respectful ordinary discussion.',
          },
          {
            role: 'user',
            content: trimmed.slice(0, 3500),
          },
        ],
      }),
    });
    clearTimeout(timer);

    if (!res.ok) return null;
    const data = await res.json();
    const rawContent = data?.choices?.[0]?.message?.content;
    if (!rawContent) return null;

    const parsed = JSON.parse(rawContent) as {
      status?: string;
      category?: string;
      reason?: string;
    };

    if (parsed.status === 'rejected' || parsed.status === 'quarantined') {
      return {
        outcome: parsed.status,
        category: String(parsed.category || 'multilingual_semantic_flag'),
        reason:
          String(parsed.reason || '').trim() ||
          (parsed.status === 'rejected'
            ? 'Content blocked due to sensitive language, slurs, or explicit slang.'
            : 'Content held privately for moderator review.'),
        provider: 'openai/gpt-4o-mini-multilingual',
      };
    }

    return {
      outcome: 'approved',
      category: 'clean',
      reason: 'Passed multilingual safety verification.',
      provider: 'openai/gpt-4o-mini-multilingual',
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}
