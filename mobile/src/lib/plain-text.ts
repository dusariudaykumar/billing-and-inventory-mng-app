/** The text of children made only of strings and numbers; undefined when any child is an element. */
export function plainText(children: unknown): string | undefined {
  if (children === null || children === undefined || typeof children === 'boolean') return '';
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (!Array.isArray(children)) return undefined;
  const parts = children.map(plainText);
  return parts.every((part) => part !== undefined) ? parts.join('') : undefined;
}

/** What a screen reader gets: the full text of a cut line, without hidden line-break marks; undefined when the shown text reads right. */
export function spokenText(children: unknown, isCut: boolean, lineBreakMark: string) {
  const text = plainText(children);
  if (!text || (!isCut && !text.includes(lineBreakMark))) return undefined;
  return text.replaceAll(lineBreakMark, '');
}
