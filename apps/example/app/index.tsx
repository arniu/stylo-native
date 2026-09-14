import { Link } from 'expo-router';
import { Pressable, ScrollView, Text } from 'react-native';

const routes = [
  { href: '/static', title: 'static', note: 'createStyleSheet(object)' },
  { href: '/themed', title: 'themed', note: 'createStyleSheet(factory) + useStyles' },
  { href: '/variants', title: 'variants', note: 'variants() axes / defaults / pressed' },
  { href: '/theme-switch', title: 'theme-switch', note: 'store.set + Appearance' },
  { href: '/user-theme', title: 'user-theme', note: 'createTheme / releaseTheme' },
  { href: '/dynamic-color', title: 'dynamic-color', note: 'DynamicColorIOS / PlatformColor' },
  { href: '/class-component', title: 'class-component', note: 'ThemeContext + resolveStyles' },
  { href: '/migration', title: 'migration', note: 'StyleSheet.create before / after' },
  { href: '/modal-check', title: 'modal-check', note: 'overlay + enableFreeze switch' },
] as const;

export default function IndexScreen() {
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      {routes.map((r) => (
        <Link key={r.href} href={r.href} asChild>
          <Pressable>
            <Text style={{ fontSize: 17, fontWeight: '600' }}>{r.title}</Text>
            <Text style={{ fontSize: 13, opacity: 0.6 }}>{r.note}</Text>
          </Pressable>
        </Link>
      ))}
    </ScrollView>
  );
}
