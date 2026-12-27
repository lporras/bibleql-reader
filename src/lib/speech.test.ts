import { afterEach, expect, test, vi } from "vitest";
import { speakQueue } from "./speech";

afterEach(() => vi.unstubAllGlobals());

test("a delayed cancellation from a chapter does not interrupt study audio", () => {
  const cancel = vi.fn();
  const speak = vi.fn();
  vi.stubGlobal("window", { speechSynthesis: { cancel, speak, getVoices: () => [] } });
  vi.stubGlobal("SpeechSynthesisUtterance", class {
    constructor(public text: string) {}
  });

  speakQueue(["Capítulo"], "es");
  const chapter = speak.mock.calls[0][0];
  const onEnd = vi.fn();
  speakQueue(["Introducción", "Primer párrafo"], "es", { onEnd });
  const last = speak.mock.calls[2][0];
  cancel.mockClear();
  chapter.onerror();
  expect(cancel).not.toHaveBeenCalled();
  expect(onEnd).not.toHaveBeenCalled();
  last.onend();
  expect(onEnd).toHaveBeenCalledOnce();
});
