export const MARK_VIEWBOX = 32;
export const MARK_CELL = 7;
export const MARK_GAP = 3;
export const MARK_ROTATION = 45;
export const MARK_FROM = "#7c93ff";
export const MARK_TO = "#4a63d9";
export const MARK_INK = "#0e1116";

export type MarkCell = { x: number; y: number; size: number };

const SPAN = MARK_CELL * 2 + MARK_GAP;
const START = (MARK_VIEWBOX - SPAN) / 2;
const STEP = MARK_CELL + MARK_GAP;

export function markCells(): MarkCell[] {
  return [
    { x: START, y: START, size: MARK_CELL },
    { x: START + STEP, y: START, size: MARK_CELL },
    { x: START, y: START + STEP, size: MARK_CELL },
    { x: START + STEP, y: START + STEP, size: MARK_CELL }
  ];
}

export function markExtent(): { min: number; max: number } {
  const rad = (MARK_ROTATION * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const c = MARK_VIEWBOX / 2;
  let min = Infinity;
  let max = -Infinity;
  for (const cell of markCells()) {
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      const px = cell.x + dx * cell.size - c;
      const py = cell.y + dy * cell.size - c;
      const x = c + px * cos - py * sin;
      const y = c + px * sin + py * cos;
      min = Math.min(min, x, y);
      max = Math.max(max, x, y);
    }
  }
  return { min, max };
}

export function markGapPx(px: number): number {
  return (MARK_GAP * px) / MARK_VIEWBOX;
}

export function markCellPx(px: number): number {
  return (MARK_CELL * px) / MARK_VIEWBOX;
}

export function markSvg(size = 32): string {
  const c = MARK_VIEWBOX / 2;
  const cells = markCells()
    .map(
      (k) =>
        `<rect x="${k.x}" y="${k.y}" width="${k.size}" height="${k.size}" rx="1.5" fill="${MARK_INK}"/>`
    )
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${MARK_VIEWBOX} ${MARK_VIEWBOX}">` +
    `<defs><linearGradient id="sov-mark" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${MARK_FROM}"/><stop offset="1" stop-color="${MARK_TO}"/></linearGradient></defs>` +
    `<rect x="0" y="0" width="${MARK_VIEWBOX}" height="${MARK_VIEWBOX}" rx="8" fill="url(#sov-mark)"/>` +
    `<g transform="rotate(${MARK_ROTATION} ${c} ${c})">${cells}</g>` +
    `</svg>`
  );
}
