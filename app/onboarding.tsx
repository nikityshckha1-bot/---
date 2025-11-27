import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput } from 'react-native';
import { router } from 'expo-router';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/providers/AuthProvider';

type OnboardingStep = 'profile' | 'children' | 'invite';

export default function OnboardingScreen() {
  const { user } = useAuth();
  const [step, setStep] = useState<OnboardingStep>('profile');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Данные профиля
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');

  // Данные детей
  const [children, setChildren] = useState<Array<{ name: string; birthDate: string }>>([{ name: '', birthDate: '' }]);

  // Данные приглашения
  const [inviteEmail, setInviteEmail] = useState('');

  const handleCreateProfile = async () => {
    if (!user || !fullName.trim()) {
      setError('Введите имя');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Создаём или обновляем профиль
      const { error: profileError } = await supabase
        .from('profiles')
        .upsert({
          id: user.id,
          full_name: fullName.trim(),
          phone: phone.trim() || null,
        });

      if (profileError) throw profileError;

      // Создаём группу со-родителей
      const { data: group, error: groupError } = await supabase
        .from('co_parent_groups')
        .insert({ name: `Семья ${fullName}` })
        .select()
        .single();

      if (groupError) throw groupError;

      // Добавляем текущего пользователя в группу как создателя
      const { error: memberError } = await supabase
        .from('co_parent_group_members')
        .insert({
          group_id: group.id,
          user_id: user.id,
          role: 'parent',
          status: 'accepted',
        });

      if (memberError) throw memberError;

      setStep('children');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка при создании профиля');
    } finally {
      setLoading(false);
    }
  };

  const handleAddChild = () => {
    setChildren([...children, { name: '', birthDate: '' }]);
  };

  const handleRemoveChild = (index: number) => {
    if (children.length > 1) {
      setChildren(children.filter((_, i) => i !== index));
    }
  };

  const handleUpdateChild = (index: number, field: 'name' | 'birthDate', value: string) => {
    const updated = [...children];
    updated[index] = { ...updated[index], [field]: value };
    setChildren(updated);
  };

  const handleSaveChildren = async () => {
    setLoading(true);
    setError(null);

    try {
      // Получаем группу пользователя
      const { data: members } = await supabase
        .from('co_parent_group_members')
        .select('group_id')
        .eq('user_id', user?.id)
        .eq('status', 'accepted')
        .single();

      if (!members) {
        throw new Error('Группа не найдена');
      }

      // Сохраняем детей
      const validChildren = children.filter((c) => c.name.trim());
      if (validChildren.length === 0) {
        setError('Добавьте хотя бы одного ребёнка');
        setLoading(false);
        return;
      }

      const childrenToInsert = validChildren.map((child) => ({
        group_id: members.group_id,
        name: child.name.trim(),
        birth_date: child.birthDate || null,
      }));

      const { error: childrenError } = await supabase.from('children').insert(childrenToInsert);

      if (childrenError) throw childrenError;

      setStep('invite');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка при сохранении детей');
    } finally {
      setLoading(false);
    }
  };

  const handleSendInvite = async () => {
    if (!inviteEmail.trim()) {
      setError('Введите email');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // Получаем группу пользователя
      const { data: members } = await supabase
        .from('co_parent_group_members')
        .select('group_id')
        .eq('user_id', user?.id)
        .eq('status', 'accepted')
        .single();

      if (!members) {
        throw new Error('Группа не найдена');
      }

      // Ищем пользователя по email
      const { data: invitedUser } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', inviteEmail)
        .single();

      // Если пользователь существует, добавляем его в группу
      // Если нет - можно отправить email приглашение (требует настройки email сервиса)
      // Пока просто создаём запись со статусом pending
      const { error: inviteError } = await supabase
        .from('co_parent_group_members')
        .insert({
          group_id: members.group_id,
          user_id: invitedUser?.id || null, // Если пользователь не найден, можно использовать email как идентификатор
          role: 'parent',
          status: 'pending',
          invited_by: user?.id,
        });

      if (inviteError && !inviteError.message.includes('duplicate')) {
        throw inviteError;
      }

      // Завершаем онбординг
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка при отправке приглашения');
      // Даже если ошибка, позволяем завершить онбординг
      setTimeout(() => {
        router.replace('/(tabs)');
      }, 2000);
    } finally {
      setLoading(false);
    }
  };

  const handleSkipInvite = () => {
    router.replace('/(tabs)');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
      <ScrollView contentContainerStyle={styles.container}>
        <ThemedView style={styles.content}>
          <ThemedText type="title" style={styles.title}>
            {step === 'profile' && 'Добро пожаловать!'}
            {step === 'children' && 'Добавьте детей'}
            {step === 'invite' && 'Пригласите второго родителя'}
          </ThemedText>

          <ThemedText style={styles.description}>
            {step === 'profile' && 'Расскажите о себе, чтобы начать работу'}
            {step === 'children' && 'Добавьте информацию о детях'}
            {step === 'invite' && 'Пригласите второго родителя по email (можно пропустить)'}
          </ThemedText>

          {step === 'profile' && (
            <ThemedView style={styles.form}>
              <ThemedText type="defaultSemiBold">Имя</ThemedText>
              <TextInput
                style={styles.input}
                placeholder="Ваше имя"
                placeholderTextColor="#999"
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
              />

              <ThemedText type="defaultSemiBold" style={styles.label}>
                Телефон (необязательно)
              </ThemedText>
              <TextInput
                style={styles.input}
                placeholder="+7 (999) 123-45-67"
                placeholderTextColor="#999"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />

              {error && <ThemedText style={styles.error}>{error}</ThemedText>}

              <Pressable
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleCreateProfile}
                disabled={loading}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText type="defaultSemiBold" style={styles.buttonText}>
                    Продолжить
                  </ThemedText>
                )}
              </Pressable>
            </ThemedView>
          )}

          {step === 'children' && (
            <ThemedView style={styles.form}>
              {children.map((child, index) => (
                <ThemedView key={index} style={styles.childCard}>
                  <ThemedText type="defaultSemiBold">Ребёнок {index + 1}</ThemedText>
                  {children.length > 1 && (
                    <Pressable onPress={() => handleRemoveChild(index)} style={styles.removeButton}>
                      <ThemedText style={styles.removeButtonText}>Удалить</ThemedText>
                    </Pressable>
                  )}

                  <TextInput
                    style={styles.input}
                    placeholder="Имя ребёнка"
                    placeholderTextColor="#999"
                    value={child.name}
                    onChangeText={(value) => handleUpdateChild(index, 'name', value)}
                    autoCapitalize="words"
                  />

                  <TextInput
                    style={styles.input}
                    placeholder="Дата рождения (необязательно)"
                    placeholderTextColor="#999"
                    value={child.birthDate}
                    onChangeText={(value) => handleUpdateChild(index, 'birthDate', value)}
                  />
                </ThemedView>
              ))}

              <Pressable onPress={handleAddChild} style={styles.addButton}>
                <ThemedText type="defaultSemiBold" style={styles.addButtonText}>
                  + Добавить ещё ребёнка
                </ThemedText>
              </Pressable>

              {error && <ThemedText style={styles.error}>{error}</ThemedText>}

              <Pressable
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleSaveChildren}
                disabled={loading}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText type="defaultSemiBold" style={styles.buttonText}>
                    Продолжить
                  </ThemedText>
                )}
              </Pressable>
            </ThemedView>
          )}

          {step === 'invite' && (
            <ThemedView style={styles.form}>
              <ThemedText type="defaultSemiBold">Email второго родителя</ThemedText>
              <TextInput
                style={styles.input}
                placeholder="parent@example.com"
                placeholderTextColor="#999"
                value={inviteEmail}
                onChangeText={setInviteEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />

              {error && <ThemedText style={styles.error}>{error}</ThemedText>}

              <Pressable
                style={[styles.button, loading && styles.buttonDisabled]}
                onPress={handleSendInvite}
                disabled={loading}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <ThemedText type="defaultSemiBold" style={styles.buttonText}>
                    Отправить приглашение
                  </ThemedText>
                )}
              </Pressable>

              <Pressable style={styles.skipButton} onPress={handleSkipInvite}>
                <ThemedText style={styles.skipButtonText}>Пропустить</ThemedText>
              </Pressable>
            </ThemedView>
          )}
        </ThemedView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    padding: 24,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    gap: 24,
  },
  title: {
    textAlign: 'center',
  },
  description: {
    textAlign: 'center',
    opacity: 0.7,
  },
  form: {
    gap: 16,
  },
  label: {
    marginTop: 8,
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
  buttonText: {
    color: '#fff',
  },
  skipButton: {
    marginTop: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  skipButtonText: {
    color: '#666',
    textDecorationLine: 'underline',
  },
  error: {
    color: '#d64545',
    marginTop: 8,
  },
  childCard: {
    gap: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    marginBottom: 12,
  },
  removeButton: {
    alignSelf: 'flex-end',
    padding: 4,
  },
  removeButtonText: {
    color: '#d64545',
    fontSize: 14,
  },
  addButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: '#7c5dfa',
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  addButtonText: {
    color: '#7c5dfa',
  },
});


