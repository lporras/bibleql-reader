import { createElement, useMemo, useState, type ReactNode } from "react";
import styles from "./VerseList.module.scss";

const tags = new Set(["p", "h2", "h3", "bdi", "em", "i", "li", "ul", "strong", "ol", "b", "span", "br"]);

// Parse in an inert template. Only recreate formatting elements and text,
// never transferring publisher attributes or DOM nodes into the webview.
function renderChildren(parent: ParentNode): ReactNode {
  return Array.from(parent.childNodes, (node, key) => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const element = node as Element;
    const tag = element.localName;
    if (tag === "script" || tag === "style") return null;
    if (!tags.has(tag)) return renderChildren(element);
    if (tag === "br") return createElement(tag, { key });
    return createElement(tag, { key }, renderChildren(element));
  });
}

export function StudyContent({ html }: { html: string }) {
  return useMemo(() => {
    const template = document.createElement("template");
    template.innerHTML = html;
    return renderChildren(template.content);
  }, [html]);
}

export function StudyDisclosure({ label, html }: { label: string; html: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details className={styles.study} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{label}</summary>
      {open && <StudyContent html={html} />}
    </details>
  );
}
