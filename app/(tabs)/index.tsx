import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/providers/AuthProvider';

type Profile = {
  id: string;
  full_name: string | null;
};

type Child = {
  id: string;
  name: string;
  birth_date: string | null;
};

type Task = {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  priority: string;
};

type Event = {
  id: string;
  title: string;
  start_time: string;
  type: string;
};

export default function HomeScreen() {
  const { user, signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [children, setChildren] = useState<Child[]>([]);
  const [upcomingTasks, setUpcomingTasks] = useState<Task[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<Event[]>([]);

  const loadData = async () => {
    if (!user) return;

    try {
      // Загружаем профиль
      const { data: profileData } = await supabase
        .from('profiles')
        .select('id, full_name')
        .eq('id', user.id)
        .single();

      setProfile(profileData);

      // Получаем группу пользователя
      const { data: groupMember } = await supabase
        .from('co_parent_group_members')
        .select('group_id')
        .eq('user_id', user.id)
        .eq('status', 'accepted')
        .single();

      if (groupMember) {
        // Загружаем детей
        const { data: childrenData } = await supabase
          .from('children')
          .select('id, name, birth_date')
          .eq('group_id', groupMember.group_id)
          .order('name');

        setChildren(childrenData || []);

        // Загружаем ближайшие задачи (не выполненные, отсортированные по дате)
        const { data: tasksData } = await supabase
          .from('tasks')
          .select('id, title, status, due_date, priority')
          .eq('group_id', groupMember.group_id)
          .in('status', ['pending', 'in_progress'])
          .order('due_date', { nullsFirst: false })
          .limit(5);

        setUpcomingTasks(tasksData || []);

        // Загружаем ближайшие события (на ближайшие 7 дней)
        const today = new Date();
        const nextWeek = new Date();
        nextWeek.setDate(today.getDate() + 7);

        const { data: eventsData } = await supabase
          .from('events')
          .select('id, title, start_time, type')
          .eq('group_id', groupMember.group_id)
          .gte('start_time', today.toISOString())
          .lte('start_time', nextWeek.toISOString())
          .order('start_time')
          .limit(5);

        setUpcomingEvents(eventsData || []);
      }
    } catch (error) {
      console.error('Error loading data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [user]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  if (loading) {
    return (
      <ThemedView style={styles.centerContainer}>
        <ActivityIndicator size="large" />
        <ThemedText style={styles.loadingText}>Загрузка...</ThemedText>
      </ThemedView>
    );
  }

  const greeting = profile?.full_name || user?.email?.split('@')[0] || 'Родитель';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <ThemedView style={styles.header}>
        <ThemedText type="title">Привет, {greeting}! 👋</ThemedText>
        <Pressable onPress={signOut} style={styles.signOutButton}>
          <ThemedText style={styles.signOutText}>Выйти</ThemedText>
        </Pressable>
      </ThemedView>

      {/* Дети */}
      <ThemedView style={styles.section}>
        <ThemedText type="subtitle">Дети</ThemedText>
        {children.length === 0 ? (
          <ThemedView style={styles.emptyState}>
            <ThemedText style={styles.emptyText}>Дети ещё не добавлены</ThemedText>
            <Pressable style={styles.addButton} onPress={() => router.push('/children')}>
              <ThemedText style={styles.addButtonText}>+ Добавить ребёнка</ThemedText>
            </Pressable>
          </ThemedView>
        ) : (
          <ThemedView style={styles.childrenList}>
            {children.map((child) => (
              <ThemedView key={child.id} style={styles.childCard}>
                <ThemedText type="defaultSemiBold">{child.name}</ThemedText>
                {child.birth_date && (
                  <ThemedText style={styles.childInfo}>
                    {new Date(child.birth_date).toLocaleDateString('ru-RU')}
                  </ThemedText>
                )}
              </ThemedView>
            ))}
          </ThemedView>
        )}
      </ThemedView>

      {/* Ближайшие задачи */}
      <ThemedView style={styles.section}>
        <ThemedText type="subtitle">Ближайшие задачи</ThemedText>
        {upcomingTasks.length === 0 ? (
          <ThemedView style={styles.emptyState}>
            <ThemedText style={styles.emptyText}>Нет активных задач</ThemedText>
            <Pressable style={styles.addButton} onPress={() => router.push('/tasks')}>
              <ThemedText style={styles.addButtonText}>+ Создать задачу</ThemedText>
            </Pressable>
          </ThemedView>
        ) : (
          <ThemedView style={styles.tasksList}>
            {upcomingTasks.map((task) => (
              <ThemedView key={task.id} style={styles.taskCard}>
                <ThemedView style={styles.taskHeader}>
                  <ThemedText type="defaultSemiBold" style={styles.taskTitle}>
                    {task.title}
                  </ThemedText>
                  <ThemedView
                    style={[
                      styles.priorityBadge,
                      task.priority === 'high' && styles.priorityHigh,
                      task.priority === 'low' && styles.priorityLow,
                    ]}>
                    <ThemedText style={styles.priorityText}>{task.priority}</ThemedText>
                  </ThemedView>
                </ThemedView>
                {task.due_date && (
                  <ThemedText style={styles.taskDate}>
                    До {new Date(task.due_date).toLocaleDateString('ru-RU')}
                  </ThemedText>
                )}
              </ThemedView>
            ))}
          </ThemedView>
        )}
      </ThemedView>

      {/* Ближайшие события */}
      <ThemedView style={styles.section}>
        <ThemedText type="subtitle">Ближайшие события</ThemedText>
        {upcomingEvents.length === 0 ? (
          <ThemedView style={styles.emptyState}>
            <ThemedText style={styles.emptyText}>Нет запланированных событий</ThemedText>
            <Pressable style={styles.addButton} onPress={() => router.push('/calendar')}>
              <ThemedText style={styles.addButtonText}>+ Добавить событие</ThemedText>
            </Pressable>
          </ThemedView>
        ) : (
          <ThemedView style={styles.eventsList}>
            {upcomingEvents.map((event) => (
              <ThemedView key={event.id} style={styles.eventCard}>
                <ThemedText type="defaultSemiBold">{event.title}</ThemedText>
                <ThemedText style={styles.eventDate}>
                  {new Date(event.start_time).toLocaleString('ru-RU', {
                    day: 'numeric',
                    month: 'long',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </ThemedText>
              </ThemedView>
            ))}
          </ThemedView>
        )}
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
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  loadingText: {
    opacity: 0.7,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  signOutButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(220, 38, 38, 0.1)',
  },
  signOutText: {
    color: '#dc2626',
    fontSize: 14,
  },
  section: {
    gap: 12,
  },
  emptyState: {
    padding: 20,
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 12,
    borderStyle: 'dashed',
  },
  emptyText: {
    opacity: 0.6,
    textAlign: 'center',
  },
  addButton: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#7c5dfa',
  },
  addButtonText: {
    color: '#fff',
    fontSize: 14,
  },
  childrenList: {
    gap: 12,
  },
  childCard: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(124, 93, 250, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(124, 93, 250, 0.3)',
  },
  childInfo: {
    marginTop: 4,
    opacity: 0.7,
    fontSize: 14,
  },
  tasksList: {
    gap: 12,
  },
  taskCard: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  taskHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  taskTitle: {
    flex: 1,
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#fbbf24',
  },
  priorityHigh: {
    backgroundColor: '#ef4444',
  },
  priorityLow: {
    backgroundColor: '#10b981',
  },
  priorityText: {
    color: '#fff',
    fontSize: 12,
    textTransform: 'capitalize',
  },
  taskDate: {
    fontSize: 14,
    opacity: 0.7,
  },
  eventsList: {
    gap: 12,
  },
  eventCard: {
    padding: 16,
    borderRadius: 12,
    backgroundColor: 'rgba(59, 130, 246, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.3)',
  },
  eventDate: {
    marginTop: 4,
    opacity: 0.7,
    fontSize: 14,
  },
});
