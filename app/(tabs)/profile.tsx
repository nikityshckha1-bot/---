import { ScrollView, StyleSheet, Pressable } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useAuth } from '@/providers/AuthProvider';

export default function ProfileScreen() {
  const { user, signOut } = useAuth();

  return (
    <ScrollView style={styles.container}>
      <ThemedView style={styles.content}>
        <ThemedText type="title">Профиль</ThemedText>
        {user && (
          <ThemedView style={styles.userInfo}>
            <ThemedText type="defaultSemiBold">Email:</ThemedText>
            <ThemedText>{user.email}</ThemedText>
          </ThemedView>
        )}
        <Pressable style={styles.signOutButton} onPress={signOut}>
          <ThemedText type="defaultSemiBold" style={styles.signOutText}>
            Выйти
          </ThemedText>
        </Pressable>
      </ThemedView>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
    gap: 24,
  },
  userInfo: {
    gap: 8,
  },
  signOutButton: {
    marginTop: 16,
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: '#dc2626',
    alignItems: 'center',
  },
  signOutText: {
    color: '#fff',
  },
});


