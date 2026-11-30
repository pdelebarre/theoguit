// Plec, the guitar-pick mascot. Plain strings so the React component and
// scripts/icons.mjs render exactly the same artwork. Erasable TS syntax only.
export type MascotMood = 'idle' | 'happy' | 'encourage' | 'celebrate' | 'thinking';

const INK = '#2B2140';
const STROKE = `stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" fill="none"`;

const BODY =
  '<polygon points="42,48 158,48 100,168" fill="#FF7A1A" stroke="#FF7A1A" stroke-width="30" stroke-linejoin="round"/>' +
  '<path d="M52 44 Q100 30 148 44" stroke="#FFB070" stroke-width="9" stroke-linecap="round" fill="none" opacity="0.8"/>' +
  '<ellipse cx="64" cy="70" rx="9" ry="5" fill="#FFFFFF" opacity="0.35" transform="rotate(-25 64 70)"/>';

const open = (cx: number, dx = 0, dy = 0) =>
  `<circle cx="${cx}" cy="86" r="15" fill="#FFFFFF"/><circle cx="${cx + dx}" cy="${86 + dy}" r="8" fill="${INK}"/>` +
  `<circle cx="${cx + dx + 3}" cy="${86 + dy - 3}" r="2.5" fill="#FFFFFF"/>`;
const joyful = (cx: number) => `<path d="M${cx - 13} 90 Q${cx} 70 ${cx + 13} 90" ${STROKE}/>`;
const brow = (x1: number, y1: number, x2: number, y2: number) =>
  `<path d="M${x1} ${y1} L${x2} ${y2}" ${STROKE}/>`;
const smile = `<path d="M84 114 Q100 128 116 114" ${STROKE}/>`;
const openMouth = `<path d="M82 110 Q100 142 118 110 Z" fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;

const star = (x: number, y: number, s: number) =>
  `<path data-part="sparkle" d="M${x} ${y - s} L${x + s * 0.3} ${y - s * 0.3} L${x + s} ${y} L${x + s * 0.3} ${y + s * 0.3} L${x} ${y + s} L${x - s * 0.3} ${y + s * 0.3} L${x - s} ${y} L${x - s * 0.3} ${y - s * 0.3} Z" fill="#FFC83D"/>`;

const FACES: Record<MascotMood, string> = {
  idle: open(78) + open(122) + smile,
  happy: joyful(78) + joyful(122) + openMouth,
  encourage: open(78, 1, 1) + open(122, -1, 1) + brow(64, 66, 90, 60) + brow(136, 66, 110, 60) + smile,
  celebrate:
    joyful(78) + joyful(122) + openMouth + star(26, 40, 14) + star(176, 30, 11) + star(170, 120, 9) + star(30, 126, 8),
  thinking:
    open(78, 5, -5) + open(122, 5, -5) + brow(64, 66, 90, 64) + brow(110, 56, 136, 62) +
    `<path d="M88 118 Q100 112 114 118" ${STROKE}/>`,
};

/** Markup inside the <svg> (viewBox 0 0 200 200). */
export function mascotInner(mood: MascotMood): string {
  return BODY + FACES[mood];
}

/** A complete standalone SVG document string. */
export function mascotSvg(mood: MascotMood = 'happy'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${mascotInner(mood)}</svg>`;
}
