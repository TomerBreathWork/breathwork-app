import en from "./content/v1.0/en.json" with { type: "json" };
import he from "./content/v1.0/he.json" with { type: "json" };
import ja from "./content/v1.0/ja.json" with { type: "json" };
import type { Language } from "./i18n";

const content = { en, he, ja };
const documentIds = ["privacy", "terms", "accessibility"] as const;
export type AppDocumentId = typeof documentIds[number];
export type AppDocument = {
  id: AppDocumentId;
  language: Language;
  direction: "ltr" | "rtl";
  title: string;
  intro: string;
  sections: readonly { heading: string; paragraphs: readonly string[] }[];
  updated: { iso: string; formatted: string };
};

export const publicationDate = "2026-12-23";

export function appDocumentContent(language: Language): {
  documents: AppDocument[];
  kidsAnalyticsNotice: string;
} {
  const copy = content[language];
  const updated = {
    iso: publicationDate,
    formatted: new Intl.DateTimeFormat(language, { dateStyle: "long", timeZone: "UTC" })
      .format(new Date(publicationDate)),
  };
  return {
    documents: documentIds.map(id => {
      const { title, intro, sections } = copy[id];
      return { id, language, direction: copy.direction === "rtl" ? "rtl" : "ltr", title, intro, sections, updated };
    }),
    kidsAnalyticsNotice: copy.ui.consentKids,
  };
}
