import type { InvitationTheme } from "@/lib/data/types";
import { CENTER_Y, drawFlap, paperColors, type FlapSide } from "./paper";
import { HAND_LINES, LOGO_STRIPS, WAVE_LINES, traceStrip, type Point } from "./ribbons";

/**
 * The opening of a guest invitation, drawn from one clock:
 *   film     two hands meet → light runs along them → the lines flow into the EVENTUS mark → it is pressed into wax,
 *            and the light spreading from the seal shows the envelope around it
 *   closed   the envelope waits for a tap, nothing is redrawn
 *   opening  the flaps unfold, the flowers inside part and the invitation itself is behind them
 * Every frame is a function of time, so nothing jumps when a phone drops frames or the guest hurries the film.
 */
export type OpeningPhase = "film" | "closed" | "opening" | "open";

const BASE = "/media/invitations/opening";
const FILES = { bride: "bride.webp", groom: "groom.webp", flowers: "flowers.webp", seal: "seal.webp", blank: "seal-blank.webp" };
type Images = Record<keyof typeof FILES, HTMLImageElement>;

/** Seconds on the film's clock */
const CUE = { meet: 2.55, trace: 2.5, flow: 3.35, mark: 5.0, press: 5.35, stamped: 6.25, end: 7.1 };
const OPENING_END = 5.2;
/** The opening's moment when the invitation can be touched and read */
const READABLE = 3.5;
const NIGHT = "9,18,36";

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const span = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const smooth = (v: number) => v * v * v * (v * (v * 6 - 15) + 10);
const settle = (v: number) => 1 - (1 - v) ** 4;
const inOut = (v: number) => (v < 0.5 ? 4 * v ** 3 : 1 - (-2 * v + 2) ** 3 / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface OpeningElements {
  stage: HTMLElement;
  flowers: HTMLCanvasElement;
  film: HTMLCanvasElement;
  flaps: Record<FlapSide, HTMLElement>;
  seal: HTMLElement;
  sealBlank: HTMLElement;
}

interface Flower {
  sprite: number;
  x: number;
  y: number;
  size: number;
  angle: number;
  /** direction and distance from the middle, both in "screen ellipse" units */
  turn: number;
  reach: number;
  spin: number;
  delay: number;
  swirl: number;
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const ready = () => resolve(image);
      image.decode().then(ready, ready);
    };
    image.onerror = () => reject(new Error(src));
    image.src = src;
  });

async function loadImages(hands: boolean): Promise<Images> {
  const keys = (Object.keys(FILES) as (keyof Images)[]).filter((k) => hands || (k !== "bride" && k !== "groom"));
  const loaded = await Promise.all(keys.map((k) => loadImage(`${BASE}/${FILES[k]}`)));
  return Object.fromEntries(keys.map((k, i) => [k, loaded[i]])) as Images;
}

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  return ctx;
}

function buffer(w: number, h: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: context(canvas) };
}

type Layer = ReturnType<typeof buffer>;

/** Sprites in flowers.webp: 4 × 3 cells of 300 px; the blooms, then greenery and small things */
const CELL = 300;
const BLOOMS = [0, 1, 2, 3, 4, 10];
const SMALL = [5, 6, 7, 8, 9, 11];

/** An even, unforced scatter: each flower takes the emptiest of several random places */
function scatter(w: number, h: number): Flower[] {
  let seed = 20261;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const unit = clamp(Math.sqrt(w * h) / 7.2, 72, 150);
  const count = Math.min(120, Math.round((w * h) / (unit * unit) / 0.4));
  const flowers: Flower[] = [];
  for (let i = 0; i < count; i++) {
    const big = i < count * 0.5;
    let best: Point = [0, 0];
    let room = -1;
    for (let k = 0; k < 24; k++) {
      const p: Point = [lerp(-0.25 * unit, w + 0.25 * unit, random()), lerp(-0.25 * unit, h + 0.25 * unit, random())];
      const free = Math.min(1e6, ...flowers.map((f) => Math.hypot(f.x - p[0], f.y - p[1]) - f.size * 0.33));
      if (free > room) [best, room] = [p, free];
    }
    const pool = big ? BLOOMS : SMALL;
    const [dx, dy] = [(best[0] - w / 2) / (w / 2), (best[1] - h * CENTER_Y) / (h / 2)];
    flowers.push({
      sprite: pool[Math.floor(random() * pool.length)],
      x: best[0],
      y: best[1],
      size: unit * (big ? lerp(0.85, 1.35, random()) : lerp(0.85, 1.25, random())),
      angle: random() * Math.PI * 2,
      turn: Math.atan2(dy, dx),
      reach: Math.hypot(dx, dy),
      spin: lerp(-0.9, 0.9, random()),
      delay: random(),
      swirl: lerp(0.1, 0.34, random()),
    });
  }
  // greenery first, so the blooms lie on top of it
  return flowers.sort((a, b) => Number(BLOOMS.includes(a.sprite)) - Number(BLOOMS.includes(b.sprite)));
}

