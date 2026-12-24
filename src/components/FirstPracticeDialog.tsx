import { useId, useLayoutEffect, useRef, useState } from "react";
import { appDocumentContent } from "../app-documents";
import en from "../content/first-practice-v1/en.json";
import he from "../content/first-practice-v1/he.json";
import ja from "../content/first-practice-v1/ja.json";
import type { Language, Translator } from "../i18n";
import { contactUrl } from "../links";
import { HelpDialog } from "./HelpDialog";

const copyByLanguage = { en, he, ja };
const atEnd = ({ scrollTop, scrollHeight, clientHeight }: HTMLElement) =>
  scrollHeight - clientHeight - scrollTop <= 1;

export function FirstPracticeDialog({ language, t, onClose, onConfirm }: {
  language: Language;
  t: Translator;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const copy = copyByLanguage[language];
  const title = useId(), hint = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [endVisible, setEndVisible] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const footer = copy.footer.match(/^(.*?[״“「])([^״”」]+)([״”」].*)$/u);

  useLayoutEffect(() => {
    const node = dialog.current!;
    const scroll = body.current!;
    const trigger = document.activeElement as HTMLElement | null;
    node.showModal();
    scroll.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
    const measure = () => setEndVisible(atEnd(scroll));
    const observer = new ResizeObserver(measure);
    observer.observe(scroll);
    observer.observe(content.current!);
    measure();
    return () => {
      observer.disconnect();
      node.close();
      trigger?.focus({ preventScroll: true });
    };
  }, []);

  return <>
    <dialog ref={dialog} className="help-dialog first-practice-dialog" lang={copy.lang} dir={copy.dir}
      aria-labelledby={title} aria-describedby={hint}
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <header className="first-practice-header">
        <div className="help-header">
          <h2 ref={heading} id={title} tabIndex={-1}>{copy.title}</h2>
          <button type="button" onClick={onClose}>{copy.back}</button>
        </div>
        <p id={hint}>{copy.readHint}</p>
      </header>
      <div className="help-body first-practice-body" ref={body} role="region" aria-labelledby={title} tabIndex={0}
        onScroll={event => setEndVisible(atEnd(event.currentTarget))}>
        <div ref={content} className="first-practice-content">
          {copy.intro.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
          {copy.sections.map(section => <section key={section.id}
            className={section.id === "contact" ? "first-practice-contact" : undefined}
            aria-labelledby={`${title}-${section.id}`}>
            <h3 id={`${title}-${section.id}`}>{section.title}</h3>
            {section.paragraphs?.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
            {section.steps && <ol>{section.steps.map(step => <li key={step}>{step}</li>)}</ol>}
            {section.signature && <p className="first-practice-signature">{section.signature}</p>}
            {section.linkLabel && <a href={contactUrl(t("contactMessage"), language)}
              target="_blank" rel="noopener noreferrer">{section.linkLabel}</a>}
          </section>)}
          <p className="first-practice-footer">{footer
            ? <>{footer[1]}<button type="button" className="text-button" onClick={() => setHelpOpen(true)}>{footer[2]}</button>{footer[3]}</>
            : copy.footer}</p>
          <button type="button" className="start-button first-practice-confirm" disabled={!endVisible}
            onClick={() => {
              if (!helpOpen && endVisible && body.current && atEnd(body.current)) onConfirm();
            }}>{copy.confirm}</button>
        </div>
      </div>
    </dialog>
    {helpOpen && <HelpDialog t={t} documents={appDocumentContent(language).documents} onClose={() => setHelpOpen(false)} />}
  </>;
}
