import { useId, useLayoutEffect, useRef, useState } from "react";
import type { AppDocument, AppDocumentId } from "../app-documents";
import type { Translator, TranslationKey } from "../i18n";
const steps: [TranslationKey, TranslationKey][] = [
  ["helpChooseTitle", "helpChooseBody"],
  ["helpAdjustTitle", "helpAdjustBody"],
  ["helpLengthTitle", "helpLengthBody"],
  ["helpStartTitle", "helpStartBody"],
];
const additionalSections: [TranslationKey, TranslationKey][] = [
  ["helpInstallTitle", "helpInstallBody"],
  ["helpFutureTitle", "helpFutureBody"],
  ["helpContactTitle", "helpContactBody"],
];
function Paragraphs({ text }: { text: string }) {
  return text.split("\n\n").map((paragraph, i) => <p key={i}>{paragraph}</p>);
}

function DocumentParagraph({ text }: { text: string }) {
  // Preserve the supplied text while making its contact details and URLs usable.
  const parts = text.split(/(https:\/\/[^\s;]+|[\w.+-]+@[\w.-]+\.[a-z]+|(?:\+972-50|050)-\d{7}|\d+(?:[.×–-]\d+)*%?)/gi);
  return <p>{parts.map((part, index) => {
    if (index % 2 === 0) return part;
    if (part.startsWith("https://")) {
      const label = parts[index - 1].match(/([^:：;]+)\s+–\s*$/u)?.[1].trim();
      return <a key={index} href={part} aria-label={label} target="_blank" rel="noopener noreferrer"><bdi dir="ltr">{part}</bdi></a>;
    }
    if (part.includes("@")) return <a key={index} href={`mailto:${part}`}><bdi dir="ltr">{part}</bdi></a>;
    if (/^(?:\+972-50|050)-\d{7}$/.test(part)) {
      return <a key={index} href={`tel:${part.replaceAll("-", "")}`}><bdi dir="ltr">{part}</bdi></a>;
    }
    return <bdi key={index} dir="ltr">{part}</bdi>;
  })}</p>;
}
export function HelpDialog({
  t,
  onClose,
  documents,
  initialDocument,
}: {
  t: Translator;
  onClose: () => void;
  documents: readonly AppDocument[];
  initialDocument?: AppDocumentId;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    heading = useRef<HTMLHeadingElement>(null),
    body = useRef<HTMLDivElement>(null),
    title = useId(),
    intro = useId();
  const [documentId, setDocumentId] = useState(initialDocument);
  const lastDocumentLink = useRef<AppDocumentId | undefined>(undefined);
  const selected = documents.find(document => document.id === documentId);
  const [titleStart, titleEnd] = t("helpTitle").split("Breath Flow");
  useLayoutEffect(() => { setDocumentId(initialDocument); }, [initialDocument]);
  useLayoutEffect(() => {
    const node = dialog.current!,
      previous = document.activeElement as HTMLElement | null;
    const returnFocus = previous === document.body ? node.closest(".app-page")?.querySelector<HTMLElement>(".help-action") : previous;
    const overflow = document.body.style.overflow;
    node.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = overflow;
      returnFocus?.focus();
    };
  }, []);
  useLayoutEffect(() => {
    if (selected) {
      body.current?.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    } else if (lastDocumentLink.current) {
      dialog.current?.querySelector<HTMLElement>(`[data-document="${lastDocumentLink.current}"]`)?.focus();
    } else if (initialDocument) {
      body.current?.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    }
  }, [selected?.id, initialDocument]);
  return (
    <dialog
      ref={dialog}
      className="help-dialog"
      data-showing-document={selected ? "" : undefined}
      aria-labelledby={title}
      aria-describedby={selected ? undefined : intro}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const focusable = dialog.current!.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], [tabindex='0']");
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="help-header">
        <h2 id={title} ref={heading} tabIndex={-1}>
          {selected?.title ?? <>{titleStart}<bdi dir="ltr">Breath Flow</bdi>{titleEnd}</>}
        </h2>
        <button type="button" autoFocus onClick={onClose}>
          {t("close")}
        </button>
      </header>
      <div className="help-body" tabIndex={0} ref={body}>
        {selected ? <>
          <button type="button" className="text-button help-document-link" onClick={() => setDocumentId(undefined)}>
            {t("backToHelp")}
          </button>
          <article className="app-document" data-document-id={selected.id} lang={selected.language} dir={selected.direction} aria-labelledby={title}>
            <p>{t("documentUpdated")} <time dateTime={selected.updated.iso}>{selected.updated.formatted}</time></p>
            <DocumentParagraph text={selected.intro} />
            {selected.sections.map(section => (
              <section key={section.heading}>
                <h3>{section.heading}</h3>
                {section.paragraphs.map((paragraph, index) => <DocumentParagraph key={index} text={paragraph} />)}
              </section>
            ))}
          </article>
        </> : <>
        <p id={intro}>{t("helpIntro")}</p>
        <ol>
          {steps.map(([heading, body]) => (
            <li key={heading}>
              <h3>{t(heading)}</h3>
              <Paragraphs text={t(body)} />
            </li>
          ))}
        </ol>
        <h3>{t("helpImportantTitle")}</h3>
        <Paragraphs text={t("helpImportantBody")} />
        <section className="help-safety" aria-labelledby={`${title}-safety`}>
          <h3 id={`${title}-safety`}>{t("helpSafetyTitle")}</h3>
          <Paragraphs text={t("helpSafetyBody")} />
        </section>
        {additionalSections.map(([heading, body]) => (
          <section key={heading} aria-labelledby={`${title}-${heading}`}>
            <h3 id={`${title}-${heading}`}>{t(heading)}</h3>
            <Paragraphs text={t(body)} />
            {heading === "helpInstallTitle" && <p>{t("installBrowserGuide")}</p>}
          </section>
        ))}
        {documents.length > 0 && <section className="help-documents" aria-labelledby={`${title}-documents`}>
          <h3 id={`${title}-documents`}>{t("appDocuments")}</h3>
          <ul>
            {documents.map(document => <li key={document.id}>
              <button type="button" className="text-button help-document-link" data-document={document.id} onClick={() => {
                lastDocumentLink.current = document.id;
                setDocumentId(document.id);
              }}>{document.title}</button>
            </li>)}
          </ul>
        </section>}
        </>}
      </div>
    </dialog>
  );
}
