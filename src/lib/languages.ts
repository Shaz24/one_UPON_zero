export const GLOBAL_LANGUAGES: string[] = [
  'English',
  'Spanish',
  'French',
  'German',
  'Portuguese',
  'Arabic',
  'Mandarin',
  'Japanese',
  'Korean',
  'Hindi',
  'Bengali',
  'Tamil',
  'Odia',
  'Italian',
  'Russian',
  'Turkish',
  'Indonesian',
  'Vietnamese',
  'Dutch',
  'Persian',
];

export function mergeLanguageOptions(selected: string[] = []): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const lang of [...GLOBAL_LANGUAGES, ...selected]) {
    const clean = lang.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  }
  return out;
}

export function normalizeLanguageName(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  const match = GLOBAL_LANGUAGES.find((l) => l.toLowerCase() === trimmed.toLowerCase());
  if (match) return match;
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function formatMemberLocation(
  city?: string | null,
  state?: string | null,
  country?: string | null
): string {
  const parts = [city, state, country].map((p) => (p ?? '').trim()).filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Global';
}
