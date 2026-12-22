import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  View,
  useWindowDimensions,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ScopedTheme } from 'uniwind';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import LockKeyhole from 'lucide-react-native/icons/lock-keyhole';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { api } from '@/data/api';
import { expiredEmail, signIn } from '@/data/session';
import { invalidEmail, isEmailAddress } from '@/forms/contact-form';
import { ErrorCard } from '@/ui/feedback';
import { FormField } from '@/ui/form-field';
import { RevealFocusedInput } from '@/ui/sheet';
import { useRevealAboveKeyboard } from '@/ui/keyboard';

const schema = z.object({
  email: z.string().trim().refine(isEmailAddress, invalidEmail),
  password: z.string().min(1),
});
type SignInForm = z.output<typeof schema>;

export default function SignIn() {
  const previousEmail = expiredEmail();
  const form = useForm<SignInForm>({
    resolver: zodResolver(schema),
    defaultValues: { email: previousEmail ?? '', password: '' },
  });
  const [email, password] = useWatch({
    control: form.control,
    name: ['email', 'password'],
  });
  const submitting = useRef(false);
  const [visible, setVisible] = useState(false);
  const [login, loginState] = api.useLoginMutation();
  const { isLoading, error } = loginState;
  const clearError = useEffectEvent(() => {
    loginState.reset();
  });
  useEffect(() => clearError(), [email, password]);
  const disabled = !email.trim() || !password;
  const insets = useSafeAreaInsets();
  const compact = useWindowDimensions().height < 740;
  const scroll = useRef<ScrollViewInstance>(null);
  const keyboard = useRevealAboveKeyboard(scroll);
  const passwordAndSubmit = useRef<React.ComponentRef<typeof View>>(null);
  // While the password is typed, Sign in stays above the keyboard with it.
  const revealPasswordAndSubmit = () => keyboard.reveal(passwordAndSubmit.current);
  // On short phones the error card pushes the submit button below the screen edge.
  useEffect(() => {
    if (error) scroll.current?.scrollToEnd();
  }, [error]);

  async function submitValues(values: SignInForm) {
    if (submitting.current) return;
    submitting.current = true;
    try {
      const result = await login({
        email: values.email,
        password: values.password,
      });
      if (result.data) signIn(result.data);
    } finally {
      submitting.current = false;
    }
  }
  function submit() {
    Keyboard.dismiss();
    if (disabled) return;
    void form.handleSubmit(submitValues)();
  }
  return (
    <View
      className='bg-background flex-1'
      style={{ paddingBottom: insets.bottom }}
    >
      {/* The yellow header stays light in both themes, so the clock needs dark icons. */}
      <StatusBar style='dark' />
      {/* The status bar area stays yellow, so scrolled content never runs under the clock. */}
      <View className='bg-yellow' style={{ height: insets.top }} />
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps='handled'
        className='flex-1'
        contentContainerClassName='grow'
        onScroll={keyboard.onScroll}
        contentContainerStyle={{ paddingBottom: 20 + keyboard.height }}
      >
        <ScopedTheme theme='light'>
          <View
            className={cn(
              'bg-yellow overflow-hidden p-6',
              compact ? 'pt-4 pb-[18px]' : 'pt-9 pb-11',
            )}
          >
            <View className='absolute -right-[60px] top-10 size-60 items-center justify-center rounded-full border-[34px] border-foreground/7'>
              <View className='size-[60px] rounded-full bg-foreground/7' />
            </View>
            <View
              className={cn(
                'border-foreground/16 items-center justify-center border',
                compact
                  ? 'size-[46px] rounded-[14px]'
                  : 'size-[72px] rounded-[20px]',
              )}
            >
              <Image
                source={require('../assets/mark.png')}
                resizeMode='contain'
                className={compact ? 'size-[34px]' : 'size-[54px]'}
              />
            </View>
            <Text
              variant='title'
              className={cn(
                'text-[36px] leading-[53px]',
                compact ? 'mt-2.5' : 'mt-6',
              )}
            >
              SRD Billing
            </Text>
            <Text
              textBreakStrategy='balanced'
              className={cn(
                'mt-2 text-yellow-foreground',
                compact ? 'text-sm' : 'max-w-[260px] text-[17px]',
              )}
            >
              Bills, stock and dues for every SRD{'\u00A0'}store.
            </Text>
          </View>
        </ScopedTheme>
        <RevealFocusedInput.Provider value={keyboard.reveal}>
          <View
            className={cn('grow p-5', compact ? 'gap-3 pt-3' : 'gap-4 pt-7')}
          >
            {previousEmail && (
              <Text accessibilityLiveRegion='polite'>
                Please sign in again. For safety you are signed out every 7
                days.
              </Text>
            )}
            <FormField
              control={form.control}
              name='email'
              label='Email'
              autoComplete='email'
              autoCapitalize='none'
              keyboardType='email-address'
              autoCorrect={false}
              returnKeyType='next'
              submitBehavior='submit'
              onSubmitEditing={() => form.setFocus('password')}
            />
            <RevealFocusedInput.Provider value={revealPasswordAndSubmit}>
            <View ref={passwordAndSubmit} className={compact ? 'gap-3' : 'gap-4'}>
            <FormField
              control={form.control}
              name='password'
              label='Password'
              autoCapitalize='none'
              autoComplete='current-password'
              returnKeyType='done'
              onSubmitEditing={submit}
              secureTextEntry={!visible}
              suffix={
                <Pressable
                  accessibilityRole='button'
                  accessibilityLabel={
                    visible ? 'Hide password' : 'Show password'
                  }
                  onPress={() => setVisible(!visible)}
                  className='-mr-2 min-h-12 min-w-12 items-center justify-center px-2'
                >
                  <Text variant='label'>{visible ? 'Hide' : 'Show'}</Text>
                </Pressable>
              }
            />
            {/* No Retry: Sign in under it sends the same request. */}
            {error && <ErrorCard error={error} />}
            <Button disabled={disabled} busy={isLoading} onPress={submit}>
              <Text>Sign in</Text>
            </Button>
            </View>
            </RevealFocusedInput.Provider>
            <Text
              variant='hint'
              textBreakStrategy='balanced'
              className='text-center'
            >
              Forgot password? Ask the owner to reset it.
            </Text>
          </View>
        </RevealFocusedInput.Provider>
        <View className='flex-row items-center justify-center gap-1.5 px-5'>
          <Icon as={LockKeyhole} size={16} className='text-muted-foreground' />
          <Text variant='hint' textBreakStrategy='balanced' className='shrink text-[13px]'>
            You stay signed in on this phone for 7 days.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
