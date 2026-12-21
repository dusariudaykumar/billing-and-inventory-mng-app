import '../global.css';
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { Appearance, AppState, LogBox } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { PortalHost } from '@rn-primitives/portal';
import { Uniwind, useResolveClassNames } from 'uniwind';
import { DataProvider } from '@/data/provider';
import { useSession } from '@/data/session';
import { stackToaster, Toaster } from '@/ui/toaster';

// @gorhom/bottom-sheet passes web-only hook dependencies; the debug banner then covers the tab bar and sheet footers.
LogBox.ignoreLogs(['Dependencies should only be used on the web']);

// A theme switch while the app is closed with Back sends no change event, and React Native keeps the old scheme
// cached; setting 'auto' reads the phone's scheme again, and Uniwind then takes it.
function useThemeFollowsPhoneOnReturn() {
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      Appearance.setColorScheme('auto');
      Uniwind.setTheme('system');
    });
    return () => listener.remove();
  }, []);
}

export default function RootLayout() {
  useThemeFollowsPhoneOnReturn();
  const session = useSession();
  const reduceMotion = useReducedMotion();
  const screen = useResolveClassNames('bg-background');
  const transparent = useResolveClassNames('bg-transparent');
  const sheetRoute = {
    presentation: 'transparentModal',
    animation: 'none',
    contentStyle: transparent,
  } as const;
  return (
    <GestureHandlerRootView className='flex-1'>
      <StatusBar style='auto' />
      <DataProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: reduceMotion ? 'fade' : 'slide_from_right',
            contentStyle: screen,
          }}
        >
          <Stack.Protected guard={!!session?.store}>
            <Stack.Screen name='(tabs)' />
            <Stack.Screen name='bills/[id]' />
            <Stack.Screen name='more' />
            <Stack.Screen name='guide' />
            <Stack.Screen name='stores' />
            <Stack.Screen name='bill/new' />
            <Stack.Screen
              name='bill/saved'
              options={{ gestureEnabled: false }}
            />
            <Stack.Screen name='bills/[id]/edit' />
            <Stack.Screen name='bills/[id]/pay' />
            <Stack.Screen name='bills/[id]/send' />
            <Stack.Screen name='stock/[id]/index' />
            <Stack.Screen name='stock/[id]/adjust' options={sheetRoute} />
            <Stack.Screen name='stock/[id]/edit' options={sheetRoute} />
            <Stack.Screen name='customers/[id]/index' />
            <Stack.Screen name='suppliers' />
          </Stack.Protected>
          <Stack.Protected guard={!!session && !session.store}>
            <Stack.Screen name='pick-store' />
          </Stack.Protected>
          <Stack.Protected guard={!session}>
            <Stack.Screen name='sign-in' />
          </Stack.Protected>
        </Stack>
        <Toaster />
        <Toaster id={stackToaster} />
        <PortalHost />
      </DataProvider>
    </GestureHandlerRootView>
  );
}
