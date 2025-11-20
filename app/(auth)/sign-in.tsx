import { useMemo, useState } from 'react';

import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { supabase } from '@/lib/supabaseClient';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isDisabled = status === 'sending' || !email;

  const redirectTo = useMemo(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      return window.location.origin;
    }
    return undefined;
  }, []);

  const handleSendLink = async () => {
    if (!email) {
      return;
    }

    setStatus('sending');
    setErrorMessage(null);

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: redirectTo,
      },
    });

    if (error) {
      setStatus('error');
      setErrorMessage(error.message);
      return;
    }

    setStatus('sent');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
      <ThemedView style={styles.container}>
        <ThemedText type="title">Вход в приложение</ThemedText>
        <ThemedText style={styles.description}>
          Введите email — мы отправим магическую ссылку для входа. Открой её на том же устройстве.
        </ThemedText>

        <ThemedView style={styles.form}>
          <ThemedText type="defaultSemiBold">Email</ThemedText>
          <TextInput
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@example.com"
            placeholderTextColor="#999"
            style={styles.input}
            value={email}
            onChangeText={setEmail}
          />
          <Pressable style={[styles.button, isDisabled && styles.buttonDisabled]} onPress={handleSendLink} disabled={isDisabled}>
            <ThemedText type="defaultSemiBold">
              {status === 'sending' ? 'Входим...' : status === 'sent' ? 'Ссылка отправлена' : 'Войти'}
            </ThemedText>
          </Pressable>

          {errorMessage ? <ThemedText style={styles.error}>{errorMessage}</ThemedText> : null}
          {status === 'sent' ? (
            <ThemedText style={styles.success}>Проверь почту и перейди по ссылке для завершения входа.</ThemedText>
          ) : null}
        </ThemedView>
      </ThemedView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    gap: 24,
  },
  description: {
    opacity: 0.7,
  },
  form: {
    gap: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    fontSize: 16,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },
  button: {
    marginTop: 8,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: '#7c5dfa',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  error: {
    color: '#d64545',
  },
  success: {
    color: '#2c8c39',
  },
});

