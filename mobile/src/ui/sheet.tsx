import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Keyboard, Modal, TextInput, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { PortalHost } from '@rn-primitives/portal';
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
import { ConfirmDialog } from './confirm-dialog';
import { motion } from './motion';

export const sheetPortal = 'sheet';
// gorhom's default handle: 24 dp above the content.
const sheetHandleHeight = 24;

type Measurable = Pick<React.ComponentRef<typeof View>, 'measureInWindow'>;

/** Scrolls the given box (a whole form field) or else the focused input above the footer. */
export const RevealFocusedInput = createContext<
  ((box?: Measurable | null) => void) | null
>(null);

/** The sheet's own close: a footer Cancel uses it, so typed changes ask "Discard changes?" as Back and Close do. */
const RequestSheetClose = createContext<(() => void) | null>(null);

export function useRequestSheetClose() {
  const requestClose = useContext(RequestSheetClose);
  if (!requestClose) throw new Error('useRequestSheetClose is used outside a Sheet.');
  return requestClose;
}

/** For a field built without FormField: keeps the whole box, message included, above the footer. */
export function SheetFieldBox({
  className,
  hasNews,
  children,
}: {
  className?: string;
  /** True while the box's last part shows a result the worker must read; it scrolls into view when it appears. */
  hasNews?: boolean;
  children: ReactNode;
}) {
  const reveal = useContext(RevealFocusedInput);
  const box = useRef<React.ComponentRef<typeof View>>(null);
  const revealLatest = useRef(reveal);
  useLayoutEffect(() => {
    revealLatest.current = reveal;
  });
  useEffect(() => {
    if (hasNews) revealLatest.current?.(box.current);
  }, [hasNews]);
  return (
    <View
      ref={box}
      className={className}
      onLayout={() => reveal?.(box.current)}
    >
      {children}
    </View>
  );
}

