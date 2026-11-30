"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import {
  LANG_COOKIE,
  LANG_NAMES,
  LANGS,
  LOCALES,
  translate,
  translateMaybe,
  type Lang,
  type MessageKey,
} from "./messages";

type I18n = {
  lang: Lang;
  locale: string;
  t: (key: MessageKey, params?: Record<string, string | number>) => string;
  tMaybe: (key: string) => string | null;
  setLang: (lang: Lang) => void;
};

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ initialLang, children }: { initialLang: Lang; children: ReactNode }) {
  const router = useRouter();
  const [lang, setLangState] = useState<Lang>(initialLang);

  const setLang = useCallback(
    (next: Lang) => {
      setLangState(next);
      document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
      document.documentElement.lang = next;
      router.refresh(); // re-render server parts (headings, menu) in the new language
    },
    [router],
  );

  const value = useMemo<I18n>(
    () => ({
      lang,
      locale: LOCALES[lang],
      t: (key, params) => translate(lang, key, params),
      tMaybe: (key) => translateMaybe(lang, key),
      setLang,
    }),
    [lang, setLang],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside I18nProvider");
  return ctx;
}

/** ગુજરાતી / English / हिन्दी switch. */
const SHORT: Record<Lang, string> = { gu: "ગુ", en: "EN", hi: "हि" };

export function LanguageSwitch({ compact = false, short = false }: { compact?: boolean; short?: boolean }) {
  const { lang, setLang, t } = useI18n();
  return (
    <div aria-label={t("language")} className={`s-lang${compact ? " s-lang-compact" : ""}${short ? " s-lang-short" : ""}`} role="radiogroup">
      {LANGS.map((l) => (
        <button
          aria-checked={lang === l}
          className={`s-lang-btn${lang === l ? " active" : ""}`}
          key={l}
          lang={l}
          onClick={() => setLang(l)}
          role="radio"
          title={LANG_NAMES[l]}
          type="button"
        >
          {short ? SHORT[l] : LANG_NAMES[l]}
        </button>
      ))}
    </div>
  );
}
