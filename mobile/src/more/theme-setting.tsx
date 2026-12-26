import { useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Uniwind } from 'uniwind';
import type { LucideIcon } from 'lucide-react-native';
import Moon from 'lucide-react-native/icons/moon';
import Smartphone from 'lucide-react-native/icons/smartphone';
import Sun from 'lucide-react-native/icons/sun';
import SunMoon from 'lucide-react-native/icons/sun-moon';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import {
  ToggleGroup,
  ToggleGroupIcon,
  ToggleGroupItem,
} from '@/components/ui/toggle-group';
import { device } from '@/data/device';
import { cn } from '@/lib/utils';
import { Tile } from '@/ui/list';
import {
  isThemeChoice,
  readThemeChoice,
  saveThemeChoice,
  themeChoices,
  type ThemeChoice,
} from '@/ui/theme-choice';

const themeOptions: Record<ThemeChoice, { label: string; icon: LucideIcon }> = {
  system: { label: 'System', icon: Smartphone },
  light: { label: 'Light', icon: Sun },
  dark: { label: 'Dark', icon: Moon },
};

export function ThemeSetting() {
  const [theme, setTheme] = useState(() => readThemeChoice(device));
  return (
    // At large text the icons move under the title.
    <View className='flex-row flex-wrap items-center justify-between gap-x-2 gap-y-2 px-4 py-3'>
      <View className='flex-row items-center gap-3'>
        <Tile>
          <Icon as={SunMoon} className='text-body' />
        </Tile>
        <Text variant='label'>Theme</Text>
      </View>
      <ToggleGroup
        type='single'
        value={theme}
        onValueChange={(next) => {
          // Tapping the selected part again sends no value; the choice stays.
          if (!isThemeChoice(next)) return;
          saveThemeChoice(device, next);
          setTheme(next);
          Uniwind.setTheme(next);
          void Haptics.selectionAsync();
        }}
        className='bg-muted rounded-2xl p-1'
      >
        {themeChoices.map((choice) => (
          <ToggleGroupItem
            key={choice}
            value={choice}
            accessibilityLabel={themeOptions[choice].label}
            className={cn(
              'size-12 rounded-xl border-0 px-0',
              theme !== choice && 'bg-transparent',
            )}
          >
            <ToggleGroupIcon as={themeOptions[choice].icon} className='size-[22px]' />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </View>
  );
}
