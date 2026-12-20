import { useEffect, useRef, type ReactNode } from 'react';
import { BackHandler, Text, View } from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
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
  const sheet = useRef<BottomSheetModal>(null);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (open) sheet.current?.present();
    else sheet.current?.dismiss();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) sheet.current?.dismiss();
      return true;
    });
    return () => back.remove();
  }, [open, busy]);

  return (
    <BottomSheetModal
      ref={sheet}
      onDismiss={onClose}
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
          {!busy && (
            <IconButton
              label='Close'
              icon={X}
              onPress={() => sheet.current?.dismiss()}
            />
          )}
        </View>
        {children}
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}
