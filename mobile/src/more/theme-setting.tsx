import { useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Uniwind } from 'uniwind';
import SunMoon from 'lucide-react-native/icons/sun-moon';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { device } from '@/data/device';
import { cn } from '@/lib/utils';
import { ListRow, Tile } from '@/ui/list';
import {
  isThemeChoice,
  readThemeChoice,
  saveThemeChoice,
  themeChoices,
  type ThemeChoice,
} from '@/ui/theme-choice';

const themeLabels: Record<ThemeChoice, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

export function ThemeSetting() {
  const [theme, setTheme] = useState(() => readThemeChoice(device));
  return (
    <>
      <ListRow
        title='Theme'
        leading={
          <Tile>
            <Icon as={SunMoon} className='text-body' />
          </Tile>
        }
      />
      <View className='px-4 pb-4'>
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
          className='bg-muted gap-1 rounded-2xl p-1'
        >
          {themeChoices.map((choice) => (
            <ToggleGroupItem
              key={choice}
              value={choice}
              accessibilityLabel={themeLabels[choice]}
              className={cn(
                'min-h-12 flex-1 rounded-xl border-0 px-1',
                theme !== choice && 'bg-transparent',
              )}
            >
              <Text numberOfLines={1} className='text-[17px]'>
                {themeLabels[choice]}
              </Text>
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </View>
    </>
  );
}
