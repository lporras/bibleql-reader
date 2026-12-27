import { useCallback, useEffect, useMemo, useRef, useState, type JSX } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAppState } from "../../state/AppStateContext";
import { chapterMarks, useAnnotations } from "../../state/AnnotationsContext";
import { useIntroduction, usePassage } from "../../queries/usePassage";
import { useOfflineInstalled } from "../../queries/useOfflineInstalled";
import { useInstallation } from "../../queries/useInstallation";
import { useStudyTrail } from "../../hooks/useStudyTrail";
import { useFocusVerse } from "../../hooks/useFocusVerse";
import { StudySpeechContext, useSpeech } from "../../hooks/useSpeech";
import { useVerseSelection } from "../../hooks/useVerseSelection";
import { useAddToStudy } from "../../hooks/useAddToStudy";
import { bookLabel, stepChapter } from "../../lib/refs";
import { encodeVerses } from "../../lib/verseRanges";
import { fillTemplate } from "../../lib/format";
import { copyText } from "../../lib/clipboard";
import { STR } from "../../data/strings";
import { SAMPLE } from "../../data/sample";
import { ChevronRightIcon, NextIcon, PrevIcon, SpeakIcon, StopIcon } from "../icons";
import { StudyPopover } from "./StudyPopover";
import { ReaderColumn, type ColumnView } from "./ReaderColumn";
import { NoteDialog } from "./NoteDialog";
import type { VerseMarking } from "./VerseList";
import styles from "./ReaderPane.module.scss";

interface ReaderPaneProps {
  compareEff: boolean;
  // Set when the book sidebar has no room as a column: the heading then
  // becomes the button that opens it as a drawer.
  nav?: { open: boolean; onOpen(): void };
}

