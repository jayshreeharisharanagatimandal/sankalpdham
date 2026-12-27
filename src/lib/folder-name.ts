import type { Lang } from "@/lib/i18n/messages";

export type MultilingualFolder = {
  name: string;
  name_en?: string | null;
  name_gu?: string | null;
  name_hi?: string | null;
};

export function pickFolderName(folder: MultilingualFolder, lang: Lang): string {
  const en = folder.name_en?.trim() || "";
  const gu = folder.name_gu?.trim() || "";
  const hi = folder.name_hi?.trim() || "";
  const fallback = folder.name?.trim() || "";

  if (lang === "gu") return gu || fallback || en || hi;
  if (lang === "hi") return hi || fallback || en || gu;
  return en || fallback || gu || hi;
}

const textOrNull = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);

/** The folder fields from a submitted form, or null when no name was given in any language. */
export function readFolder(body: Record<string, unknown>) {
  const name_en = textOrNull(body.name_en);
  const name_gu = textOrNull(body.name_gu);
  const name_hi = textOrNull(body.name_hi);
  const name = name_en ?? name_gu ?? name_hi ?? textOrNull(body.name);
  return name ? { name, name_en, name_gu, name_hi, description: textOrNull(body.description) } : null;
}

/** Stands for "entries without a folder" in addresses and filters. */
export const NO_FOLDER = "none";
