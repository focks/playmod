/**
 * The width to give a block of `content` columns centered in `bodyColumns`
 * so the gaps on its left and right come out equal: one column wider when the
 * space left over is odd, since a cell cannot be split between the two sides.
 */
export const centeredWidth = (content: number, bodyColumns: number): number =>
  content + (Math.abs(bodyColumns - content) % 2)
