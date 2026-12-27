import { createElement, useMemo, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { useStudyTrail, type StudyOrigin } from "../../hooks/useStudyTrail";
import { studyReferences } from "../../lib/studyReferences";

interface LinkContext {
  panel: string;
  nextTrail: () => readonly StudyOrigin[] | undefined;
  onFollow: () => void;
}

function renderText(text: string, { panel, nextTrail, onFollow }: LinkContext) {
  const parts: ReactNode[] = [];
  let cursor = 0;
  for (const { index, label, bookId, chapter, endChapter, from, to } of studyReferences(text)) {
    const query = new URLSearchParams();
    if (from != null && to != null) {
      query.set("from", String(from));
      query.set("to", String(to));
    }
    if (chapter !== endChapter) {
      query.set("startChapter", String(chapter));
      query.set("endChapter", String(endChapter));
    }
    parts.push(text.slice(cursor, index));
    parts.push(
      <Link
        key={index}
        to={{ pathname: `/read/${bookId}/${chapter}/${panel}`, search: query.toString() }}
        state={{ studyTrail: nextTrail() }}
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
  column?: "a" | "b";
  onFollow: () => void;
}

export function StudyContent({ html, verse, column, onFollow }: Props) {
  const { panel = "ai", bookId, chapter } = useParams();
  const { trail, search } = useStudyTrail();
  return useMemo(() => {
    const template = document.createElement("template");
    template.innerHTML = html;
    let linkIndex = 0;
    return renderChildren(template.content, {
      panel,
      onFollow,
      nextTrail() {
        if (!bookId || !chapter) return;
        const source = { bookId, chapter: Number(chapter) };
        if (verse != null) return [...trail, { ...source, verse }];
        if (column) return [...trail, { ...source, column, search, linkIndex: linkIndex++ }];
      }
    });
  }, [html, onFollow, panel, bookId, chapter, verse, column, trail, search]);
}
