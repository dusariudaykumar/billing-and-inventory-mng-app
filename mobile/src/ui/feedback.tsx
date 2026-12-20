import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Button } from './controls';
import { color, motion, ui } from './theme';
import { conflict } from '@/data/api';

export function ErrorCard({
  error,
  retry,
}: {
  error: { message?: string };
  retry: () => void;
}) {
  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  }, [error]);
  return (
    <View
      style={[
        ui.row,
        { padding: 14, backgroundColor: color.rose, borderRadius: 16 },
      ]}
    >
      <Text
        accessibilityLiveRegion='polite'
        style={[ui.body, { flex: 1, color: color.red }]}
      >
        {error.message || 'The request failed. Please try again.'}
      </Text>
      {error.message !== conflict && (
        <Button
          label='Retry'
          variant='secondary'
          style={{ minHeight: 44 }}
          onPress={retry}
        />
      )}
    </View>
  );
}

export function EmptyState({
  message,
  label,
  onPress,
}: {
  message: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <View style={[ui.content, ui.card]}>
      <Text style={ui.body}>{message}</Text>
      <Button label={label} onPress={onPress} />
    </View>
  );
}

export function SkeletonRows({ count = 3 }: { count?: number }) {
  return (
    <View accessibilityLabel='Loading' style={ui.card}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={[ui.row, { padding: 14 }]}>
          <View style={ui.tile} />
          <View style={{ flex: 1, gap: 8 }}>
            <View
              style={{
                height: 14,
                width: '65%',
                borderRadius: 8,
                backgroundColor: color.line,
              }}
            />
            <View
              style={{
                height: 12,
                width: '40%',
                borderRadius: 8,
                backgroundColor: color.tile,
              }}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

type Notice = {
  message: string;
  action?: { label: string; onPress: () => void };
};
const Snackbar = createContext<(notice: Notice) => void>(() => {
  throw new Error('Mount SnackbarProvider first.');
});
export function useSnackbar() {
  return useContext(Snackbar);
}

export function SnackbarProvider({ children }: { children: ReactNode }) {
  const [notice, show] = useState<Notice>();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(() => show(undefined), 5000);
    return () => clearTimeout(timeout);
  }, [notice]);
  return (
    <Snackbar.Provider value={show}>
      {children}
      {notice && (
        <Animated.View
          entering={FadeIn.duration(motion.fade)}
          exiting={FadeOut.duration(motion.fade)}
          style={[
            ui.row,
            {
              position: 'absolute',
              bottom: insets.bottom + 164,
              left: 16,
              right: 16,
              paddingHorizontal: 16,
              backgroundColor: color.ink,
              borderRadius: 16,
              minHeight: 54,
              elevation: 8,
            },
          ]}
        >
          <Text
            accessibilityLiveRegion='polite'
            style={[ui.body, { color: color.white, flex: 1 }]}
          >
            {notice.message}
          </Text>
          <Pressable
            accessibilityRole='button'
            onPress={() => {
              show(undefined);
              notice.action?.onPress();
            }}
            style={{ paddingVertical: 14 }}
          >
            <Text style={[ui.label, { color: color.yellow }]}>
              {notice.action?.label ?? 'OK'}
            </Text>
          </Pressable>
        </Animated.View>
      )}
    </Snackbar.Provider>
  );
}
