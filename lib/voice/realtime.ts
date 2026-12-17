/**
 * Live transcription over WebRTC (OpenAI Realtime). One phrase per session: the text grows while the
 * person speaks; a pause (or `stop`) commits the audio, the final transcript arrives and everything
 * closes. The secret comes from /api/voice.
 */

/** Nothing heard at all */
const NO_SPEECH_MS = 10_000;
/** A pause after the last words that ends the phrase */
const PAUSE_MS = 2500;
const MAX_MS = 90_000;
const FINAL_TIMEOUT_MS = 5000;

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
  let text = "";
  let ended = false;
  let committed = false;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let limit: ReturnType<typeof setTimeout> | undefined;

  function release() {
    clearTimeout(idle);
    clearTimeout(limit);
    mic?.getTracks().forEach((t) => t.stop());
    pc?.close();
  }

  function end(failure?: "denied" | "error" | "unavailable") {
    if (ended) return;
    ended = true;
    release();
    if (text.trim() && failure !== "unavailable") {
      h.onText(text.trim(), true);
      h.onEnd();
    } else h.onEnd(failure);
  }

  function stop() {
    if (ended || committed) return;
    if (channel?.readyState !== "open") return end();
    committed = true;
    clearTimeout(idle);
    // stop listening, but give the last audio a moment to reach the server before the commit
    mic?.getTracks().forEach((t) => (t.enabled = false));
    setTimeout(() => {
      if (ended) return;
      channel?.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
      idle = setTimeout(() => end(), FINAL_TIMEOUT_MS);
    }, 300);
  }

  function wait(ms: number) {
    if (committed) return;
    clearTimeout(idle);
    idle = setTimeout(stop, ms);
  }

  function onMessage(raw: string) {
    const e = JSON.parse(raw) as { type: string; delta?: string; transcript?: string; error?: { message?: string } };
    if (e.type === "conversation.item.input_audio_transcription.delta") {
      text += e.delta ?? "";
      h.onText(text.trim(), false);
      wait(PAUSE_MS);
    } else if (e.type === "conversation.item.input_audio_transcription.completed") {
      text = e.transcript ?? text;
      end();
    } else if (e.type === "error" || e.type === "conversation.item.input_audio_transcription.failed") {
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
      mic = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      return end((err as Error).name === "NotAllowedError" ? "denied" : "error");
    }
    if (ended) return release();

    pc = new RTCPeerConnection();
    mic.getTracks().forEach((t) => pc!.addTrack(t, mic!));
    channel = pc.createDataChannel("oai-events");
    channel.onopen = () => {
      h.onReady();
      wait(NO_SPEECH_MS);
      limit = setTimeout(stop, MAX_MS);
    };
    channel.onmessage = (e) => onMessage(e.data as string);
    channel.onclose = () => end("error");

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
