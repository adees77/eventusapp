"use client";

/**
 * Voice input. OpenAI live transcription (./realtime) when the server has a key; otherwise, or when
 * it is unavailable, the browser's Web Speech API (Chrome, Edge, Safari).
 * Languages: the interface language by default; ru-RU, ky-KG, uz-UZ and en-US selectable.
 * The microphone stays on through pauses: it closes on a long silence, a tap or the time limit.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "@/lib/i18n";
import { realtimeSupported, startRealtime } from "./realtime";
import { SilenceWatch } from "./silence";

/** The longest phrase: then the text is sent as it is */
const MAX_MS = 180_000;

export const VOICE_LANGS = ["ru-RU", "ky-KG", "uz-UZ", "en-US"] as const;
export type VoiceLang = (typeof VOICE_LANGS)[number];
export type SpeechState = "idle" | "connecting" | "listening" | "denied" | "error";

/** The server said it has no transcription: don't ask again until the page is reloaded */
let serverOff = false;

interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function getCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noop = () => () => {};

export function useSpeech(onText: (text: string, final: boolean) => void) {
  const supported = useSyncExternalStore(noop, () => realtimeSupported() || getCtor() !== null, () => true);
  const [state, setState] = useState<SpeechState>("idle");
  const { locale } = useI18n();
  // recognition follows the interface language until the person picks another one
  const [picked, setLang] = useState<VoiceLang | null>(null);
  const lang: VoiceLang = picked ?? VOICE_LANGS.find((l) => l.startsWith(locale)) ?? "ru-RU";
  const recRef = useRef<Recognition | null>(null);
  const cbRef = useRef(onText);
  useEffect(() => {
    cbRef.current = onText;
  }, [onText]);

  const liveRef = useRef<ReturnType<typeof startRealtime> | null>(null);

  /** ends the browser recognition loop (set while it runs) */
  const stopRef = useRef<(() => void) | null>(null);

  const stop = useCallback(() => {
    liveRef.current?.stop();
    stopRef.current?.();
  }, []);

  /** Stop and drop whatever has not arrived yet (the text was already sent) */
  const cancel = useCallback(() => {
    liveRef.current?.cancel();
    const rec = recRef.current;
    stopRef.current = null;
    if (!rec) return;
    rec.onresult = null;
    rec.onend = null;
    rec.abort();
    recRef.current = null;
    setState("idle");
  }, []);

  const startBrowser = useCallback(() => {
    const Ctor = getCtor();
    if (!Ctor) return setState("error");
    // Browsers end a recognition session on the first pause (Safari within a second or two). The person
    // is not done, so a new session starts at once and the text keeps adding up; only a long silence,
    // a tap or the time limit ends the phrase.
    let finalText = "";
    let lastInterim = "";
    let active = true;
    let quickEnds = 0;
    const watch = new SilenceWatch(() => finish());
    const limit = setTimeout(() => finish(), MAX_MS);

    function finish() {
      if (!active) return;
      active = false;
      watch.close();
      clearTimeout(limit);
      recRef.current?.stop();
    }
    function deliver() {
      watch.close();
      clearTimeout(limit);
      const text = [finalText, lastInterim].map((x) => x.trim()).filter(Boolean).join(" ");
      if (text) cbRef.current(text, true);
      recRef.current = null;
      stopRef.current = null;
      setState((s) => (s === "listening" ? "idle" : s));
    }
    function session() {
      const rec = new Ctor!();
      rec.lang = lang;
      rec.interimResults = true;
      rec.continuous = true;
      const startedAt = Date.now();
      let sessionFinal = "";
      rec.onresult = (e) => {
        let interim = "";
        let fin = "";
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) fin += r[0].transcript;
          else interim += r[0].transcript;
        }
        sessionFinal = fin;
        lastInterim = interim;
        watch.heard();
        const text = [finalText, sessionFinal, interim].map((x) => x.trim()).filter(Boolean).join(" ");
        cbRef.current(text, false);
      };
      rec.onerror = (e) => {
        if (e.error === "not-allowed" || e.error === "service-not-allowed") {
          active = false;
          setState("denied");
        } else if (e.error !== "no-speech" && e.error !== "aborted") {
          console.error("[voice]", e.error);
          quickEnds += 2;
        }
      };
      rec.onend = () => {
        // words the session settled on (or was still guessing when it closed) are kept
        const kept = (sessionFinal || lastInterim).trim();
        if (kept) finalText = [finalText.trim(), kept].filter(Boolean).join(" ");
        lastInterim = "";
        quickEnds = Date.now() - startedAt < 1000 ? quickEnds + 1 : 0;
        if (active && quickEnds < 4) {
          try {
            return session();
          } catch {
            /* fall through: deliver what we have */
          }
        }
        active = false;
        deliver();
      };
      recRef.current = rec;
      rec.start();
    }

    stopRef.current = finish;
    setState("listening");
    try {
      session();
      watch.attach();
    } catch {
      active = false;
      watch.close();
      clearTimeout(limit);
      setState("error");
    }
  }, [lang]);

  const start = useCallback(() => {
    // a second tap while connecting cancels
    if (liveRef.current) return liveRef.current.cancel();
    if (serverOff || !realtimeSupported()) return startBrowser();
    setState("connecting");
    liveRef.current = startRealtime(lang.slice(0, 2) as "ru" | "ky" | "uz" | "en", {
      onReady: () => setState("listening"),
      onText: (text, final) => cbRef.current(text, final),
      onEnd: (failure) => {
        liveRef.current = null;
        if (failure !== "unavailable") return setState(failure ?? "idle");
        serverOff = true;
        if (getCtor()) startBrowser();
        else setState("error");
      },
    });
  }, [lang, startBrowser]);

  useEffect(
    () => () => {
      liveRef.current?.cancel();
      stopRef.current = null;
      recRef.current?.abort();
    },
    [],
  );

  return { supported, state, lang, setLang, start, stop, cancel, setState };
}
