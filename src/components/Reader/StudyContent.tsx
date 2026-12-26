import { createElement, useMemo, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { studyReferences } from "../../lib/studyReferences";

function StudyText({ text, onFollow }: { text: string; onFollow: () => void }) {
  const { panel = "ai" } = useParams();
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const { index, label, bookId, chapter, from, to } of studyReferences(text)) {
    parts.push(text.slice(cursor, index));
    parts.push(
      <Link key={index} to={`/read/${bookId}/${chapter}/${panel}?from=${from}&to=${to}`} onClick={onFollow}>
        {label}
      </Link>
    );
    cursor = index + label.length;
  }
  return [...parts, text.slice(cursor)];
}

const tags = new Set(["p", "h2", "h3", "bdi", "em", "i", "li", "ul", "strong", "ol", "b", "span", "br"]);

// Parse in an inert template. Only recreate formatting elements and text,
// never transferring publisher attributes or DOM nodes into the webview.
function renderChildren(parent: ParentNode, onFollow: () => void): ReactNode {
  return Array.from(parent.childNodes, (node, key) => {
    if (node.nodeType === Node.TEXT_NODE) return <StudyText key={key} text={node.textContent ?? ""} onFollow={onFollow} />;
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const element = node as Element;
    const tag = element.localName;
    if (tag === "script" || tag === "style") return null;
    if (!tags.has(tag)) return renderChildren(element, onFollow);
    if (tag === "br") return createElement(tag, { key });
    return createElement(tag, { key }, renderChildren(element, onFollow));
  });
}

export function StudyContent({ html, onFollow }: { html: string; onFollow: () => void }) {
  return useMemo(() => {
    const template = document.createElement("template");
    template.innerHTML = html;
    return renderChildren(template.content, onFollow);
  }, [html, onFollow]);
}
