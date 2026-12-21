import {
  createContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Keyboard, Modal, TextInput, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetScrollView,
  type BottomSheetScrollViewMethods,
} from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Easing } from 'react-native-reanimated';
import { useResolveClassNames } from 'uniwind';
import X from 'lucide-react-native/icons/x';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { motion } from './motion';

export const RevealFocusedInput = createContext<(() => void) | null>(null);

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
  const scroll = useRef<BottomSheetScrollViewMethods>(null);
  const footerBox = useRef<React.ComponentRef<typeof View>>(null);
  const scrollY = useRef(0);
  const insets = useSafeAreaInsets();
  function reveal() {
    // Android pans the focused field above the keyboard, not above the Save footer.
    const input = TextInput.State.currentlyFocusedInput();
    if (!input || !footerBox.current) return;
    input.measureInWindow((_x, inputY, _width, inputHeight) => {
      footerBox.current?.measureInWindow((_left, footerY) => {
        const hidden = inputY + inputHeight + 16 - footerY;
        if (hidden > 0) {
          scroll.current?.scrollTo({ y: scrollY.current + hidden });
        }
      });
    });
  }
  const keyboardOpen = useKeyboardOpen(reveal);
  const background = useResolveClassNames('bg-card rounded-[28px]');
  const handle = useResolveClassNames('h-[5px] w-10 bg-input');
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
          snapPoints={['100%']}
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
          backgroundStyle={background}
          handleIndicatorStyle={handle}
          footerComponent={
            footer
              ? (props) => (
                  <BottomSheetFooter {...props}>
                    <View
                      ref={footerBox}
                      className='border-border bg-card border-t px-5 pt-3'
                      // The open keyboard already covers the navigation bar.
                      style={{
                        paddingBottom: (keyboardOpen ? 0 : insets.bottom) + 12,
                      }}
                    >
                      {footer}
                    </View>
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
            ref={scroll}
            onScroll={(event) => {
              scrollY.current = event.nativeEvent.contentOffset.y;
            }}
            enableFooterMarginAdjustment={!!footer}
            keyboardShouldPersistTaps='handled'
            contentContainerClassName='grow gap-3 px-5'
            contentContainerStyle={{
              paddingBottom: footer ? 16 : insets.bottom + 20,
            }}
          >
            <View className='flex-row items-center justify-between gap-2'>
              <Text variant='heading' className='min-w-0 shrink'>
                {title}
              </Text>
              {!busy && (
                <Button
                  size='icon'
                  variant='outline'
                  accessibilityLabel='Close'
                  onPress={close}
                >
                  <Icon as={X} size={22} />
                </Button>
              )}
            </View>
            <RevealFocusedInput.Provider value={reveal}>
              {children}
            </RevealFocusedInput.Provider>
          </BottomSheetScrollView>
        </BottomSheet>
      </GestureHandlerRootView>
    </Modal>
  );
}

function useKeyboardOpen(onShown: () => void) {
  const [open, setOpen] = useState(false);
  const shown = useEffectEvent(onShown);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => {
      setOpen(true);
      setTimeout(shown, 50);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return open;
}
