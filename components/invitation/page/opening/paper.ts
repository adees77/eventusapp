import type { InvitationTheme } from "@/lib/data/types";

/** Draws the envelope once into bitmaps: while it opens the browser only moves ready-made layers. */
type Rgb = [number, number, number];

function rgb(color: string): Rgb {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return [251, 249, 244];
  ctx.fillStyle = "#FBF9F4";
  ctx.fillStyle = color; // an unknown colour leaves the paper default
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r, g, b];
}
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as Rgb;
const css = (c: Rgb, alpha = 1) => `rgba(${c.join(",")},${alpha})`;
const light = (c: Rgb) => (c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114) / 255;

export function paperColors(theme: InvitationTheme) {
  const bg = rgb(theme.bg);
  const accent = rgb(theme.accent);
  const dark = light(bg) < 0.45;
  const cream: Rgb = [240, 229, 207];
  const base = dark ? mix(bg, rgb(theme.surface), 0.75) : mix(mix(bg, accent, 0.1), cream, 0.5);
  const gold: Rgb = [190, 148, 88];
  return { base, gold, dark, paper: css(base), ink: dark ? theme.ink : "#4A3828" };
}

export type FlapSide = "left" | "right" | "bottom" | "top";
/** Where the flaps meet, as a share of the screen's height; the seal sits here */
export const CENTER_Y = 0.47;

function flapPath(side: FlapSide, w: number, h: number): Path2D {
  const p = new Path2D();
  const x = (v: number) => v * w;
  const y = (v: number) => (v - 0.47 + CENTER_Y) * h;
  if (side === "top") {
    p.moveTo(-40, -9);
    p.lineTo(-40, y(0.2));
    p.bezierCurveTo(x(0.14), y(0.215), x(0.27), y(0.3), x(0.36), y(0.395));
    p.bezierCurveTo(x(0.41), y(0.455), x(0.44), y(0.5), x(0.5), y(0.5));
    p.bezierCurveTo(x(0.56), y(0.5), x(0.59), y(0.455), x(0.64), y(0.395));
    p.bezierCurveTo(x(0.73), y(0.3), x(0.86), y(0.215), w + 40, y(0.2));
    p.lineTo(w + 40, -9);
  } else if (side === "bottom") {
    p.moveTo(-40, h + 9);
    p.lineTo(-40, y(0.7));
    p.bezierCurveTo(x(0.14), y(0.69), x(0.28), y(0.63), x(0.37), y(0.54));
    p.bezierCurveTo(x(0.42), y(0.485), x(0.45), y(0.45), x(0.5), y(0.45));
    p.bezierCurveTo(x(0.55), y(0.45), x(0.58), y(0.485), x(0.63), y(0.54));
    p.bezierCurveTo(x(0.72), y(0.63), x(0.86), y(0.69), w + 40, y(0.7));
    p.lineTo(w + 40, h + 9);
  } else {
    const m = (v: number) => (side === "left" ? x(v) : w - x(v));
    const out = side === "left" ? -9 : w + 9;
    p.moveTo(out, -9);
    p.bezierCurveTo(m(0.2), y(0.02), m(0.36), y(0.24), m(0.44), y(0.37));
    p.bezierCurveTo(m(0.5), y(0.42), m(0.56), y(0.44), m(0.56), y(0.475));
    p.bezierCurveTo(m(0.56), y(0.51), m(0.5), y(0.53), m(0.44), y(0.58));
    p.bezierCurveTo(m(0.36), y(0.71), m(0.2), y(0.97), out, h + 9);
  }
  p.closePath();
  return p;
}

let grain: HTMLCanvasElement | undefined;
function paperGrain(): HTMLCanvasElement {
  if (grain) return grain;
  grain = document.createElement("canvas");
  grain.width = grain.height = 220;
  const ctx = grain.getContext("2d");
  if (!ctx) return grain;
  const image = ctx.createImageData(220, 220);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = Math.random() < 0.5 ? 0 : 255;
    image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
    image.data[i + 3] = Math.random() * 11;
  }
  ctx.putImageData(image, 0, 0);
  // a few long fibres, as in cotton paper
  for (let i = 0; i < 46; i++) {
    const [x, y, a] = [Math.random() * 220, Math.random() * 220, Math.random() * 6.3];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8, x + Math.cos(a + 0.5) * 17, y + Math.sin(a + 0.5) * 17);
    ctx.lineWidth = 0.6;
    ctx.strokeStyle = i % 2 ? "rgba(255,255,255,.10)" : "rgba(70,45,20,.055)";
    ctx.stroke();
  }
  return grain;
}

export function drawFlap(canvas: HTMLCanvasElement, side: FlapSide, w: number, h: number, dpr: number, theme: InvitationTheme) {
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { base, gold, dark } = paperColors(theme);
  const path = flapPath(side, w, h);
  const white: Rgb = [255, 255, 255];
  const shade: Rgb = dark ? [0, 0, 0] : [96, 66, 32];
  ctx.scale(dpr, dpr);

  // two shadows: a wide soft one and a tight contact one
  ctx.fillStyle = css(base);
  for (const [blur, y, alpha] of [[34, 10, dark ? 0.5 : 0.26], [5, 1.5, dark ? 0.45 : 0.24]]) {
    ctx.shadowColor = css(shade, alpha);
    ctx.shadowBlur = blur * dpr;
    ctx.shadowOffsetY = (side === "bottom" ? -y * 0.5 : y) * dpr;
    ctx.fill(path);
  }
  ctx.shadowColor = "transparent";

  ctx.save();
  ctx.clip(path);
  const ends: Record<FlapSide, [number, number, number, number]> = {
    top: [w * 0.35, 0, w * 0.55, h * 0.5],
    bottom: [w * 0.5, h * 0.45, w * 0.6, h],
    left: [0, h * 0.3, w * 0.56, h * 0.5],
    right: [w, h * 0.3, w * 0.44, h * 0.5],
  };
  const tone: Record<FlapSide, [number, number]> = { top: [0.3, 0.05], bottom: [0.2, -0.05], left: [-0.1, 0.06], right: [-0.14, 0] };
  const lit = (v: number) => css(v > 0 ? mix(base, white, dark ? v * 0.35 : v) : mix(base, shade, -v));
  const g = ctx.createLinearGradient(...ends[side]);
  g.addColorStop(0, lit(tone[side][0]));
  g.addColorStop(1, lit(tone[side][1]));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = ctx.createPattern(paperGrain(), "repeat") ?? "transparent";
  ctx.fillRect(0, 0, w, h);
  // the cut edge: light catches the paper's thickness, then a hairline of gold set in from it
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = css(white, dark ? 0.16 : 0.75);
  ctx.stroke(path);
  ctx.translate(w / 2, h / 2);
  const inset = 1 - 18 / Math.min(w, h);
  const [hingeX, hingeY] = { top: [0, -h / 2], bottom: [0, h / 2], left: [-w / 2, 0], right: [w / 2, 0] }[side];
  ctx.translate(hingeX, hingeY);
  ctx.scale(inset, inset);
  ctx.translate(-hingeX - w / 2, -hingeY - h / 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = css(gold, 0.62);
  ctx.stroke(path);
  ctx.restore();
}
