import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { Appearance } from 'react-native';
import { ThemeProvider } from 'stylo-native';
import { store } from '../src/theme';

export default function RootLayout() {
  useEffect(() => {
    // 첫 동기화와 리스너 등록 모두 effect 안에서 — 렌더 중 store.set은 금지.
    store.set(Appearance.getColorScheme() === 'dark' ? 'dark' : 'light');
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      store.set(colorScheme === 'dark' ? 'dark' : 'light');
    });
    return () => sub.remove();
  }, []);
  return (
    <ThemeProvider store={store}>
      <Stack />
    </ThemeProvider>
  );
}
