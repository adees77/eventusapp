/**
 * When to close the microphone on its own. People pause mid-sentence to think, so a short pause must
 * not end the phrase: only SILENCE_MS of quiet after some speech, or NO_SPEECH_MS with nothing said.
 * With a microphone stream the level is measured directly (Web Audio); without one (browser speech
 * recognition) the caller marks speech with `heard()` whenever new words arrive.
 */
export const SILENCE_MS = 5000;
export const NO_SPEECH_MS = 15_000;

type AudioCtx = typeof AudioContext;

export class SilenceWatch {
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private startedAt = 0;
  private lastVoice = 0;
  private spoke = false;
  private closed = false;

  constructor(
    private onSilence: () => void,
    private silenceMs = SILENCE_MS,
  ) {
    // created now, inside the tap: iOS only lets audio start from a user gesture
    const Ctor = typeof window !== "undefined" ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtx }).webkitAudioContext) : undefined;
    try {
      this.ctx = Ctor ? new Ctor() : null;
      void this.ctx?.resume().catch(() => {});
    } catch {
      this.ctx = null;
    }
  }

  /** Start watching; with a stream the level decides, without one only `heard()` does */
  attach(stream?: MediaStream) {
    if (this.closed || this.timer) return;
    this.startedAt = Date.now();
    let level: (() => number) | null = null;
    if (stream && this.ctx) {
      try {
        const analyser = this.ctx.createAnalyser();
        analyser.fftSize = 1024;
        this.ctx.createMediaStreamSource(stream).connect(analyser);
        const buf = new Float32Array(analyser.fftSize);
        level = () => {
          analyser.getFloatTimeDomainData(buf);
          let sum = 0;
          for (const v of buf) sum += v * v;
          return Math.sqrt(sum / buf.length);
        };
      } catch {
        level = null;
      }
    } else {
      void this.ctx?.close().catch(() => {});
      this.ctx = null;
    }
    // the room's own noise, learnt over the first moments and slowly followed
    let floor = 0.008;
    this.timer = setInterval(() => {
      const now = Date.now();
      if (level) {
        const rms = level();
        if (now - this.startedAt < 500) floor = Math.max(floor, rms);
        else if (rms > Math.max(0.015, floor * 2.4)) this.heard();
        else floor = floor * 0.97 + rms * 0.03;
      }
      if (this.spoke ? now - this.lastVoice > this.silenceMs : now - this.startedAt > NO_SPEECH_MS) {
        this.close();
        this.onSilence();
      }
    }, 120);
  }

  /** Speech happened just now (a level above the noise, or new recognised words) */
  heard() {
    this.spoke = true;
    this.lastVoice = Date.now();
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
