/** full: paise shown; rupees: paise dropped to fit; shrink: rupees scaled down as the last step. */
export type HeroFit = 'full' | 'rupees' | 'shrink';

export function nextHeroFit(fit: HeroFit, lineCount: number): HeroFit {
  if (lineCount <= 1) return fit;
  return fit === 'full' ? 'rupees' : 'shrink';
}
