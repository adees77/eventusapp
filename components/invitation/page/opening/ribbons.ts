/**
 * The EVENTUS mark as five ribbons of light. Each shape of the logo is turned into a centre line with a width,
 * so a line traced along the hands can flow into it point by point instead of cross-fading.
 */
export type Point = readonly [x: number, y: number];
export interface Strip {
  line: Point[];
  /** half of the ribbon's width at each point */
  half: number[];
}

const POINTS = 56;

/** Same paths as public/brand/logo.svg; every shape starts at one tip and turns back at the other */
const LOGO_PATHS = [
  "M198,152 C262,112 380,102 470,140 C540,170 600,188 680,170 C730,158 768,140 790,130 C762,152 722,176 662,194 C592,213 520,202 450,170 C372,136 282,128 198,152 Z",
  "M505,122 C560,114 622,126 690,133 C652,154 602,152 562,140 C540,133 522,126 505,122 Z",
  "M70,165 C130,182 182,176 242,162 C302,149 362,152 415,177 C352,166 302,170 252,183 C182,200 122,193 70,165 Z",
  "M160,275 C222,230 292,195 372,197 C452,199 522,224 602,221 C642,219 672,207 695,195 C660,224 612,247 542,250 C472,252 422,232 352,228 C282,225 222,245 160,275 Z",
  "M545,268 C622,262 682,230 742,200 C792,175 842,165 878,177 C842,176 802,186 762,210 C702,247 622,274 545,268 Z",
];
const LOGO_CENTER: Point = [474, 192];
export const LOGO_WIDTH = 808;

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Evenly spaced points along a polyline */
export function resample(line: Point[], count = POINTS): Point[] {
  const lengths = [0];
  for (let i = 1; i < line.length; i++) lengths.push(lengths[i - 1] + distance(line[i - 1], line[i]));
  const total = lengths[lengths.length - 1];
  let k = 1;
  return Array.from({ length: count }, (_, i) => {
    const at = (total * i) / (count - 1);
    while (k < line.length - 1 && lengths[k] < at) k++;
    const t = (at - lengths[k - 1]) / (lengths[k] - lengths[k - 1] || 1);
    const [a, b] = [line[k - 1], line[k]];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  });
}

function outline(path: string): Point[] {
  const numbers = (path.match(/-?[\d.]+/g) ?? []).map(Number);
  const at = (i: number): Point => [numbers[i * 2], numbers[i * 2 + 1]];
  const result: Point[] = [at(0)];
  for (let i = 0; i + 3 < numbers.length / 2; i += 3) {
    const [a, b, c, d] = [at(i), at(i + 1), at(i + 2), at(i + 3)];
    for (let s = 1; s <= 24; s++) {
      const t = s / 24;
      const u = 1 - t;
      const mix = (k: 0 | 1) => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * d[k];
      result.push([mix(0), mix(1)]);
    }
  }
  return result;
}

/** The logo's shapes around (0, 0), in units of the logo's own width */
export const LOGO_STRIPS: Strip[] = LOGO_PATHS.map((path) => {
  const points = outline(path);
  let tip = 0;
  points.forEach((p, i) => {
    if (distance(p, points[0]) > distance(points[tip], points[0])) tip = i;
  });
  const top = resample(points.slice(0, tip + 1));
  const bottom = resample(points.slice(tip).reverse());
  return {
    line: top.map((p, i) => [
      ((p[0] + bottom[i][0]) / 2 - LOGO_CENTER[0]) / LOGO_WIDTH,
      ((p[1] + bottom[i][1]) / 2 - LOGO_CENTER[1]) / LOGO_WIDTH,
    ]),
    half: top.map((p, i) => distance(p, bottom[i]) / 2 / LOGO_WIDTH),
  };
});

/** A smooth curve through a few hand-placed points */
function curve(points: Point[]): Point[] {
  const result: Point[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
    for (let s = 0; s < 16; s++) {
      const t = s / 16;
      const mix = (k: 0 | 1) =>
        0.5 * (2 * p1[k] + (p2[k] - p0[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t ** 3);
      result.push([mix(0), mix(1)]);
    }
  }
  result.push(points[points.length - 1]);
  return resample(result);
}

/** Lines along the joined hands, in the 720×400 frame the two cut-outs are laid out in (scene.ts) */
export const HAND_LINES: Point[][] = [
  curve([[72, 80], [150, 66], [262, 65], [350, 96], [436, 146]]), // back of her hand → little finger
  curve([[418, 40], [434, 82], [480, 112], [520, 106]]), // his thumb
  curve([[62, 192], [118, 238], [188, 277], [244, 292]]), // her thumb
  curve([[122, 178], [205, 188], [300, 222], [372, 268], [428, 280]]), // her index finger
  curve([[300, 288], [385, 306], [470, 320], [560, 304], [600, 268]]), // edge of his palm
];

/** No hands (a birthday, a jubilee): the ribbons come in as long waves from both sides of the screen */
export const WAVE_LINES: Point[][] = [
  curve([[-420, 60], [-180, 150], [60, 40], [330, 130], [560, 90]]),
  curve([[420, 20], [620, 90], [820, 10], [1080, 70]]),
  curve([[-460, 230], [-260, 170], [-60, 250], [180, 210]]),
  curve([[-300, 330], [-20, 260], [260, 350], [520, 270], [760, 320]]),
  curve([[380, 380], [600, 300], [860, 370], [1160, 250]]),
];

/** Fills a ribbon; `half` may be zero at the tips */
export function traceStrip(ctx: CanvasRenderingContext2D, line: Point[], half: number[], grow = 0) {
  const n = line.length;
  const normals = line.map((_, i): Point => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(n - 1, i + 1)];
    const length = distance(a, b) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  });
  ctx.beginPath();
  for (let i = 0; i < n; i++) ctx.lineTo(line[i][0] - normals[i][0] * (half[i] + grow), line[i][1] - normals[i][1] * (half[i] + grow));
  for (let i = n - 1; i >= 0; i--) ctx.lineTo(line[i][0] + normals[i][0] * (half[i] + grow), line[i][1] + normals[i][1] * (half[i] + grow));
  ctx.closePath();
}