export function ReaderPane({ compareEff, nav }: ReaderPaneProps): JSX.Element {
  const { state } = useAppState();
  const t = STR[state.locale];
  const navigate = useNavigate();
  const { bookId = "PSA", chapter: chapterParam, panel = "ai" } = useParams();
  const chapter = Number(chapterParam) || 1;
  const { trail, restoreIntro, returnToChapter, key } = useStudyTrail();
  const origin = trail.at(-1);
  const [searchParams] = useSearchParams();
  const startChapter = Number(searchParams.get("startChapter")) || chapter;
  const endChapter = Number(searchParams.get("endChapter")) || chapter;
  const first = Number(searchParams.get("from")) || null;
  const last = Number(searchParams.get("to")) || first;
  const fromVerse = first && chapter > startChapter ? 1 : first;
  const toVerse = last && chapter < endChapter ? Infinity : last;
  // A downloaded translation reads locally, so it needs no BibleQL token.
  // Until this installation has one, remote columns show a spinner (first
  // launch, registering) or, if registering failed, the bundled sample.
  const offline = useOfflineInstalled();
  const installation = useInstallation();
  const noKey = installation.failed && !offline.byId.has(state.transA);
  const noKeyB = installation.failed && !offline.byId.has(state.transB);
  const waitingA = installation.pending && !offline.byId.has(state.transA);
  const waitingB = installation.pending && !offline.byId.has(state.transB);

  const passageA = usePassage("a", state.transA, bookId, chapter);
  const passageB = usePassage("b", state.transB, bookId, chapter, state.compare);

  const introA = useIntroduction(state.transA, bookId, passageA);
  const introB = useIntroduction(state.transB, bookId, passageB);

  const colA: ColumnView = useMemo(() => {
    if (noKey) {
      return {
        label: `${bookLabel("PSA", state.locale)} 23 · ${state.locale === "es" ? "RV1909" : "WEB"}`,
        showLabel: true,
        loading: false,
        notice: t.noKey,
        verses: SAMPLE[state.locale].map((text, i) => ({ n: i + 1, text, hl: "off" as const }))
      };
    }
    const verses = (passageA.data?.verses ?? []).map((v) => ({
      n: v.verse,
      text: v.text,
      studyNoteHtml: v.studyNoteHtml,
      hl:
        fromVerse !== null && v.verse >= fromVerse && v.verse <= (toVerse ?? fromVerse)
          ? ("on" as const)
          : ("off" as const)
    }));
    return {
      label: passageA.data?.translationName || state.transA,
      showLabel: compareEff,
      loading: passageA.isLoading || waitingA,
      notice: passageA.error?.message ?? "",
      verses
    };
  }, [noKey, waitingA, passageA.data, passageA.isLoading, passageA.error, fromVerse, toVerse, compareEff, state.transA, state.locale, t.noKey]);

  const colB: ColumnView = useMemo(() => {
    // Faithful quirk: with no BibleQL connection, the original only ever built a
    // sample/notice fallback for column A — column B just stays blank.
    if (noKeyB) return { label: state.transB, showLabel: true, loading: false, notice: "", verses: [] };
    const verses = (passageB.data?.verses ?? []).map((v) => ({
      n: v.verse,
      text: v.text,
      studyNoteHtml: v.studyNoteHtml,
      hl:
        fromVerse !== null && v.verse >= fromVerse && v.verse <= (toVerse ?? fromVerse)
          ? ("on" as const)
          : ("off" as const)
    }));
    return {
      label: passageB.data?.translationName || state.transB,
      showLabel: true,
      loading: passageB.isLoading || waitingB,
      notice: passageB.error?.message ?? "",
      verses
    };
  }, [noKeyB, waitingB, passageB.data, passageB.isLoading, passageB.error, fromVerse, toVerse, state.transB]);

  const scrollRef = useRef<HTMLDivElement>(null);
  useFocusVerse(scrollRef, fromVerse, passageA.dataUpdatedAt);
  useEffect(() => {
    if ((returnToChapter || origin || startChapter !== endChapter) && fromVerse == null) {
      scrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [key, returnToChapter, origin, fromVerse, startChapter, endChapter]);

  // Read-aloud via the OS voices (Web Speech API — no keys, works offline
  // with the sample chapter).
  // One utterance is queued per verse so the verse being read can be
  // highlighted as the voice moves down the chapter.
  const {
    study,
    speaking,
    activeVerse,
    supported: speechSupported,
    speakChapter,
    speakVerse,
    stop: stopSpeech
  } = useSpeech(state.locale);
  const canListen = speechSupported && colA.verses.length > 0;

  // Don't keep reading a chapter the user already left.
  useEffect(() => {
    stopSpeech();
  }, [bookId, chapter, stopSpeech]);

  function toggleListen(): void {
    if (speaking) stopSpeech();
    else speakChapter(colA.verses);
  }

  function goStep(dir: 1 | -1): void {
    const next = stepChapter(bookId, chapter, dir);
    if (!next) return;
    const path = `/read/${next.bookId}/${next.chapter}/${panel}`;
    if (next.bookId === bookId && next.chapter >= startChapter && next.chapter <= endChapter) {
      navigate({ pathname: path, search: searchParams.toString() }, { state: { studyTrail: trail } });
    } else {
      navigate(path);
    }
  }

  // Multi-verse selection for "Create Image" — scoped to column A, since a
  // handed-off passage only ever has one translation (spec's BibleSource).
  const verseSelection = useVerseSelection(bookId, chapter);
  const clearSelection = verseSelection.clear;
  const selectedVerses = verseSelection.selected;
  const createImage = useCallback(() => {
    const v = encodeVerses(selectedVerses);
    navigate(`/create?t=${encodeURIComponent(state.transA)}&b=${encodeURIComponent(bookId)}&c=${chapter}&v=${encodeURIComponent(v)}`);
  }, [selectedVerses, navigate, state.transA, bookId, chapter]);

  // Favorites / highlights / notes act on that same selection, through the
  // floating toolbar VerseList parks next to it. Marks are keyed by
  // book-chapter-verse only, so both compare columns paint the same set — a
  // verse highlighted in one translation stays highlighted in the other.
  const { annotations } = useAnnotations();
  const marks = useMemo(() => chapterMarks(annotations, bookId, chapter), [annotations, bookId, chapter]);
  const [noteTarget, setNoteTarget] = useState<{ verse: number; text: string } | null>(null);

  const textOf = useCallback((verse: number) => colA.verses.find((v) => v.n === verse)?.text ?? "", [colA]);

  const copyVerses = useCallback(
    (numbers: number[]) => {
      const body = numbers.map((n) => `${n} ${textOf(n)}`.trim()).join(" ");
      const span = numbers.length > 1 ? `${numbers[0]}-${numbers[numbers.length - 1]}` : `${numbers[0]}`;
      copyText(`${bookLabel(bookId, state.locale)} ${chapter}:${span} — ${body}`);
      clearSelection();
    },
    [textOf, bookId, chapter, state.locale, clearSelection]
  );

  // "Add to study" snapshots the verse text along with the reference, so the
  // study and its PDF don't depend on the network later. Not in sample mode,
  // though: those verses are Psalm 23 whatever the URL says.
  const { add: addPassage, has: studyHas } = useAddToStudy();
  const addToStudy = useCallback(
    (numbers: number[]) => {
      const text = noKey ? "" : numbers.map((n) => textOf(n).trim()).join(" ");
      addPassage({ bookId, chapter, verses: numbers, text, source: "reader" });
    },
    [addPassage, noKey, textOf, bookId, chapter]
  );
  const isInStudy = useCallback(
    (numbers: number[]) => studyHas({ bookId, chapter, verses: numbers }),
    [studyHas, bookId, chapter]
  );

  const marking: VerseMarking = useMemo(
    () => ({
      bookId,
      chapter,
      marks,
      onEditNote: (verse) => setNoteTarget({ verse, text: textOf(verse) }),
      onCopy: copyVerses,
      onCreateImage: createImage,
      onAddToStudy: addToStudy,
      isInStudy,
      onDone: clearSelection
    }),
    [bookId, chapter, marks, textOf, copyVerses, createImage, addToStudy, isInStudy, clearSelection]
  );

  const headingRef = `${bookLabel(bookId, state.locale)} ${chapter}`;
  const headingNote = compareEff
    ? ""
    : (passageA.data?.translationName ?? "") + (passageA.data?.translationNote ? ` · ${passageA.data.translationNote}` : "");

  function introduction(column: "a" | "b", html?: string | null) {
    if (!html?.trim()) return;
    return (
      <StudyPopover
        key={key}
        column={column}
        restoreLink={restoreIntro?.column === column ? restoreIntro.linkIndex : undefined}
        label={t.bookIntroduction}
        closeLabel={t.close}
        html={html}
      />
    );
  }

  function returnToSource(reopenIntroduction = false) {
    if (!origin) return;
    const path = `/read/${origin.bookId}/${origin.chapter}/${panel}`;
    const studyTrail = trail.slice(0, -1);
    if ("verse" in origin) {
      navigate(`${path}?from=${origin.verse}&to=${origin.verse}`, { replace: true, state: { studyTrail } });
    } else if (reopenIntroduction) {
      navigate(path, { replace: true, state: { studyTrail, restoreIntro: origin } });
    } else {
      navigate(path + (origin.search ?? ""), { replace: true, state: { studyTrail, returnToChapter: true } });
    }
  }

  return (
    <div className={styles.pane}>
      <div className={styles.header}>
        {nav ? (
          <button
            type="button"
            className={`${styles.headingGroup} ${styles.headingButton}`}
            onClick={nav.onOpen}
            title={t.browseBooks}
            aria-haspopup="dialog"
            aria-expanded={nav.open}
          >
            <span className={styles.headingRef}>{headingRef}</span>
            {headingNote && <span className={styles.headingNote}>{headingNote}</span>}
            <ChevronRightIcon className={styles.headingChevron} aria-hidden="true" />
          </button>
        ) : (
          <div className={styles.headingGroup}>
            <span className={styles.headingRef}>{headingRef}</span>
            <span className={styles.headingNote}>{headingNote}</span>
          </div>
        )}
        {verseSelection.count > 0 && (
          <div className={styles.selectionBar}>
            <span className={styles.selectionCount}>{fillTemplate(t.selectedCount, { n: String(verseSelection.count) })}</span>
            <button type="button" className={styles.selectionClear} onClick={verseSelection.clear}>
              {t.clearSelection}
            </button>
          </div>
        )}
        <div className={styles.navButtons}>
          <button
            type="button"
            className={styles.navButton}
            onClick={toggleListen}
            title={speaking ? t.stop : t.listen}
            aria-label={speaking ? t.stop : t.listen}
            aria-pressed={speaking}
            disabled={!canListen && !speaking}
          >
            {speaking ? <StopIcon /> : <SpeakIcon />}
          </button>
          <button type="button" className={styles.navButton} onClick={() => goStep(-1)} title={t.prev}>
            <PrevIcon />
          </button>
          <button type="button" className={styles.navButton} onClick={() => goStep(1)} title={t.next}>
            <NextIcon />
          </button>
        </div>
      </div>

      {origin && (
        <div className={styles.returnActions}>
          <button type="button" className={styles.returnToVerse} onClick={() => returnToSource()}>
            <PrevIcon aria-hidden="true" />
            {fillTemplate(t.returnToVerse, {
              ref: `${bookLabel(origin.bookId, state.locale)} ${origin.chapter}${"verse" in origin ? `:${origin.verse}` : ""}`
            })}
          </button>
          {!("verse" in origin) && (
            <button type="button" className={styles.returnToVerse} onClick={() => returnToSource(true)}>
              {fillTemplate(t.returnToIntro, { book: bookLabel(origin.bookId, state.locale) })}
            </button>
          )}
        </div>
      )}

      <StudySpeechContext.Provider value={study}>
        <div ref={scrollRef} className={styles.scrollArea}>
          <div className={styles.columns}>
            <ReaderColumn
              column={colA}
              introduction={introduction("a", introA)}
              marking={marking}
              onSpeakVerse={speakVerse}
              speakLabel={t.listenVerse}
              speakingVerse={activeVerse}
              isSelected={verseSelection.isSelected}
              onToggleSelect={verseSelection.toggle}
              selectLabel={t.createImage}
            />
            {compareEff && (
              <ReaderColumn
                column={colB}
                introduction={introduction("b", introB)}
                marking={marking}
                bordered
                onSpeakVerse={speakVerse}
                speakLabel={t.listenVerse}
                speakingVerse={activeVerse}
              />
            )}
          </div>
        </div>
      </StudySpeechContext.Provider>

      {noteTarget && (
        <NoteDialog
          verseRef={{ bookId, chapter, verse: noteTarget.verse }}
          verseText={noteTarget.text}
          onClose={() => {
            setNoteTarget(null);
            clearSelection();
          }}
        />
      )}
    </div>
  );
}
