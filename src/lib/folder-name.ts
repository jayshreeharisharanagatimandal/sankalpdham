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
