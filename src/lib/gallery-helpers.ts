export function getGalleryColumnCount(containerWidth: number): number {
  if (containerWidth >= 1180) return 4;
  if (containerWidth >= 860) return 3;
  if (containerWidth >= 540) return 2;
  return 1;
}

export function computeRowIndexForItem(
  oneBasedIndex: number,
  columns: number
): number {
  const safeCol = Math.max(1, columns);
  const zeroBased = Math.max(0, oneBasedIndex - 1);
  return Math.floor(zeroBased / safeCol);
}

/**
 * Computes quick 1-based milestone jump targets (e.g., #1, #50, #100 ... #400)
 * so large 400+ media pins remain effortless to navigate.
 */
export function buildJumpMilestones(totalItems: number): number[] {
  if (totalItems <= 16) return [];

  const step = totalItems >= 200 ? 50 : totalItems >= 60 ? 25 : 10;
  const marks: number[] = [1];
  for (let n = step; n < totalItems; n += step) {
    marks.push(n);
  }
  if (marks[marks.length - 1] !== totalItems) {
    marks.push(totalItems);
  }
  return marks;
}
