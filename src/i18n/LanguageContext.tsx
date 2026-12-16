import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  getLanguageDefinition,
  isValidLanguageCode,
  translate,
  type LanguageCode,
  type LanguageDefinition,
  type TranslationKey,
} from './translations';

const LANG_STORAGE_KEY = 'bdf_lang_v1';

interface LanguageContextValue {
  lang: LanguageCode;
  language: LanguageDefinition;
  setLang: (code: LanguageCode) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function loadInitialLanguage(): LanguageCode {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (isValidLanguageCode(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  return 'en';
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<LanguageCode>(() => loadInitialLanguage());

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  const value = useMemo<LanguageContextValue>(() => {
    const language = getLanguageDefinition(lang);
    return {
      lang,
      language,
      setLang: (code: LanguageCode) => setLangState(code),
      t: (key: TranslationKey) => translate(lang, key),
    };
  }, [lang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'en',
      language: getLanguageDefinition('en'),
      setLang: () => {},
      t: (key: TranslationKey) => translate('en', key),
    };
  }
  return ctx;
}
