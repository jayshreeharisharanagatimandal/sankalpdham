import { cookies } from "next/headers";
import { DEFAULT_LANG, LANG_COOKIE, isLang, translate, type Lang, type MessageKey } from "./messages";

/** The language this visitor picked (saved in a cookie), Gujarati by default. */
export async function getLang(): Promise<Lang> {
  const value = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(value) ? value : DEFAULT_LANG;
}

/** Translator for server components. */
export async function getT() {
  const lang = await getLang();
  return { lang, t: (key: MessageKey, params?: Record<string, string | number>) => translate(lang, key, params) };
}
