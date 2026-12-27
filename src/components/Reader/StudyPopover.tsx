import { autoUpdate, computePosition, flip, hide, offset, shift, size } from "@floating-ui/dom";
import { type RefObject, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { StudySpeechContext } from "../../hooks/useSpeech";
import { useAppState } from "../../state/AppStateContext";
import { STR } from "../../data/strings";
import { BookOpenIcon, CloseIcon, SpeakIcon, StopIcon } from "../icons";
import { StudyContent } from "./StudyContent";
import styles from "./VerseList.module.scss";

function StudyAudio({ introduction, content }: {
  introduction: boolean;
  content: RefObject<HTMLDivElement | null>;
}) {
  const speech = useContext(StudySpeechContext);
  const t = STR[useAppState().state.locale];
  const stop = speech?.stop;
  // Dismissing a popover must never cancel a verse started by the same click.
  useEffect(() => stop, [stop]);
  if (!speech) return null;
  const label = speech.reading ? t.stop : introduction ? t.listenIntro : t.listenStudyNote;

  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={speech.reading}
      onClick={() => {
        if (speech.reading) return speech.stop();
        if (content.current) speech.play(content.current.innerText.split(/\n+/));
      }}
    >
      {speech.reading ? <StopIcon /> : <SpeakIcon />}
    </button>
  );
}

interface Props {
  verse?: number;
  column?: "a" | "b";
  restoreLink?: number;
  label: string;
  closeLabel: string;
  html: string;
}

export function StudyPopover({ verse, column, restoreLink, label, closeLabel, html }: Props) {
  const introduction = verse == null;
  const [open, setOpen] = useState(restoreLink != null);
  const pendingLink = useRef(restoreLink);
  const trigger = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  const close = useCallback(() => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const button = trigger.current;
    const note = panel.current;
    if (!open || !button || !note) return;

    const linkIndex = pendingLink.current;
    if (linkIndex != null) button.scrollIntoView({ block: "nearest", behavior: "instant" });

    function dismiss(event: Event) {
      const target = event.target as Node;
      if (!note?.contains(target) && !button?.contains(target)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss, true);
    let restored = false;
    const stop = autoUpdate(button, note, async () => {
      const { x, y, middlewareData } = await computePosition(button, note, {
        strategy: "fixed",
        placement: introduction ? "bottom-start" : "bottom",
        middleware: [
          offset(8),
          flip({ padding: 12 }),
          shift({ padding: 12 }),
          size({
            padding: 12,
            apply({ availableHeight }) {
              note.style.setProperty("--available-height", `${Math.max(0, availableHeight)}px`);
            }
          }),
          hide()
        ]
      });
      if (panel.current !== note) return;
      if (middlewareData.hide?.referenceHidden) {
        setOpen(false);
        return;
      }
      Object.assign(note.style, { left: `${x}px`, top: `${y}px` });
      if (!restored && linkIndex != null) {
        restored = true;
        const link = note.querySelectorAll("a")[linkIndex];
        if (link) {
          note.scrollTop = link.offsetTop - note.clientHeight / 2;
          link.focus({ preventScroll: true });
        }
      }
    });
    if (!note.contains(document.activeElement)) note.focus({ preventScroll: true });
    return () => {
      stop();
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss, true);
    };
  }, [open, introduction]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={introduction ? styles.introButton : `${styles.verseSpeak} ${styles.studyButton}`}
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(event) => {
          event.stopPropagation();
          pendingLink.current = undefined;
          setOpen(!open);
        }}
      >
        <BookOpenIcon size={introduction ? 16 : 14} />
        {introduction && label}
      </button>
      {open && createPortal(
        <div
          ref={panel}
          id={id}
          className={styles.studyPanel}
          data-introduction={introduction}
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
            <span>{label}</span>
            <StudyAudio introduction={introduction} content={content} />
            <button type="button" onClick={close} aria-label={closeLabel}><CloseIcon /></button>
          </header>
          <div ref={content}>
            <StudyContent column={column} verse={verse} html={html} onFollow={close} />
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
