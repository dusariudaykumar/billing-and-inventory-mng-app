import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type View,
} from 'react-native';
import { scrollToReveal } from './keyboard-math';

type Measurable = Pick<React.ComponentRef<typeof View>, 'measureInWindow'>;

/**
 * For a full-screen form: scrolls a whole field (label, input and its error) above the keyboard.
 * Android itself only pans the input, so the error under it stays hidden.
 */
export function useRevealAboveKeyboard(
  scroll: RefObject<ScrollViewInstance | null>,
) {
  const [height, setHeight] = useState(0);
  const scrollY = useRef(0);
  const lastBox = useRef<Measurable | null>(null);
  function reveal(box?: Measurable | null) {
    if (box) lastBox.current = box;
    const target = box ?? lastBox.current;
    const keyboardTop = Keyboard.metrics()?.screenY;
    if (!target || keyboardTop === undefined) return;
    target.measureInWindow((_x, y, _width, boxHeight) => {
      const distance = scrollToReveal(y + boxHeight, keyboardTop);
      if (distance > 0)
        scroll.current?.scrollTo({ y: scrollY.current + distance });
    });
  }
  const revealLastField = useEffectEvent(() => reveal());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      setHeight(event.endCoordinates.height);
      // The keyboard can open after the field's own reveal ran, so check the last field again.
      setTimeout(revealLastField, 50);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return {
    height,
    reveal,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollY.current = event.nativeEvent.contentOffset.y;
    },
  };
}
