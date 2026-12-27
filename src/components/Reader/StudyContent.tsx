import { createElement, useMemo, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useStudyTrail } from "../../hooks/useStudyTrail";
import type { VerseRef } from "../../types/annotations";
import { studyReferences } from "../../lib/studyReferences";

interface LinkContext {
  panel: string;
  trail?: VerseRef[];
  onFollow: () => void;
}

function renderText(text: string, { panel, trail, onFollow }: LinkContext) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const { index, label, bookId, chapter, from, to } of studyReferences(text)) {
    parts.push(text.slice(cursor, index));
    parts.push(
      <Link
        key={index}
        to={`/read/${bookId}/${chapter}/${panel}?from=${from}&to=${to}`}
        state={trail ? { studyTrail: trail } : undefined}
        onClick={onFollow}
      >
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
function renderChildren(parent: ParentNode, context: LinkContext): ReactNode {
  return Array.from(parent.childNodes, (node, key) => {
    if (node.nodeType === Node.TEXT_NODE) return renderText(node.textContent ?? "", context);
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    const element = node as Element;
    const tag = element.localName;
    if (tag === "script" || tag === "style") return null;
    if (!tags.has(tag)) return renderChildren(element, context);
    if (tag === "br") return createElement(tag, { key });
    return createElement(tag, { key }, renderChildren(element, context));
  });
}

interface Props {
  html: string;
  verse?: number;
  onFollow: () => void;
}

export function StudyContent({ html, verse, onFollow }: Props) {
  const { panel = "ai", bookId, chapter } = useParams();
  const trail = useStudyTrail();
  return useMemo(() => {
    const template = document.createElement("template");
    template.innerHTML = html;
    return renderChildren(template.content, {
      panel,
      onFollow,
      trail: bookId && chapter && verse != null
        ? [...trail, { bookId, chapter: Number(chapter), verse }]
        : undefined
    });
  }, [html, onFollow, panel, bookId, chapter, verse, trail]);
}
