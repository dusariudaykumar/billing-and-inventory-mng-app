import type { ReactNode } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Trash2 from 'lucide-react-native/icons/trash-2';
import { Icon } from '@/components/ui/icon';
import { motion } from '@/ui/motion';
import { useStableCallback } from './parts';

export function SwipeToRemove({
  children,
  onRemove,
}: {
  children: ReactNode;
  onRemove: () => void;
}) {
  const remove = useStableCallback(onRemove);
  const width = useSharedValue(0);
  const offset = useSharedValue(0);
  const swipe = usePanGesture({
    // Once scrolling starts, sideways drift must never take the gesture away from the list.
    activeOffsetX: [-14, 14],
    failOffsetY: [-8, 8],
    onUpdate: (event) => {
      'worklet';
      offset.value = Math.min(0, event.translationX / 1.5);
    },
    onDeactivate: (event) => {
      'worklet';
      const shouldRemove =
        !event.canceled &&
        event.translationX / 1.5 <= -80 &&
        -event.translationX > Math.abs(event.translationY);
      offset.value = withTiming(
        shouldRemove ? -width.value : 0,
        { duration: motion.fade },
        (finished) => {
          if (finished && shouldRemove) scheduleOnRN(remove);
        }
      );
    },
  });
  const slide = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));

  return (
    <GestureDetector gesture={swipe}>
      <View onLayout={(event) => (width.value = event.nativeEvent.layout.width)}>
        <View
          accessibilityLabel='Swipe to remove'
          className='bg-destructive absolute inset-0 items-end justify-center px-6'
        >
          <Icon as={Trash2} size={22} className='text-destructive-foreground' />
        </View>
        <Animated.View style={slide}>{children}</Animated.View>
      </View>
    </GestureDetector>
  );
}
