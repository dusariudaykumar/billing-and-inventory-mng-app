import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import Box from 'lucide-react-native/icons/box';
import House from 'lucide-react-native/icons/house';
import ReceiptText from 'lucide-react-native/icons/receipt-text';
import Users from 'lucide-react-native/icons/users';
import * as Haptics from 'expo-haptics';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useDispatch } from 'react-redux';
import { api } from '@/data/api';
import { color, motion, ui } from '@/ui/theme';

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
      style={{
        backgroundColor: color.white,
        paddingBottom: insets.bottom,
        borderTopWidth: 1,
        borderTopColor: color.line,
        flexDirection: 'row',
      }}
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: 10,
            width: 64,
            height: 32,
            borderRadius: 16,
            backgroundColor: color.yellow,
          },
          highlight,
        ]}
      />
      {state.routes.map((route, index) => {
        const active = index === state.index;
        const { icon: Icon, label } = tabs[index];
        const ink = active ? color.ink : color.subtle;
        return (
          <Pressable
            key={route.key}
            accessibilityRole='tab'
            accessibilityState={{ selected: active }}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 10,
              gap: 4,
            }}
            android_ripple={{ color: '#10141811' }}
            onPress={() => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!active && !event.defaultPrevented) {
                navigateToTab(route.key);
                dispatch(api.util.invalidateTags(['Offline']));
                void Haptics.selectionAsync();
              }
            }}
          >
            <View style={{ height: 32, justifyContent: 'center' }}>
              <Icon color={ink} size={23} />
            </View>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[ui.label, { color: ink, fontSize: 12 }]}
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
