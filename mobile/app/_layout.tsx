import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useReducedMotion } from 'react-native-reanimated';
import { DataProvider } from '@/data/provider';
import { useSession } from '@/data/session';
import { SnackbarProvider } from '@/ui/feedback';
import { color } from '@/ui/theme';

export default function RootLayout() {
  const session = useSession();
  const reduceMotion = useReducedMotion();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style='dark' />
      <DataProvider>
        <SnackbarProvider>
          <Stack
            screenOptions={{
              headerShown: false,
              animation: reduceMotion ? 'fade' : 'slide_from_right',
              contentStyle: { backgroundColor: color.paper },
            }}
          >
            <Stack.Protected guard={!!session?.store}>
              <Stack.Screen name='(tabs)' />
              <Stack.Screen name='more' />
              <Stack.Screen name='guide' />
              <Stack.Screen name='stores' />
              <Stack.Screen name='stock/[id]/index' />
              <Stack.Screen
                name='stock/[id]/adjust'
                options={{
                  presentation: 'transparentModal',
                  animation: 'none',
                  contentStyle: { backgroundColor: 'transparent' },
                }}
              />
              <Stack.Screen
                name='stock/[id]/edit'
                options={{
                  presentation: 'transparentModal',
                  animation: 'none',
                  contentStyle: { backgroundColor: 'transparent' },
                }}
              />
            </Stack.Protected>
            <Stack.Protected guard={!!session && !session.store}>
              <Stack.Screen name='pick-store' />
            </Stack.Protected>
            <Stack.Protected guard={!session}>
              <Stack.Screen name='sign-in' />
            </Stack.Protected>
          </Stack>
        </SnackbarProvider>
      </DataProvider>
    </GestureHandlerRootView>
  );
}
