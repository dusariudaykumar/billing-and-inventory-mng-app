import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Modal, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetFooter,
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
  footer,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  busy?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const sheet = useRef<BottomSheet>(null);
  const insets = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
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
          android_keyboardInputMode='adjustPan'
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
          footerComponent={
            footer
              ? (props) => (
                  <BottomSheetFooter
                    {...props}
                    style={{
                      paddingHorizontal: 20,
                      paddingTop: 12,
                      // The open keyboard already covers the navigation bar.
                      paddingBottom: (keyboardOpen ? 0 : insets.bottom) + 12,
                      borderTopWidth: 1,
                      borderTopColor: color.line,
                      backgroundColor: color.white,
                    }}
                  >
                    {footer}
                  </BottomSheetFooter>
                )
              : undefined
          }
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
            enableFooterMarginAdjustment={!!footer}
            keyboardShouldPersistTaps='handled'
            contentContainerStyle={[
              ui.content,
              {
                flexGrow: 1,
                paddingTop: 0,
                gap: 12,
                paddingBottom: footer ? 16 : insets.bottom + 20,
              },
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

function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return open;
}