export function createOpening({
  el,
  theme,
  hands,
  onPhase,
  onReadable,
  onFail,
}: {
  el: OpeningElements;
  theme: InvitationTheme;
  hands: boolean;
  onPhase: (phase: OpeningPhase) => void;
  /** the flowers have parted: the page can be scrolled while the last of them drift away */
  onReadable: () => void;
  onFail: () => void;
}) {
  const film = context(el.film);
  const garden = context(el.flowers);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let images: Images | undefined;
  let phase: OpeningPhase = "film";
  let w = 0;
  let h = 0;
  let dpr = 1;
  let flowers: Flower[] = [];
  let time = hands ? 0 : CUE.trace - 0.3;
  let speed = 1;
  let hurried = false;
  let last = 0;
  let frame = 0;
  let readable = false;
  let alive = true;

  const brideLayer = buffer(1, 1);
  const groomLayer = buffer(1, 1);
  const brideStill = buffer(1, 1);
  const groomStill = buffer(1, 1);
  let handK = 1;
  const brideShadow = buffer(124, 90);

  const sealSize = () => clamp(Math.min(w * 0.36, h * 0.2), 96, 190);
  const handScale = () => (Math.min(w, 620) / 720) * 1.05;
  const go = (next: OpeningPhase) => {
    phase = next;
    el.stage.dataset.phase = next;
    onPhase(next);
  };

  function layout() {
    w = el.stage.clientWidth;
    h = el.stage.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    for (const canvas of [el.film, el.flowers]) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    prepareHands();
    el.stage.style.setProperty("--seal", `${sealSize()}px`);
    const { ink, paper } = paperColors(theme);
    el.stage.style.setProperty("--env-ink", ink);
    el.stage.style.setProperty("--env-paper", paper);
    el.stage.style.perspective = `${Math.max(w, h) * 1.5}px`;
    for (const side of Object.keys(el.flaps) as FlapSide[]) {
      const canvas = el.flaps[side].querySelector("canvas");
      if (canvas) drawFlap(canvas, side, w, h, dpr, theme);
    }
    flowers = scatter(w, h);
  }

  /** The hands are kept at the size they are shown, so a frame only copies pixels */
  function prepareHands() {
    if (!hands || !images) return;
    handK = Math.min(1, (handScale() * dpr) / 2);
    for (const [image, still, layer] of [[images.bride, brideStill, brideLayer], [images.groom, groomStill, groomLayer]] as const) {
      still.canvas.width = layer.canvas.width = Math.round(image.naturalWidth * handK);
      still.canvas.height = layer.canvas.height = Math.round(image.naturalHeight * handK);
      still.ctx.imageSmoothingQuality = "high";
      still.ctx.drawImage(image, 0, 0, still.canvas.width, still.canvas.height);
    }
  }

  /* ——— film ——— */

  /** A hand is drawn in narrow slanted strips, so its fingers can bend without a seam. `offset` is in the file's pixels. */
  function bendHand({ canvas, ctx }: Layer, still: Layer, k: number, offset: (u: number) => number) {
    const { width, height } = canvas;
    const step = 10;
    ctx.globalCompositeOperation = "source-over";
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    for (let x = 0; x < width; x += step) {
      const a = offset(x / width) * k;
      const slope = (offset((x + step) / width) * k - a) / step;
      const strip = Math.min(step + 1, width - x);
      ctx.setTransform(1, slope, 0, 1, x, a);
      ctx.drawImage(still.canvas, x, 0, strip, height, 0, 0, strip, height);
    }
    ctx.setTransform(k, 0, 0, k, 0, 0);
  }

  function drawHands(t: number, scale: number, cx: number, cy: number) {
    if (!images || !hands) return;
    const fade = 1 - smooth(span(t, CUE.flow - 0.35, CUE.flow + 0.95));
    if (fade <= 0) return;
    const his = settle(span(t, 0.25, CUE.meet - 0.1));
    const hers = smooth(span(t, 0.45, CUE.meet + 0.2)) * 0.55 + settle(span(t, 0.45, CUE.meet + 0.2)) * 0.45;
    const touch = smooth(span(t, CUE.meet - 0.45, CUE.meet + 0.35));
    // his palm gives a little under her hand and comes back up, then both breathe
    const give = Math.sin(Math.PI * span(t, CUE.meet - 0.25, CUE.meet + 0.75)) * 5 + Math.sin(t * 1.5) * 1.2;
    const far = (w / scale) * 0.5 + 120;

    bendHand(brideLayer, brideStill, handK, (u) => -34 * (1 - touch) * smooth(span(u, 0.42, 1)));
    bendHand(groomLayer, groomStill, handK, (u) => (12 * (1 - touch) + give * 0.9) * smooth(1 - span(u, 0, 0.5)));

    const bx = lerp(-far, 0, hers);
    const by = lerp(-74, 0, hers) - 6 * (1 - touch);
    const gx = lerp(far, 0, his);
    const gy = lerp(36, 0, his);

    // her shadow falls only on his hand
    const s = brideShadow.ctx;
    s.globalCompositeOperation = "source-over";
    s.clearRect(0, 0, 124, 90);
    s.drawImage(brideLayer.canvas, 0, 0, 124, 90);
    s.globalCompositeOperation = "source-in";
    s.fillStyle = "#1c0a08";
    s.fillRect(0, 0, 124, 90);
    const g = groomLayer.ctx;
    g.globalCompositeOperation = "source-atop";
    g.imageSmoothingQuality = "high";
    const drop = lerp(40, 9, touch);
    for (const [dx, dy, alpha] of [[0, 0, 0.3], [7, 8, 0.2], [-5, 12, 0.16]]) {
      g.globalAlpha = alpha * lerp(0.35, 1, touch);
      g.drawImage(brideShadow.canvas, (7 - 182 + bx - gx) * 2 + dx, (12 - 9 + by - gy) * 2 + drop + dy, 988, 720);
    }
    g.globalAlpha = 1;

    film.save();
    film.translate(cx, cy);
    film.scale(scale, scale);
    film.translate(-370, -200 + give * 0.3);
    film.globalAlpha = fade * smooth(span(t, 0.25, 1.35));
    film.drawImage(groomLayer.canvas, 182 + gx, 9 + gy, 538, 400);
    film.globalAlpha = fade * smooth(span(t, 0.45, 1.6));
    film.translate(7 + bx, 12 + by);
    film.rotate(lerp(-0.1, 0.014, hers));
    film.drawImage(brideLayer.canvas, 0, 0, 494, 360);
    film.restore();
  }

  function drawRibbons(t: number, scale: number, cx: number, cy: number) {
    const cool = 1 - smooth(span(t, CUE.press + 0.3, CUE.stamped));
    if (t < CUE.trace || cool <= 0) return;
    const markWidth = clamp(w * 0.62, 200, 340);
    const press = inOut(span(t, CUE.mark, CUE.press + 0.5));
    const width = lerp(markWidth, sealSize() * 0.53, press);
    const sources = hands ? HAND_LINES : WAVE_LINES;

    LOGO_STRIPS.forEach((logo, k) => {
      const late = [0.1, 0.28, 0, 0.16, 0.34][k];
      const source = sources[k];
      const n = source.length;
      const line: Point[] = [];
      const half: number[] = [];
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        // the ribbon is pulled by its end: each point sets off a little after the one before it
        const p = smooth(span(t, CUE.flow + late + u * 0.35, CUE.mark - 0.45 + late * 0.6 + u * 0.35));
        const float = Math.sin(Math.PI * p);
        const sx = cx + (source[i][0] - 370) * scale;
        const sy = cy + (source[i][1] - 200) * scale + (hands ? 0 : Math.sin(u * 5 + t * 1.3 + k) * 10 * (1 - p));
        const lx = cx + logo.line[i][0] * width;
        const ly = cy + logo.line[i][1] * width;
        const sway = Math.sin(u * 4.4 - t * 2.1 + k * 1.7) * 20 * scale * float;
        line.push([lerp(sx, lx, p) + sway * 0.25, lerp(sy, ly, p) - float * 16 * scale + sway]);
        // drawn on from one end, thin as a hair, then filling out into the logo's own width
        const drawn = smooth(span(t, CUE.trace + late * 0.9 + u * 0.55, CUE.trace + late * 0.9 + u * 0.55 + 0.4));
        const taper = Math.sin(Math.PI * clamp(u, 0.02, 0.98)) ** 0.5;
        half.push(lerp(drawn * taper * 1.15, logo.half[i] * width, p) + float * taper * 1.6);
      }
      const appear = smooth(span(t, CUE.trace + late * 0.9, CUE.trace + late * 0.9 + 0.35)) * cool;
      const glow = lerp(1, 0.35, press);
      film.globalCompositeOperation = "lighter";
      film.lineJoin = "round";
      for (const [grow, alpha] of [[15, 0.022], [9, 0.035], [5, 0.06], [2, 0.11]]) {
        traceStrip(film, line, half, 0);
        film.lineWidth = grow * 2;
        film.strokeStyle = `rgba(244,203,138,${alpha * appear * glow})`;
        film.stroke();
      }
      film.globalCompositeOperation = "source-over";
      const shine = cx - width * 0.9 + ((t * 0.34 + k * 0.05) % 1) * width * 1.8;
      const gradient = film.createLinearGradient(shine - width * 0.55, cy, shine + width * 0.55, cy + width * 0.1);
      gradient.addColorStop(0, "#F1D7A6");
      gradient.addColorStop(0.5, "#FFFCF2");
      gradient.addColorStop(1, "#E9C888");
      traceStrip(film, line, half);
      film.fillStyle = gradient;
      film.globalAlpha = appear;
      film.fill();
      film.globalAlpha = 1;
    });
  }

  function drawFilm(t: number) {
    const cx = w / 2;
    const cy = h * CENTER_Y;
    const scale = handScale();
    film.setTransform(dpr, 0, 0, dpr, 0, 0);
    film.globalCompositeOperation = "source-over";
    film.globalAlpha = 1;
    film.clearRect(0, 0, w, h);

    // the night the hands come out of
    film.fillStyle = `rgb(${NIGHT})`;
    film.fillRect(0, 0, w, h);
    const radius = Math.max(w, h) * 0.62;
    const halo = film.createRadialGradient(cx, cy, 0, cx, cy, radius);
    const warm = smooth(span(t, CUE.trace, CUE.mark));
    halo.addColorStop(0, `rgba(${Math.round(lerp(48, 92, warm))},${Math.round(lerp(82, 86, warm))},${Math.round(lerp(134, 104, warm))},${0.62 * smooth(span(t, 0, 1.6))})`);
    halo.addColorStop(0.45, `rgba(30,52,92,${0.3 * smooth(span(t, 0, 1.6))})`);
    halo.addColorStop(1, `rgba(${NIGHT},0)`);
    film.fillStyle = halo;
    film.fillRect(0, 0, w, h);

    drawHands(t, scale, cx, cy);

    // light opens from the seal outwards and the envelope is there
    const opened = inOut(span(t, CUE.press, CUE.end));
    if (opened > 0) {
      const reach = Math.hypot(w, h) * 0.5;
      const outer = opened * reach * 2.3;
      const hole = film.createRadialGradient(cx, cy, Math.max(0, outer - reach * 1.15), cx, cy, Math.max(1, outer));
      for (let i = 0; i <= 24; i++) hole.addColorStop(i / 24, `rgba(0,0,0,${1 - smooth(i / 24)})`);
      film.globalCompositeOperation = "destination-out";
      film.fillStyle = hole;
      film.fillRect(0, 0, w, h);
      film.globalCompositeOperation = "source-over";
    }

    // wax pools under the mark, takes the stamp and settles
    const pool = span(t, CUE.press - 0.05, CUE.press + 0.75);
    const stamp = Math.sin(Math.PI * span(t, CUE.press + 0.55, CUE.stamped + 0.15));
    const wobble = Math.sin(pool * 9) * 0.035 * (1 - pool);
    const size = settle(pool) * (1 - 0.035 * stamp);
    el.seal.style.opacity = String(clamp(pool * 6));
    el.seal.style.transform = `translate(-50%,-50%) scale(${size * (1 + wobble)},${size * (1 - wobble)})`;
    el.sealBlank.style.opacity = String(1 - smooth(span(t, CUE.press + 0.5, CUE.stamped)));

    drawRibbons(t, scale, cx, cy);
  }

  /* ——— opening ——— */

  /** Only flowers: the sheet under them is the page's own background, its content fades in meanwhile (guest-envelope.css) */
  function drawGarden(t: number) {
    if (!images) return;
    garden.setTransform(dpr, 0, 0, dpr, 0, 0);
    garden.globalAlpha = 1;
    garden.globalCompositeOperation = "source-over";
    garden.clearRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h * CENTER_Y;

    const push = lerp(1.12, 1, settle(span(t, 0.3, 2.6)));
    for (const f of flowers) {
      // first into a wreath around the middle, then on past the edges of the screen
      const part = inOut(span(t, 1.4 + f.reach * 0.22 + f.delay * 0.2, 3.2 + f.reach * 0.2 + f.delay * 0.3));
      const leave = smooth(span(t, 3.15 + f.delay * 0.35, OPENING_END - 0.25 + f.delay * 0.2));
      const wreath = 0.8 + Math.min(1.2, f.reach) * 0.34 + f.delay * 0.07;
      const reach = lerp(f.reach, Math.max(f.reach, wreath), part) + leave * (0.75 + f.delay * 0.4);
      const turn = f.turn + f.swirl * part + 0.16 * leave;
      const grow = lerp(1, 1.14, part) * lerp(1, 1.2, leave) * push;
      const alpha = 1 - smooth(span(t, 3.9 + f.delay * 0.4, OPENING_END - 0.35 + f.delay * 0.3));
      if (alpha <= 0) continue;
      const x = cx + Math.cos(turn) * reach * (w / 2) * push;
      const y = cy + Math.sin(turn) * reach * (h / 2) * push;
      const size = f.size * grow;
      if (x < -size || x > w + size || y < -size || y > h + size) continue;
      const angle = f.angle + f.spin * (part + leave * 0.8) + Math.sin(t * 1.1 + f.delay * 9) * 0.035;
      const [c, s] = [Math.cos(angle) * dpr, Math.sin(angle) * dpr];
      garden.setTransform(c, s, -s, c, x * dpr, y * dpr);
      garden.globalAlpha = alpha;
      garden.drawImage(images.flowers, (f.sprite % 4) * CELL, Math.floor(f.sprite / 4) * CELL, CELL, CELL, -size / 2, -size / 2, size, size);
    }
  }

  function drawOpening(t: number) {
    drawGarden(t);
    const fold = (from: number, to: number) => inOut(span(t, from, to)) * 96;
    const turns: Record<FlapSide, [string, number]> = {
      top: ["rotateX", fold(0.12, 1.55)],
      left: ["rotateY", -fold(0.62, 1.95)],
      right: ["rotateY", fold(0.7, 2.03)],
      bottom: ["rotateX", -fold(0.8, 2.15)],
    };
    for (const side of Object.keys(turns) as FlapSide[]) {
      const [axis, angle] = turns[side];
      const flap = el.flaps[side];
      flap.style.transform = `${axis}(${angle}deg)`;
      flap.style.visibility = Math.abs(angle) > 89 ? "hidden" : "visible";
    }
    const touch = Math.sin(Math.PI * span(t, 0, 0.34)) * 0.05;
    el.seal.style.transform = `translate(-50%,-50%) scale(${1 - touch})`;
  }

  /* ——— clock ——— */

  function tick(now: number) {
    if (!alive) return;
    // a long frame slows the scene down instead of skipping part of it
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    speed = lerp(speed, hurried ? 4.5 : 1, clamp(dt * 7));
    time += dt * speed;
    if (phase === "film") {
      drawFilm(Math.min(time, CUE.end));
      if (time >= CUE.end) return go("closed");
    } else if (phase === "opening") {
      drawOpening(time);
      if (!readable && time >= READABLE) {
        readable = true;
        onReadable();
      }
      if (time >= OPENING_END) return go("open");
    }
    frame = requestAnimationFrame(tick);
  }

  function resize() {
    if (el.stage.clientWidth === w && el.stage.clientHeight === h) return;
    layout();
    if (phase === "film") drawFilm(Math.min(time, CUE.end));
    if (phase === "opening") drawOpening(time);
  }

  layout();
  el.stage.dataset.phase = "film";
  window.addEventListener("resize", resize);
  drawFilm(hands ? 0 : time);
  loadImages(hands).then(
    (loaded) => {
      if (!alive) return;
      images = loaded;
      prepareHands();
      if (reduced) {
        drawFilm(CUE.end);
        return go("closed");
      }
      frame = requestAnimationFrame(tick);
    },
    () => alive && onFail(),
  );

  return {
    /** a tap during the film: it speeds up smoothly instead of being cut */
    hurry() {
      hurried = true;
    },
    open() {
      if (phase !== "closed") return;
      if (reduced) return go("open");
      time = 0;
      speed = 1;
      hurried = false;
      last = 0;
      drawOpening(0);
      go("opening");
      frame = requestAnimationFrame(tick);
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    },
  };
}
