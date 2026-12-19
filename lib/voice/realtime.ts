/**
 * Live transcription over WebRTC (OpenAI Realtime). The text grows while the person speaks; the
 * microphone stays on through ordinary pauses (people stop to think) and closes on a long silence,
 * on `stop` or after MAX_MS. Silence is measured on the microphone itself (Web Audio level), not on
 * the arrival of text, so a slow transcript never cuts the person off. The secret comes from /api/voice.
 */
import { SilenceWatch } from "./silence";

const MAX_MS = 180_000;
const FINAL_TIMEOUT_MS = 6000;

export interface RealtimeHandlers {
  /** the microphone is connected: the person may speak */
  onReady(): void;
  onText(text: string, final: boolean): void;
  onEnd(failure?: "denied" | "error" | "unavailable"): void;
}

export const realtimeSupported = () =>
  typeof window !== "undefined" && typeof RTCPeerConnection !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

export function startRealtime(lang: "ru" | "ky" | "uz" | "en", h: RealtimeHandlers) {
  let pc: RTCPeerConnection | null = null;
  let mic: MediaStream | null = null;
  let channel: RTCDataChannel | null = null;
  /** finished segments + the one being spoken now */
  let done = "";
  let current = "";
  let ended = false;
  let committed = false;
  let finalTimer: ReturnType<typeof setTimeout> | undefined;
  let limit: ReturnType<typeof setTimeout> | undefined;
  // created inside the tap (iOS only lets audio start from a gesture)
  const watch = new SilenceWatch(() => stop());

  const full = () => [done, current].map((s) => s.trim()).filter(Boolean).join(" ");

  function release() {
    clearTimeout(finalTimer);
    clearTimeout(limit);
    watch.close();
    mic?.getTracks().forEach((t) => t.stop());
    pc?.close();
  }

  function end(failure?: "denied" | "error" | "unavailable") {
    if (ended) return;
    ended = true;
    release();
    const text = full();
    if (text && failure !== "unavailable") {
      h.onText(text, true);
      h.onEnd();
    } else h.onEnd(failure);
  }

  function stop() {
    if (ended || committed) return;
    if (channel?.readyState !== "open") return end();
    committed = true;
    watch.close();
    // stop listening, but give the last audio a moment to reach the server before the commit
    mic?.getTracks().forEach((t) => (t.enabled = false));
    setTimeout(() => {
      if (ended) return;
      channel?.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
      finalTimer = setTimeout(() => end(), FINAL_TIMEOUT_MS);
    }, 350);
  }

  function onMessage(raw: string) {
    const e = JSON.parse(raw) as { type: string; delta?: string; transcript?: string; error?: { message?: string; code?: string } };
    if (e.type === "conversation.item.input_audio_transcription.delta") {
      current += e.delta ?? "";
      watch.heard();
      h.onText(full(), false);
    } else if (e.type === "conversation.item.input_audio_transcription.completed") {
      // a finished segment: keep listening unless the person (or the silence) already ended the phrase
      current = "";
      done = [done, e.transcript ?? ""].map((s) => s.trim()).filter(Boolean).join(" ");
      if (committed) end();
      else h.onText(full(), false);
    } else if (e.type === "conversation.item.input_audio_transcription.failed") {
      console.error("[voice]", e.error?.message);
      end("error");
    } else if (e.type === "error") {
      // committing an empty buffer is not a failure: there was simply nothing more to transcribe
      if (committed && /empty|buffer too small/i.test(e.error?.message ?? "")) return end();
      console.error("[voice]", e.error?.message);
      end("error");
    }
  }

  async function connect() {
    const res = await fetch("/api/voice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang }),
    });
    if (!res.ok) return end("unavailable");
    const { secret } = (await res.json()) as { secret: string };
    if (ended) return;

    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (err) {
      return end((err as Error).name === "NotAllowedError" ? "denied" : "error");
    }
    if (ended) return release();

    pc = new RTCPeerConnection();
    mic.getTracks().forEach((t) => pc!.addTrack(t, mic!));
    channel = pc.createDataChannel("oai-events");
    channel.onopen = () => {
      h.onReady();
      watch.attach(mic!);
      limit = setTimeout(stop, MAX_MS);
    };
    channel.onmessage = (e) => onMessage(e.data as string);
    channel.onclose = () => end(committed ? undefined : "error");

    await pc.setLocalDescription(await pc.createOffer());
    const answer = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/sdp" },
      body: pc.localDescription!.sdp,
    });
    if (!answer.ok) throw new Error(`realtime_${answer.status}`);
    const sdp = await answer.text();
    if (!ended) await pc.setRemoteDescription({ type: "answer", sdp });
  }

  connect().catch((err) => {
    console.error("[voice]", err);
    end("error");
  });

  return {
    stop,
    /** close without delivering anything more */
    cancel() {
      if (ended) return;
      ended = true;
      release();
      h.onEnd();
    },
  };
}
