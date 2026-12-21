/** The text of children made only of strings and numbers; undefined when any child is an element. */
export function plainText(children: unknown): string | undefined {
  if (children === null || children === undefined || typeof children === 'boolean') return '';
  if (typeof children === 'string' || typeof children === 'number') return String(children);
  if (!Array.isArray(children)) return undefined;
  const parts = children.map(plainText);
  return parts.every((part) => part !== undefined) ? parts.join('') : undefined;
}
