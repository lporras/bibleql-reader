import { autoUpdate, computePosition, flip, hide, offset, shift } from "@floating-ui/dom";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpenIcon, CloseIcon } from "../icons";
import { StudyContent } from "./StudyDisclosure";
import styles from "./VerseList.module.scss";

interface Props {
  label: string;
  closeLabel: string;
  html: string;
}

export function StudyNoteButton({ label, closeLabel, html }: Props) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    const button = trigger.current;
    const note = panel.current;
    if (!open || !button || !note) return;

    function dismiss(event: Event) {
      const target = event.target as Node;
      if (!note?.contains(target) && !button?.contains(target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    const stop = autoUpdate(button, note, async () => {
      const { x, y, middlewareData } = await computePosition(button, note, {
        strategy: "fixed",
        middleware: [offset(8), flip({ padding: 12 }), shift({ padding: 12 }), hide()]
      });
      if (panel.current !== note) return;
      if (middlewareData.hide?.referenceHidden) {
        setOpen(false);
        return;
      }
      Object.assign(note.style, { left: `${x}px`, top: `${y}px` });
    });
    note.focus({ preventScroll: true });
    return () => {
      stop();
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
    };
  }, [open]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={`${styles.verseSpeak} ${styles.studyButton}`}
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(!open);
        }}
      >
        <BookOpenIcon size={14} />
      </button>
      {open && createPortal(
        <div
          ref={panel}
          id={id}
          className={`${styles.study} ${styles.studyPanel}`}
          role="dialog"
          aria-label={label}
          tabIndex={-1}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              close();
            }
          }}
        >
          <header>
            {label}
            <button type="button" onClick={close} aria-label={closeLabel}><CloseIcon /></button>
          </header>
          <StudyContent html={html} />
        </div>,
        document.body
      )}
    </>
  );
}
