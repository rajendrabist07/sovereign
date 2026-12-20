export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const SAFE_X = 80;
export const SAFE_Y = 64;
export const MAX_TITLE_SIZE = 80;
export const MIN_TITLE_SIZE = 40;
export const MAX_TITLE_LINES = 2;

const SIZE_STEP = 2;
const AVG_CHAR_EM = 0.58;
const LINE_WIDTH = OG_WIDTH - SAFE_X * 2;

export type TitleFit = { size: number; lines: number; fits: boolean };

function wrap(title: string, maxChars: number): { lines: number; tooLongWord: boolean } {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { lines: 0, tooLongWord: false };
  let lines = 1;
  let used = 0;
  let tooLongWord = false;
  for (const word of words) {
    if (word.length > maxChars) tooLongWord = true;
    if (used === 0) {
      used = word.length;
    } else if (used + 1 + word.length <= maxChars) {
      used += 1 + word.length;
    } else {
      lines += 1;
      used = word.length;
    }
  }
  return { lines, tooLongWord };
}

export function fitTitleSize(title: string): TitleFit {
  for (let size = MAX_TITLE_SIZE; size >= MIN_TITLE_SIZE; size -= SIZE_STEP) {
    const maxChars = Math.floor(LINE_WIDTH / (size * AVG_CHAR_EM));
    const { lines, tooLongWord } = wrap(title, maxChars);
    if (!tooLongWord && lines <= MAX_TITLE_LINES) return { size, lines, fits: true };
  }
  const maxChars = Math.floor(LINE_WIDTH / (MIN_TITLE_SIZE * AVG_CHAR_EM));
  return { size: MIN_TITLE_SIZE, lines: wrap(title, maxChars).lines, fits: false };
}
