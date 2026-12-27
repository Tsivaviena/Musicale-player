/**
 * Pure immutable reordering utility for the playback queue ("Liste").
 */
export function reorderList<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  const len = items.length;
  if (len <= 1) return [...items];
  const from = Math.max(0, Math.min(len - 1, Math.trunc(fromIndex)));
  const to = Math.max(0, Math.min(len - 1, Math.trunc(toIndex)));
  if (from === to) return [...items];

  const next = items.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * Computes the target insertion index while dragging a row vertically across a list of uniform rows.
 */
export function computeDropIndex(
  fromIndex: number,
  deltaY: number,
  rowHeight: number,
  itemCount: number
): number {
  if (itemCount <= 1 || rowHeight <= 0) return Math.max(0, fromIndex);
  const steps = Math.round(deltaY / rowHeight);
  return Math.max(0, Math.min(itemCount - 1, fromIndex + steps));
}

/**
 * Computes visual vertical shift (px) for a non-dragged row so neighboring rows gracefully
 * slide out of the way to preview where the dragged item will land.
 */
export function computeDisplacedOffsetY(
  rowIndex: number,
  dragFromIndex: number | null,
  dragToIndex: number | null,
  rowHeight: number
): number {
  if (
    dragFromIndex === null ||
    dragToIndex === null ||
    dragFromIndex === dragToIndex ||
    rowIndex === dragFromIndex
  ) {
    return 0;
  }
  if (dragFromIndex < dragToIndex) {
    // Dragging downward: rows strictly in (from, to] shift UP by one row
    if (rowIndex > dragFromIndex && rowIndex <= dragToIndex) {
      return -rowHeight;
    }
  } else {
    // Dragging upward: rows strictly in [to, from) shift DOWN by one row
    if (rowIndex >= dragToIndex && rowIndex < dragFromIndex) {
      return rowHeight;
    }
  }
  return 0;
}
