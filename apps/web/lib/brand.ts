export const MARK_VIEWBOX = 32;
export const MARK_CELL = 4;
export const MARK_TILE = "#1d2331";
export const MARK_LIT = "#7c93ff";
export const MARK_DIM = "#5d687d";

export type MarkCell = { x: number; y: number; width: number; lit: boolean };

const COLUMNS = [6, 14, 22];
const DIM_ROWS = [6, 22];
const LIT_ROW = { x: 6, y: 14, width: 20 };

export function markCells(): MarkCell[] {
  const dim = DIM_ROWS.flatMap((y) =>
    COLUMNS.map((x) => ({ x, y, width: MARK_CELL, lit: false }))
  );
  return [...dim, { ...LIT_ROW, lit: true }];
}

export function markSvg(size = 32): string {
  const cells = markCells()
    .map(
      (k) =>
        `<rect x="${k.x}" y="${k.y}" width="${k.width}" height="${MARK_CELL}" rx="1" fill="${k.lit ? MARK_LIT : MARK_DIM}"/>`
    )
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${MARK_VIEWBOX} ${MARK_VIEWBOX}">` +
    `<rect x="0" y="0" width="${MARK_VIEWBOX}" height="${MARK_VIEWBOX}" rx="8" fill="${MARK_TILE}"/>` +
    cells +
    `</svg>`
  );
}
