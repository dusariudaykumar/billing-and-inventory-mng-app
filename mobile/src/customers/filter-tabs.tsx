import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import type { DueFilter } from '@/data/types';
import { color, motion, ui } from '@/ui/theme';

const filters: DueFilter[] = ['due', 'all'];

export function FilterTabs({
  filter,
  counts,
  onChange,
}: {
  filter: DueFilter;
  counts?: { owing: number; all: number };
  onChange: (filter: DueFilter) => void;
}) {
  const [width, setWidth] = useState(0);
  const half = (width - 8) / 2;
  const highlight = useAnimatedStyle(() => ({
    width: half,
    transform: [
      {
        translateX: withTiming(filter === 'due' ? 0 : half, {
          duration: motion.slide,
          easing: Easing.bezier(0.34, 1.3, 0.64, 1),
        }),
      },
    ],
  }));
  const labels = {
    due: 'Owe money' + (counts ? ' · ' + counts.owing : ''),
    all: 'All' + (counts ? ' · ' + counts.all : ''),
  };
  return (
    <View
      role='tablist'
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={{
        flexDirection: 'row',
        padding: 4,
        borderRadius: 16,
        backgroundColor: color.line,
      }}
    >
      {width > 0 && (
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: 4,
              bottom: 4,
              left: 4,
              borderRadius: 12,
              backgroundColor: color.white,
              elevation: 1,
            },
            highlight,
          ]}
        />
      )}
      {filters.map((item) => {
        const active = item === filter;
        return (
          <Pressable
            key={item}
            accessibilityRole='tab'
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (active) return;
              void Haptics.selectionAsync();
              onChange(item);
            }}
            style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                ui.label,
                {
                  textAlign: 'center',
                  fontSize: 15,
                  color: active ? color.ink : color.text,
                },
              ]}
            >
              {labels[item]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
