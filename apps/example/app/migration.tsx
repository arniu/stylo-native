import { createContext, useContext, useMemo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { createStyleSheet, useStyles, useTheme } from 'stylo-native';
import { handles, light, type AppTheme } from '../src/theme';

// before: 앱이 직접 만든 theme Context를 읽고 StyleSheet.create를 useMemo로 theme마다 다시 만드는 패턴.
const AppThemeContext = createContext<AppTheme>(light);
const makeBefore = (t: AppTheme) =>
  StyleSheet.create({
    card: { backgroundColor: t.colors.card, borderRadius: t.radius.md, padding: t.space.md, gap: t.space.xs },
    text: { color: t.colors.text, fontSize: 14 },
  });

// after: 같은 객체를 factory로 감싸 createStyleSheet에 넘기고 컴포넌트에서 useStyles로 고른다. theme마다 1회 build되고 캐시된다.
const after = createStyleSheet((t) => ({
  card: { backgroundColor: t.colors.card, borderRadius: t.radius.md, padding: t.space.md, gap: t.space.xs },
  text: { color: t.colors.text, fontSize: 14 },
}));

const styles = createStyleSheet((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.bg, padding: t.space.lg, gap: t.space.md },
  title: { color: t.colors.text, fontSize: 20, fontWeight: '600' },
  text: { color: t.colors.text, fontSize: 14 },
  row: { flexDirection: 'row', gap: t.space.sm },
  half: { flex: 1 },
  code: { color: t.colors.muted, fontSize: 12, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }) },
}));

const beforeCode = `const t = useContext(AppThemeContext);
const s = useMemo(() => StyleSheet.create({ card: { backgroundColor: t.colors.card } }), [t]);`;
const afterCode = `const styles = createStyleSheet((t) => ({ card: { backgroundColor: t.colors.card } }));
const s = useStyles(styles);`;

function Comparison() {
  const s = useStyles(styles);
  const t = useContext(AppThemeContext);
  const before = useMemo(() => makeBefore(t), [t]);
  const a = useStyles(after);
  const name = t === handles.light.theme ? 'light' : t === handles.dark.theme ? 'dark' : '?';

  const failed = before.card.backgroundColor !== a.card.backgroundColor ? 'before.card.backgroundColor !== after.card.backgroundColor' : null;

  return (
    <View style={s.screen}>
      <Text style={s.title}>migration</Text>
      <Text style={s.text}>theme: {name}</Text>
      <View style={s.row}>
        <View style={[s.half, before.card]}>
          <Text style={before.text}>before</Text>
          <Text style={before.text}>StyleSheet.create + useContext + useMemo</Text>
        </View>
        <View style={[s.half, a.card]}>
          <Text style={a.text}>after</Text>
          <Text style={a.text}>createStyleSheet(factory) + useStyles</Text>
        </View>
      </View>
      <Text style={s.code}>{beforeCode}</Text>
      <Text style={s.code}>{afterCode}</Text>
      <Text style={s.text} testID="result">
        {failed === null ? 'PASS' : `FAIL: ${failed}`}
      </Text>
    </View>
  );
}

export default function MigrationScreen() {
  // 마이그레이션 중에는 옛 Context를 stylo의 현재 theme으로 채워 두 패턴이 같은 입력을 받게 한다.
  const t = useTheme();
  return (
    <AppThemeContext.Provider value={t}>
      <Comparison />
    </AppThemeContext.Provider>
  );
}
