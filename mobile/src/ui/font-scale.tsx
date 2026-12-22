import { createContext, useContext, useState, type ReactNode } from 'react';
import { PixelRatio, View } from 'react-native';
import { Text } from '@/components/ui/text';

// Android 14 does not report a font size changed in Settings while the app runs (useWindowDimensions keeps
// the old fontScale), but text is laid out again at the new size; so the scale is read off a measured text.
const FontScale = createContext(PixelRatio.getFontScale());
const probe = '0000000000';

/** Measures body text with and without the phone's font size, once at the app root. */
export function FontScaleProvider({ children }: { children: ReactNode }) {
  const [plainWidth, setPlainWidth] = useState(0);
  const [scaledWidth, setScaledWidth] = useState(0);
  const scale =
    plainWidth > 0 && scaledWidth > 0
      ? Math.round((scaledWidth / plainWidth) * 100) / 100
      : PixelRatio.getFontScale();
  return (
    <FontScale.Provider value={scale}>
      {children}
      <View
        pointerEvents='none'
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
        className='absolute left-0 top-0 w-[2000px] flex-row opacity-0'
      >
        <Text
          allowFontScaling={false}
          onLayout={(event) => setPlainWidth(event.nativeEvent.layout.width)}
        >
          {probe}
        </Text>
        <Text onLayout={(event) => setScaledWidth(event.nativeEvent.layout.width)}>
          {probe}
        </Text>
      </View>
    </FontScale.Provider>
  );
}

/** The phone's font size as body text is drawn now, also after it changed while the app was open. */
export function useFontScale() {
  return useContext(FontScale);
}
