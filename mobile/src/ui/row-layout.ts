/** inline: everything on its lines; noLeading: the icon or initials give way; stacked: the aside moves under the title. */
export type RowLayout = 'inline' | 'noLeading' | 'stacked';

// About 12 letters of a label at font scale 1, the least a name may keep before the row changes shape.
const titleWidthAtScale1 = 110;
const gap = 12;

export function minTitleWidth(fontScale: number) {
  return titleWidthAtScale1 * fontScale;
}

export function rowLayout({
  width,
  leadingWidth,
  asideWidth,
  minTitle,
}: {
  width: number;
  leadingWidth: number;
  asideWidth: number;
  minTitle: number;
}): RowLayout {
  if (!width) return 'inline';
  const besideAside = width - (asideWidth ? asideWidth + gap : 0);
  const withLeading = besideAside - (leadingWidth ? leadingWidth + gap : 0);
  if (withLeading >= minTitle) return 'inline';
  if (besideAside >= minTitle) return 'noLeading';
  return 'stacked';
}
