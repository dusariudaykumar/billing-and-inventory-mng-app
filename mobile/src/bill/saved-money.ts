import type { BillMode, Draft } from './draft';

type EditMode = Extract<BillMode, { kind: 'edit' }>;

export function keepsSavedLines(lines: Draft['lines'], mode: EditMode) {
  return (
    lines.length === mode.savedLineCount && lines.every((line) => line.saved)
  );
}

// An old bill's saved total may differ from its lines; the server keeps it while the lines and discount are as saved.
export function keepsSavedMoney(
  draft: Pick<Draft, 'lines' | 'discount'>,
  mode: BillMode
): mode is EditMode {
  return (
    mode.kind === 'edit' &&
    keepsSavedLines(draft.lines, mode) &&
    draft.discount === mode.savedDiscount
  );
}
