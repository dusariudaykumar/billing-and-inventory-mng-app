import { useRef, useState } from 'react';
import {
  Image,
  Keyboard,
  Pressable,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LockKeyhole from 'lucide-react-native/icons/lock-keyhole';
import { api } from '@/data/api';
import { expiredEmail, signIn } from '@/data/session';
import { Button, Field } from '@/ui/controls';
import { ErrorCard } from '@/ui/feedback';
import { color, ui } from '@/ui/theme';

export default function SignIn() {
  const previousEmail = expiredEmail();
  const [email, setEmail] = useState(previousEmail ?? '');
  const submitting = useRef(false);
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [name, setName] = useState('');
  const [register, setRegister] = useState(false);
  const [login, loginState] = api.useLoginMutation();
  const [signup, signupState] = api.useSignupMutation();
  const { isLoading, error } = register ? signupState : loginState;
  const disabled = !email.trim() || !password || (register && !name.trim());
  const insets = useSafeAreaInsets();
  const compact = useWindowDimensions().height < 740;

  async function submit() {
    Keyboard.dismiss();
    if (submitting.current || disabled) return;
    submitting.current = true;
    try {
      if (register) {
        const result = await signup({
          name: name.trim(),
          email: email.trim(),
          password,
        });
        if (result.data) setRegister(false);
        return;
      }
      const result = await login({ email: email.trim(), password });
      if (result.data) signIn(result.data);
    } finally {
      submitting.current = false;
    }
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps='handled'
      style={ui.screen}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 20 }}
    >
      <View
        style={{
          backgroundColor: color.yellow,
          padding: 24,
          paddingTop: insets.top + (compact ? 16 : 36),
          paddingBottom: compact ? 18 : 44,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            width: 240,
            height: 240,
            borderRadius: 120,
            borderWidth: 34,
            borderColor: '#10141812',
            position: 'absolute',
            right: -60,
            top: 40,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              width: 60,
              height: 60,
              borderRadius: 30,
              backgroundColor: '#10141812',
            }}
          />
        </View>
        <Image
          source={require('../assets/mark.png')}
          style={{
            width: compact ? 46 : 72,
            height: compact ? 46 : 72,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: '#10141829',
          }}
        />
        <Text
          style={[ui.title, { fontSize: 36, marginTop: compact ? 10 : 24 }]}
        >
          SRD Billing
        </Text>
        <Text
          style={[
            ui.body,
            {
              fontSize: compact ? 14 : 17,
              marginTop: 8,
              maxWidth: compact ? undefined : 260,
              color: '#3A3000',
            },
          ]}
        >
          Bills, stock and dues for every SRD store.
        </Text>
      </View>
      <View
        style={[
          ui.content,
          {
            paddingTop: compact ? 12 : 28,
            gap: compact ? 12 : 16,
            flexGrow: 1,
          },
        ]}
      >
        {previousEmail && !register && (
          <Text accessibilityLiveRegion='polite' style={ui.body}>
            Please sign in again. For safety you are signed out every 7 days.
          </Text>
        )}
        {register && (
          <Field
            label='Full name'
            value={name}
            onChangeText={setName}
            autoComplete='name'
          />
        )}
        {signupState.data && (
          <Text
            accessibilityLiveRegion='polite'
            style={[ui.body, { color: color.green }]}
          >
            {signupState.data}
          </Text>
        )}
        <Field
          label='Email'
          value={email}
          onChangeText={setEmail}
          autoComplete='email'
          autoCapitalize='none'
          keyboardType='email-address'
          autoCorrect={false}
        />
        <Field
          label='Password'
          value={password}
          onChangeText={setPassword}
          autoCapitalize='none'
          autoComplete={register ? 'new-password' : 'current-password'}
          onSubmitEditing={submit}
          secureTextEntry={!visible}
          suffix={
            <Pressable onPress={() => setVisible(!visible)} hitSlop={10}>
              <Text style={ui.label}>{visible ? 'Hide' : 'Show'}</Text>
            </Pressable>
          }
        />
        {error && <ErrorCard error={error} retry={submit} />}
        <Button
          label={register ? 'Create account' : 'Sign in'}
          disabled={disabled}
          busy={isLoading}
          onPress={submit}
        />
        <Pressable
          accessibilityRole='button'
          disabled={isLoading}
          style={{
            minHeight: 44,
            justifyContent: 'center',
            alignItems: 'center',
          }}
          onPress={() => {
            loginState.reset();
            signupState.reset();
            setRegister(!register);
          }}
        >
          <Text style={ui.link}>
            {register ? 'Back to sign in' : 'Create account'}
          </Text>
        </Pressable>
        <Text style={[ui.hint, { textAlign: 'center' }]}>
          {register
            ? 'Use an approved email address.'
            : 'Forgot password? Ask the owner to reset it.'}
        </Text>
      </View>
      <View style={[ui.row, { justifyContent: 'center', gap: 6 }]}>
        <LockKeyhole size={16} color={color.subtle} />
        <Text style={[ui.hint, { fontSize: 13 }]}>
          You stay signed in on this phone for 7 days.
        </Text>
      </View>
    </ScrollView>
  );
}
