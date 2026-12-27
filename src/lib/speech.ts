import type { Locale } from "../data/strings";

// Read-aloud via the Web Speech API (no keys or network needed — it uses
// the OS voices). The voice follows the app UI locale.
//
// Android WebView exposes `speechSynthesis` but never speaks, so there the
// Android shell's `window.AndroidTts` bridge (MainActivity.kt) is used
// instead — see the `androidTts` branches below.

const LANG: Record<Locale, string> = { en: "en-US", es: "es-ES" };

const androidTts = typeof window !== "undefined" ? window.AndroidTts : undefined;

// Each Android queue gets a run id. The shell tags its progress events with
// it, so events from a queue that was since stopped or replaced are dropped.
let androidRun = 0;
let webRun = 0;
let androidCallbacks: SpeakCallbacks | undefined;

if (androidTts) {
  window.__androidTtsEvent = (type, run, index) => {
    if (run !== androidRun) return;
    if (type === "start") androidCallbacks?.onItemStart?.(index);
    else {
      const callbacks = androidCallbacks;
      androidCallbacks = undefined;
      callbacks?.onEnd?.();
    }
  };
}

let replacementVoice: SpeechSynthesisVoice | null | undefined;

function pickVoice(locale: Locale): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  const prefix = LANG[locale].slice(0, 2);
  const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
  if (matching.length === 0) return null;
  // macOS "Alex" sounds robotic, so prefer a natural voice when Alex is
  // the default.
  if (locale === "en") {
    const defaultVoice = matching.find((v) => v.default);
    if (!defaultVoice || !defaultVoice.name.toLowerCase().includes("alex")) return defaultVoice ?? null;
    const preferred = ["samantha", "siri", "daniel", "karen"];
    for (const pref of preferred) {
      const match = matching.find(
        (v) => v.name.toLowerCase().includes(pref) && !v.name.toLowerCase().includes("alex")
      );
      if (match) return match;
    }
    return null;
  }
  return matching.find((v) => v.default) ?? matching[0] ?? null;
}

function getVoice(locale: Locale): SpeechSynthesisVoice | null {
  if (replacementVoice !== undefined && locale === "en") return replacementVoice;
  const voice = pickVoice(locale);
  if (locale === "en") replacementVoice = voice;
  return voice;
}

// Pre-load voices so they're cached before first use.
if (!androidTts && typeof window !== "undefined" && "speechSynthesis" in window) {
  window.speechSynthesis.getVoices();
  const resetVoice = (): void => {
    replacementVoice = undefined;
  };
  // Older WebKit (e.g. WKWebView on macOS 12) doesn't expose SpeechSynthesis
  // as an EventTarget, so `addEventListener` is missing and throwing here at
  // module scope would blank the whole app. Fall back to the handler property.
  if (typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", resetVoice);
  } else {
    window.speechSynthesis.onvoiceschanged = resetVoice;
  }
}

export function isSpeechSupported(): boolean {
  return !!androidTts || (typeof window !== "undefined" && "speechSynthesis" in window);
}

export function speakText(text: string, locale: Locale, onend?: () => void): void {
  if (androidTts) {
    speakQueue([text], locale, { onEnd: onend });
    return;
  }
  if (!isSpeechSupported()) return;
  webRun += 1;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = LANG[locale];
  utter.rate = 0.9;
  const voice = getVoice(locale);
  if (voice) utter.voice = voice;
  if (onend) {
    utter.onend = onend;
    utter.onerror = onend;
  }
  window.speechSynthesis.speak(utter);
}

export function stopSpeaking(): void {
  if (androidTts) {
    androidRun += 1;
    androidCallbacks = undefined;
    androidTts.stop();
    return;
  }
  if (!isSpeechSupported()) return;
  webRun += 1;
  window.speechSynthesis.cancel();
}

export interface SpeakCallbacks {
  onItemStart?: (index: number) => void;
  onEnd?: () => void;
}

// Queue one utterance per item (e.g. one per verse) instead of a single
// utterance for the whole text. Each utterance's `onstart` tells us exactly
// which item is being read, so the UI can highlight it — more reliable than
// `onboundary` char offsets, which browsers report inconsistently.
export function speakQueue(texts: string[], locale: Locale, callbacks?: SpeakCallbacks): void {
  if (androidTts) {
    androidRun += 1;
    androidCallbacks = undefined;
    if (texts.length === 0) {
      androidTts.stop();
      callbacks?.onEnd?.();
      return;
    }
    androidCallbacks = callbacks;
    androidTts.speak(JSON.stringify(texts), LANG[locale], androidRun);
    return;
  }
  if (!isSpeechSupported()) return;
  const run = ++webRun;
  window.speechSynthesis.cancel();
  if (texts.length === 0) {
    callbacks?.onEnd?.();
    return;
  }
  const voice = getVoice(locale);
  const abort = (): void => {
    // Cancellation errors from a previous chapter must not stop a new note.
    if (run !== webRun) return;
    webRun += 1;
    window.speechSynthesis.cancel();
    callbacks?.onEnd?.();
  };
  texts.forEach((text, i) => {
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = LANG[locale];
    utter.rate = 0.9;
    if (voice) utter.voice = voice;
    utter.onstart = () => callbacks?.onItemStart?.(i);
    utter.onerror = abort;
    if (i === texts.length - 1) utter.onend = () => callbacks?.onEnd?.();
    window.speechSynthesis.speak(utter);
  });
}
