import { useState } from 'react';
import { Plus } from 'lucide-react';
import { mergeLanguageOptions, normalizeLanguageName } from '../../lib/languages';
import { Button, FilterChip } from './primitives';

export function LanguagePicker({
  languages,
  onChange,
}: {
  languages: string[];
  onChange: (next: string[]) => void;
}) {
  const [customLang, setCustomLang] = useState('');
  const options = mergeLanguageOptions(languages);

  const toggle = (lang: string) => {
    if (languages.includes(lang)) {
      if (languages.length > 1) {
        onChange(languages.filter((l) => l !== lang));
      }
      return;
    }
    onChange([...languages, lang]);
  };

  const addCustom = () => {
    const clean = normalizeLanguageName(customLang);
    if (clean.length < 2) return;
    if (!languages.some((l) => l.toLowerCase() === clean.toLowerCase())) {
      onChange([...languages, clean]);
    }
    setCustomLang('');
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {options.map((lang) => (
          <FilterChip
            key={lang}
            label={lang}
            selected={languages.includes(lang)}
            onClick={() => toggle(lang)}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <input
          type="text"
          value={customLang}
          maxLength={40}
          onChange={(e) => setCustomLang(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addCustom();
            }
          }}
          placeholder="Add any other language (e.g., Korean, Swahili, Polish)..."
          className="editorial-input flex-1 min-w-0 w-full sm:min-w-[200px] px-3.5 py-2 text-[13.5px]"
        />
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={customLang.trim().length < 2}
          onClick={addCustom}
        >
          <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Add language</span>
        </Button>
      </div>
    </div>
  );
}
