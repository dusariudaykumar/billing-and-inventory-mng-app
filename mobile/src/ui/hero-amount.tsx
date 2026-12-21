import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/ui/text';
import { money, splitPaise } from '@/format';
import { cn } from '@/lib/utils';
import { nextHeroFit, type HeroFit } from './hero-fit';

const heroText = 'text-[44px] leading-[56px]';

/** A screen's main amount: rupees large, paise smaller and grey on the same baseline. Never abbreviated. */
export function HeroAmount({
  amount,
  className,
}: {
  amount: number;
  className?: string;
}) {
  const [fit, setFit] = useState<HeroFit>('full');
  const [fittedFor, setFittedFor] = useState({ amount, width: 0 });
  if (amount !== fittedFor.amount) {
    setFittedFor({ amount, width: fittedFor.width });
    setFit('full');
  }
  const { rupees, paise } = splitPaise(money(amount));
  const amountText = (
    <>
      {rupees}
      {fit === 'full' && !!paise && (
        <Text variant='title' className='text-muted-foreground text-[26px]'>
          {paise}
        </Text>
      )}
    </>
  );
  return (
    // The box, not the text, is measured: the text narrows when the paise go, which must not restart the fit.
    <View
      className='self-stretch'
      onLayout={(event) => {
        const width = Math.round(event.nativeEvent.layout.width);
        if (width === fittedFor.width) return;
        setFittedFor({ amount, width });
        // The first measure only records the width; the text's own layout already chose the fit.
        if (fittedFor.width) setFit('full');
      }}
    >
      {/* An unseen copy that may wrap tells whether the current form fits; the shown amount never wraps. */}
      <Text
        variant='title'
        aria-hidden
        importantForAccessibility='no-hide-descendants'
        onTextLayout={(event) =>
          setFit(nextHeroFit(fit, event.nativeEvent.lines.length))
        }
        className={cn('absolute inset-x-0 top-0 opacity-0', heroText, className)}
      >
        {amountText}
      </Text>
      <Text
        variant='title'
        accessibilityLabel={money(amount)}
        numberOfLines={1}
        adjustsFontSizeToFit={fit === 'shrink'}
        className={cn(heroText, className)}
      >
        {amountText}
      </Text>
    </View>
  );
}
