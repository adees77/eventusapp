"use client";

/**
 * Voice input. OpenAI live transcription (./realtime) when the server has a key; otherwise, or when
 * it is unavailable, the browser's Web Speech API (Chrome, Edge, Safari).
 * Languages: ru-RU by default, ky-KG, uz-UZ and en-US selectable.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { realtimeSupported, startRealtime } from "./realtime";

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
  const [lang, setLang] = useState<VoiceLang>("ru-RU");
  const recRef = useRef<Recognition | null>(null);
  const cbRef = useRef(onText);
  useEffect(() => {
    cbRef.current = onText;
  }, [onText]);

  const liveRef = useRef<ReturnType<typeof startRealtime> | null>(null);

  const stop = useCallback(() => {
    liveRef.current?.stop();
    recRef.current?.stop();
  }, []);

  /** Stop and drop whatever has not arrived yet (the text was already sent) */
  const cancel = useCallback(() => {
    liveRef.current?.cancel();
    const rec = recRef.current;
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
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      cbRef.current((finalText + interim).trim(), false);
    };
    rec.onerror = (e) => setState(e.error === "not-allowed" || e.error === "service-not-allowed" ? "denied" : e.error === "no-speech" || e.error === "aborted" ? "idle" : "error");
    rec.onend = () => {
      if (finalText.trim()) cbRef.current(finalText.trim(), true);
      setState((s) => (s === "listening" ? "idle" : s));
      recRef.current = null;
    };
    recRef.current = rec;
    setState("listening");
    try {
      rec.start();
    } catch {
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
      recRef.current?.abort();
    },
    [],
  );

  return { supported, state, lang, setLang, start, stop, cancel, setState };
}