export function Sheet({
  title,
  open,
  onClose,
  busy,
  hasChanges,
  hasSwipeableRows,
  children,
  aboveFooter,
  footer,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  busy?: boolean;
  /** Typed changes not saved yet: swipe and tap outside do nothing, and Back or Close asks first. */
  hasChanges?: boolean;
  hasSwipeableRows?: boolean;
  children: ReactNode;
  aboveFooter?: ReactNode;
  footer?: ReactNode;
}) {
  const sheet = useRef<BottomSheet>(null);
  const scroll = useRef<BottomSheetScrollViewMethods>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const footerBox = useRef<React.ComponentRef<typeof View>>(null);
  const headerBox = useRef<React.ComponentRef<typeof View>>(null);
  const scrollY = useRef(0);
  const focusedField = useRef<Measurable | null>(null);
  const insets = useSafeAreaInsets();
  function reveal(box?: Measurable | null) {
    if (box) focusedField.current = box;
    // Android pans the focused field above the keyboard, not above the Save footer.
    const target: Measurable | null =
      box ??
      focusedField.current ??
      TextInput.State.currentlyFocusedInput() ??
      null;
    if (!target || !footerBox.current || !headerBox.current) return;
    target.measureInWindow((_x, inputY, _width, inputHeight) => {
      footerBox.current?.measureInWindow((_left, footerY) => {
        headerBox.current?.measureInWindow((_l, headerY, _w, headerHeight) => {
          // Never so far that the top of the field goes under the title; a field already under it comes back down.
          const roomAbove = inputY - (headerY + headerHeight + 8);
          const hiddenBelow = inputY + inputHeight + 16 - footerY;
          const move =
            roomAbove < 0
              ? roomAbove
              : Math.min(Math.max(hiddenBelow, 0), roomAbove);
          if (move !== 0)
            scroll.current?.scrollTo({
              y: Math.max(0, scrollY.current + move),
            });
        });
      });
    });
  }
  const keyboardHeight = useKeyboardHeight();
  const keyboardOpen = keyboardHeight > 0;
  const [screenHeight, setScreenHeight] = useState(0);
  const [formHeight, setFormHeight] = useState(0);
  // A sheet that fits above the keyboard rides up on it whole. Only a sheet too tall for that runs on
  // under the keyboard, and needs that much room below its last field to scroll it into view.
  const keyboardRoom =
    keyboardOpen &&
    sheetHandleHeight + formHeight + keyboardHeight > screenHeight - insets.top
      ? keyboardHeight
      : 0;
  const bottomPadding = footer ? 16 : insets.bottom + 20;
  const revealLatest = useRef(reveal);
  useLayoutEffect(() => {
    revealLatest.current = reveal;
  });
  // The footer finishes moving only after the keyboard animation, so measure the focused field again then.
  useEffect(() => {
    if (!keyboardOpen) return;
    const timer = setTimeout(() => revealLatest.current(), 300);
    return () => clearTimeout(timer);
  }, [keyboardOpen, keyboardHeight]);
  const background = useResolveClassNames('bg-card rounded-[28px]');
  const handle = useResolveClassNames('h-[5px] w-10 bg-input');
  const [askingDiscard, setAskingDiscard] = useState(false);
  function close() {
    if (busy) return;
    if (askingDiscard) setAskingDiscard(false);
    else if (hasChanges) setAskingDiscard(true);
    else sheet.current?.close();
  }

  if (!open) return null;
  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={close}
    >
      <RequestSheetClose.Provider value={close}>
      {/* The backdrop is dark in both themes; mounted last, this wins over the app's 'auto' after a theme switch. */}
      <StatusBar style='light' />
      <GestureHandlerRootView
        onLayout={(event) => setScreenHeight(event.nativeEvent.layout.height)}
      >
        <BottomSheet
          ref={sheet}
          onClose={onClose}
          // The sheet is as tall as its content, up to the full screen, so a short form keeps the bill in view.
          enableDynamicSizing
          topInset={insets.top}
          enablePanDownToClose={!busy && !hasChanges}
          // Wait for vertical movement so a slow left swipe reaches the row.
          activeOffsetY={hasSwipeableRows ? [-10, 10] : undefined}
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
                      onLayout={
                        aboveFooter
                          ? (event) => setFooterHeight(event.nativeEvent.layout.height)
                          : undefined
                      }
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
              pressBehavior={busy || hasChanges ? 'none' : 'close'}
            />
          )}
        >
          <BottomSheetScrollView
            ref={scroll}
            // The keyboard room is laid out only now, so the field can scroll above the footer.
            onContentSizeChange={(_width, height) => {
              setFormHeight(height - keyboardRoom);
              if (keyboardOpen) reveal();
            }}
            onScroll={(event) => {
              scrollY.current = event.nativeEvent.contentOffset.y;
            }}
            enableFooterMarginAdjustment={!!footer}
            keyboardShouldPersistTaps='handled'
            // Title and Close stay in view while a long form scrolls.
            stickyHeaderIndices={[0]}
            contentContainerClassName='gap-3 px-5'
            contentContainerStyle={{
              paddingBottom: bottomPadding + keyboardRoom,
            }}
          >
            <View
              ref={headerBox}
              className='bg-card flex-row items-center justify-between gap-2 pb-1'
            >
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
        {aboveFooter && footerHeight > 0 && (
          <View
            pointerEvents='box-none'
            className='absolute inset-x-0 top-0'
            style={{ bottom: footerHeight }}
          >
            {aboveFooter}
          </View>
        )}
        <ConfirmDialog
          open={askingDiscard}
          title='Discard changes?'
          action='Discard'
          destructive
          testID='confirm-discard'
          portalHost={sheetPortal}
          onConfirm={() => {
            setAskingDiscard(false);
            sheet.current?.close();
          }}
          onCancel={() => setAskingDiscard(false)}
        />
        <PortalHost name={sheetPortal} />
      </GestureHandlerRootView>
      </RequestSheetClose.Provider>
    </Modal>
  );
}

export function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) =>
      setHeight(event.endCoordinates.height),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}
