import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack>
      <Stack.Screen
        name="sign-in"
        options={{
          title: 'Вход',
          headerShown: false,
        }}
      />
    </Stack>
  );
}

