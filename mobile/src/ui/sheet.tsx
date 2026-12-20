import { useRef, type ReactNode } from 'react';
import { Modal, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Easing } from 'react-native-reanimated';
import X from 'lucide-react-native/icons/x';
import { IconButton } from './controls';
import { color, motion, ui } from './theme';

export function Sheet({
  title,
  open,
  onClose,
  busy,
  children,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  busy?: boolean;
  children: ReactNode;
}) {
  const sheet = useRef<BottomSheet>(null);
  const insets = useSafeAreaInsets();
  function close() {
    if (!busy) sheet.current?.close();
  }

  if (!open) return null;
  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      <GestureHandlerRootView>
        <BottomSheet
          ref={sheet}
          onClose={onClose}
          snapPoints={['92%']}
          enableDynamicSizing={false}
          topInset={insets.top}
          enablePanDownToClose={!busy}
          keyboardBehavior='interactive'
          android_keyboardInputMode='adjustResize'
          keyboardBlurBehavior='restore'
          animationConfigs={{
            duration: motion.slide,
            easing: Easing.bezier(0.32, 1.15, 0.5, 1),
          }}
          backgroundStyle={{ borderRadius: 28 }}
          handleIndicatorStyle={{
            width: 40,
            height: 5,
            backgroundColor: color.border,
          }}
          backdropComponent={(props) => (
            <BottomSheetBackdrop
              {...props}
              appearsOnIndex={0}
              disappearsOnIndex={-1}
              pressBehavior={busy ? 'none' : 'close'}
            />
          )}
        >
          <BottomSheetScrollView
            keyboardShouldPersistTaps='handled'
            contentContainerStyle={[
              ui.content,
              { flexGrow: 1, paddingTop: 0, paddingBottom: insets.bottom + 20 },
            ]}
          >
            <View style={ui.spread}>
              <Text style={ui.heading}>{title}</Text>
              {!busy && <IconButton label='Close' icon={X} onPress={close} />}
            </View>
            {children}
          </BottomSheetScrollView>
        </BottomSheet>
      </GestureHandlerRootView>
    </Modal>
  );
}
