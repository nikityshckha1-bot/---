-- Профили пользователей (расширение auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  phone TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Группы со-родителей
CREATE TABLE IF NOT EXISTS co_parent_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Связь пользователей с группами со-родителей
CREATE TABLE IF NOT EXISTS co_parent_group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES co_parent_groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'parent', -- 'parent', 'invited'
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'accepted', 'rejected'
  invited_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(group_id, user_id)
);

-- Дети
CREATE TABLE IF NOT EXISTS children (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES co_parent_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  birth_date DATE,
  avatar_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Задачи/дела
CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES co_parent_groups(id) ON DELETE CASCADE,
  child_id UUID REFERENCES children(id) ON DELETE SET NULL, -- NULL = задача для всей группы
  created_by UUID NOT NULL REFERENCES auth.users(id),
  assigned_to UUID REFERENCES auth.users(id),
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- 'pending', 'in_progress', 'completed', 'cancelled'
  priority TEXT NOT NULL DEFAULT 'medium', -- 'low', 'medium', 'high'
  due_date TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- События/календарь
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES co_parent_groups(id) ON DELETE CASCADE,
  child_id UUID REFERENCES children(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  title TEXT NOT NULL,
  description TEXT,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ,
  location TEXT,
  type TEXT NOT NULL DEFAULT 'other', -- 'custody_switch', 'appointment', 'activity', 'other'
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Заметки/сообщения
CREATE TABLE IF NOT EXISTS notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES co_parent_groups(id) ON DELETE CASCADE,
  child_id UUID REFERENCES children(id) ON DELETE SET NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Индексы для быстрого поиска
CREATE INDEX IF NOT EXISTS idx_co_parent_group_members_user_id ON co_parent_group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_co_parent_group_members_group_id ON co_parent_group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_children_group_id ON children(group_id);
CREATE INDEX IF NOT EXISTS idx_tasks_group_id ON tasks(group_id);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_events_group_id ON events(group_id);
CREATE INDEX IF NOT EXISTS idx_events_start_time ON events(start_time);
CREATE INDEX IF NOT EXISTS idx_notes_group_id ON notes(group_id);

-- Функция для автоматического создания профиля при регистрации
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', ''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Триггер для автоматического создания профиля
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Функция для обновления updated_at
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Триггеры для updated_at
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_co_parent_groups_updated_at BEFORE UPDATE ON co_parent_groups
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_children_updated_at BEFORE UPDATE ON children
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_tasks_updated_at BEFORE UPDATE ON tasks
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_events_updated_at BEFORE UPDATE ON events
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_notes_updated_at BEFORE UPDATE ON notes
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Row Level Security (RLS) политики

-- Включаем RLS для всех таблиц
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE co_parent_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE co_parent_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE children ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;

-- Политики для profiles: пользователь может читать/обновлять только свой профиль
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

-- Политики для co_parent_groups: пользователь может видеть группы, где он участник
CREATE POLICY "Users can view groups they belong to" ON co_parent_groups
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = co_parent_groups.id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create groups" ON co_parent_groups
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Users can update groups they belong to" ON co_parent_groups
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = co_parent_groups.id AND user_id = auth.uid()
    )
  );

-- Политики для co_parent_group_members
CREATE POLICY "Users can view members of their groups" ON co_parent_group_members
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM co_parent_group_members cm
      WHERE cm.group_id = co_parent_group_members.group_id AND cm.user_id = auth.uid()
    )
  );

CREATE POLICY "Users can add members to their groups" ON co_parent_group_members
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM co_parent_group_members cm
      WHERE cm.group_id = co_parent_group_members.group_id AND cm.user_id = auth.uid()
    )
  );

-- Политики для children: пользователь может видеть детей из своих групп
CREATE POLICY "Users can view children from their groups" ON children
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = children.group_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create children in their groups" ON children
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = children.group_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update children in their groups" ON children
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = children.group_id AND user_id = auth.uid()
    )
  );

-- Политики для tasks
CREATE POLICY "Users can view tasks from their groups" ON tasks
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = tasks.group_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create tasks in their groups" ON tasks
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = tasks.group_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update tasks in their groups" ON tasks
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = tasks.group_id AND user_id = auth.uid()
    )
  );

-- Политики для events
CREATE POLICY "Users can view events from their groups" ON events
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = events.group_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create events in their groups" ON events
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = events.group_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update events in their groups" ON events
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = events.group_id AND user_id = auth.uid()
    )
  );

-- Политики для notes
CREATE POLICY "Users can view notes from their groups" ON notes
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = notes.group_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Users can create notes in their groups" ON notes
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM co_parent_group_members
      WHERE group_id = notes.group_id AND user_id = auth.uid()
    )
  );

CREATE POLICY "Users can update own notes" ON notes
  FOR UPDATE USING (created_by = auth.uid());


