import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { iconsFit } from './button-icons';

// Remove is the secondary button, which has a 1 dp border on each side.
const labels = [
  { text: 'Add stock', hasBorder: false },
  { text: 'Remove', hasBorder: true },
];

/** Add stock and Remove side by side; the icons give way when the phone's font size leaves no room for them. */
export function AdjustButtons({ path }: { path: string }) {
  const [buttonWidth, setButtonWidth] = useState(0);
  const [labelWidths, setLabelWidths] = useState(() => labels.map(() => 0));
  const isMeasured = buttonWidth > 0 && labelWidths.every(Boolean);
  const showIcons =
    isMeasured &&
    iconsFit(
      buttonWidth,
      labels.map((label, index) => ({ width: labelWidths[index], hasBorder: label.hasBorder }))
    );
  function measureLabel(index: number, width: number) {
    setLabelWidths((current) =>
      current[index] === width ? current : current.map((old, at) => (at === index ? width : old))
    );
  }

  return (
    <View className='mt-2 flex-row gap-3 self-stretch'>
      <Button
        className='flex-1 gap-1.5 px-2'
        onLayout={(event) => setButtonWidth(event.nativeEvent.layout.width)}
        onPress={() => router.push(path + '/adjust')}
      >
        {showIcons && <Icon as={Plus} size={20} className='text-primary-foreground' />}
        <Text>{labels[0].text}</Text>
      </Button>
      <Button
        variant='secondary'
        className='flex-1 gap-1.5 px-2'
        onPress={() => router.push(path + '/adjust?mode=remove')}
      >
        {showIcons && <Icon as={Minus} size={20} />}
        <Text>{labels[1].text}</Text>
      </Button>
      {/* Natural label widths, read off screen; they change with the font size while the app runs. */}
      <View
        pointerEvents='none'
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
        className='absolute left-0 top-0 w-[2000px] flex-row opacity-0'
      >
        {labels.map((label, index) => (
          <Text
            key={label.text}
            className='font-label text-base'
            onLayout={(event) => measureLabel(index, event.nativeEvent.layout.width)}
          >
            {label.text}
          </Text>
        ))}
      </View>
    </View>
  );
}
