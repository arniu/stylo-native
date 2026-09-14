// Unistyles 3 설정. 앱 entry(App.tsx)가 어떤 StyleSheet.create보다 먼저 import한다.
import { StyleSheet } from 'react-native-unistyles';
import { dark, light } from './theme';

type AppThemes = { light: typeof light; dark: typeof dark };

declare module 'react-native-unistyles' {
  export interface UnistylesThemes extends AppThemes {}
}

StyleSheet.configure({
  themes: { light, dark },
  settings: { initialTheme: 'light' },
});
