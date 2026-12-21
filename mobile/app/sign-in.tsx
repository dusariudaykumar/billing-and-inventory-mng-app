import { useEffect, useRef, useState } from 'react';
import {
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  View,
  useWindowDimensions,
} from 'react-native';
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
import { ErrorCard } from '@/ui/feedback';
import { FormField } from '@/ui/form-field';

const schema = z.object({
  name: z.string().trim(),
  email: z.string().trim().min(1),
  password: z.string().min(1),
});
type SignInForm = z.infer<typeof schema>;

export default function SignIn() {
  const previousEmail = expiredEmail();
  const form = useForm<SignInForm>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: previousEmail ?? '', password: '' },
  });
  const [name, email, password] = useWatch({
    control: form.control,
    name: ['name', 'email', 'password'],
  });
  const submitting = useRef(false);
  const [visible, setVisible] = useState(false);
  const [register, setRegister] = useState(false);
  const [login, loginState] = api.useLoginMutation();
  const [signup, signupState] = api.useSignupMutation();
  const { isLoading, error } = register ? signupState : loginState;
  const disabled = !email.trim() || !password || (register && !name.trim());
  const insets = useSafeAreaInsets();
  const compact = useWindowDimensions().height < 740;
  const scroll = useRef<ScrollViewInstance>(null);
  // On short phones the error card pushes the submit button below the screen edge.
  useEffect(() => {
    if (error) scroll.current?.scrollToEnd();
  }, [error]);

  async function submit() {
    Keyboard.dismiss();
    if (submitting.current || disabled) return;
    submitting.current = true;
    const values = form.getValues();
    try {
      if (register) {
        const result = await signup({
          name: values.name.trim(),
          email: values.email.trim(),
          password: values.password,
        });
        if (result.data) setRegister(false);
        return;
      }
      const result = await login({
        email: values.email.trim(),
        password: values.password,
      });
      if (result.data) signIn(result.data);
    } finally {
      submitting.current = false;
    }
  }
  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps='handled'
      className='bg-background flex-1'
      contentContainerClassName='grow'
      contentContainerStyle={{ paddingBottom: insets.bottom + 20 }}
    >
      <View
        className={cn('bg-yellow overflow-hidden p-6', compact ? 'pb-[18px]' : 'pb-11')}
        style={{ paddingTop: insets.top + (compact ? 16 : 36) }}
      >
        <View className='absolute -right-[60px] top-10 size-60 items-center justify-center rounded-full border-[34px] border-[#10141812]'>
          <View className='size-[60px] rounded-full bg-[#10141812]' />
        </View>
        <Image
          source={require('../assets/mark.png')}
          className={cn(
            'rounded-[20px] border border-[#10141829]',
            compact ? 'size-[46px]' : 'size-[72px]'
          )}
        />
        <Text
          variant='title'
          className={cn('text-[36px] leading-[53px]', compact ? 'mt-2.5' : 'mt-6')}
        >
          SRD Billing
        </Text>
        <Text
          className={cn(
            'mt-2 text-[#3A3000]',
            compact ? 'text-sm' : 'max-w-[260px] text-[17px]'
          )}
        >
          Bills, stock and dues for every SRD store.
        </Text>
      </View>
      <View className={cn('grow p-5', compact ? 'gap-3 pt-3' : 'gap-4 pt-7')}>
        {previousEmail && !register && (
          <Text accessibilityLiveRegion='polite'>
            Please sign in again. For safety you are signed out every 7 days.
          </Text>
        )}
        {register && (
          <FormField
            control={form.control}
            name='name'
            label='Full name'
            autoComplete='name'
          />
        )}
        {signupState.data && (
          <Text accessibilityLiveRegion='polite' className='text-green'>
            {signupState.data}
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
          help={register ? 'Use an approved email address.' : undefined}
        />
        <FormField
          control={form.control}
          name='password'
          label='Password'
          autoCapitalize='none'
          autoComplete={register ? 'new-password' : 'current-password'}
          onSubmitEditing={submit}
          secureTextEntry={!visible}
          suffix={
            <Pressable onPress={() => setVisible(!visible)} hitSlop={10}>
              <Text variant='label'>{visible ? 'Hide' : 'Show'}</Text>
            </Pressable>
          }
        />
        {error && <ErrorCard error={error} retry={submit} />}
        <Button disabled={disabled} busy={isLoading} onPress={submit}>
          <Text>{register ? 'Create account' : 'Sign in'}</Text>
        </Button>
        <Button
          variant='link'
          size='sm'
          disabled={isLoading}
          onPress={() => {
            loginState.reset();
            signupState.reset();
            setRegister(!register);
          }}
        >
          <Text>{register ? 'Back to sign in' : 'Create account'}</Text>
        </Button>
        {!register && (
          <Text variant='hint' className='text-center'>
            Forgot password? Ask the owner to reset it.
          </Text>
        )}
      </View>
      <View className='flex-row items-center justify-center gap-1.5'>
        <Icon as={LockKeyhole} size={16} className='text-muted-foreground' />
        <Text variant='hint' className='text-[13px]'>
          You stay signed in on this phone for 7 days.
        </Text>
      </View>
    </ScrollView>
  );
}
