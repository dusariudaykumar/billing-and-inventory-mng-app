import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/ui/text';
import { money, splitPaise, wholeRupees } from '@/format';
import { cn } from '@/lib/utils';
import { useFontScale } from '@/ui/font-scale';

const heroText = 'text-[44px] leading-[56px]';
// The smallest size the amount may shrink to; the unseen copy is set at it.
const smallestText = 'text-[28px] leading-[36px]';
const smallestScale = 28 / 44;

function Paise({ paise, className }: { paise: string; className: string }) {
  return (
    <Text variant='title' className={cn('text-muted-foreground', className)}>
      {paise}
    </Text>
  );
}

/** A screen's main amount: rupees large, paise smaller and grey on the same baseline. Never abbreviated. */
export function HeroAmount({
  amount,
  className,
}: {
  amount: number;
  className?: string;
}) {
  const { width } = useWindowDimensions();
  const fontScale = useFontScale();
  const [hasRoomForPaise, setHasRoomForPaise] = useState(true);
  const { rupees, paise } = splitPaise(money(amount));
  const layoutKey = width + ' ' + fontScale;
  return (
    <View className='self-stretch'>
      {/* An unseen copy at the smallest size, which may wrap, tells whether the whole figure fits. */}
      <Text
        key={'probe ' + layoutKey}
        variant='title'
        aria-hidden
        importantForAccessibility='no-hide-descendants'
        onTextLayout={(event) =>
          setHasRoomForPaise(event.nativeEvent.lines.length <= 1)
        }
        className={cn('absolute inset-x-0 top-0 opacity-0', className, smallestText)}
      >
        {rupees}
        {!!paise && <Paise paise={paise} className='text-[17px]' />}
      </Text>
      <Text
        // A fresh view for each window size, so a shrink is measured again from the full size.
        key={'shown ' + layoutKey + ' ' + hasRoomForPaise}
        variant='title'
        accessibilityLabel={money(amount)}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={hasRoomForPaise ? smallestScale : undefined}
        className={cn(heroText, className)}
      >
        {hasRoomForPaise ? rupees : wholeRupees(amount)}
        {hasRoomForPaise && !!paise && <Paise paise={paise} className='text-[26px]' />}
      </Text>
    </View>
  );
}
