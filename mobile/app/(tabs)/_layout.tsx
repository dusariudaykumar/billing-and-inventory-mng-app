import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import Box from 'lucide-react-native/icons/box';
import House from 'lucide-react-native/icons/house';
import ReceiptText from 'lucide-react-native/icons/receipt-text';
import Users from 'lucide-react-native/icons/users';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useDispatch } from 'react-redux';
import { api } from '@/data/api';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { motion } from '@/ui/motion';

const tabs = [
  { name: 'index', label: 'Home', icon: House },
  { name: 'bills', label: 'Bills', icon: ReceiptText },
  { name: 'stock', label: 'Stock', icon: Box },
  { name: 'customers', label: 'Customers', icon: Users },
];

function NavigationBar({
  state,
  insets,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const dispatch = useDispatch();
  const width = useWindowDimensions().width / tabs.length;
  const offset = (state.index + 0.5) * width - 32;
  const highlight = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: withTiming(offset, {
          duration: motion.slide,
          easing: Easing.bezier(0.34, 1.3, 0.64, 1),
        }),
      },
    ],
  }));
  return (
    <View
      role='tablist'
      className='border-border bg-card flex-row border-t'
      style={{ paddingBottom: insets.bottom }}
    >
      <Animated.View
        className='bg-yellow absolute top-2.5 h-8 w-16 rounded-2xl'
        style={highlight}
      />
      {state.routes.map((route, index) => {
        const active = index === state.index;
        const { icon: TabIcon, label } = tabs[index];
        const ink = active ? 'text-foreground' : 'text-muted-foreground';
        return (
          <Pressable
            key={route.key}
            accessibilityRole='tab'
            accessibilityState={{ selected: active }}
            className='flex-1 items-center gap-1 py-2.5'
            android_ripple={{ color: '#80808022' }}
            onPress={() => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!active && !event.defaultPrevented) {
                navigateToTab(route.key);
                dispatch(api.util.invalidateTags(['Offline']));
              }
            }}
          >
            <View className='h-8 justify-center'>
              <Icon
                as={TabIcon}
                size={23}
                className={active ? 'text-accent-foreground' : ink}
              />
            </View>
            {/* A quarter of the screen fits "Customers" up to font size 1.3, so larger sizes stop there. */}
            <Text
              variant='label'
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              className={cn('text-xs', ink)}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        transitionSpec: {
          animation: 'timing',
          config: { duration: motion.fade },
        },
      }}
      tabBar={(props) => <NavigationBar {...props} />}
    >
      {tabs.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} />
      ))}
    </Tabs>
  );
}
