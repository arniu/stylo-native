import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { createStyleSheet, useStyles, useTheme, type StyloTheme, type StylesOf } from 'stylo-native';

// themed sheet: factory는 theme마다 1회 lazy 실행되고 결과는 theme별로 캐시된다.
// styles.card를 직접 읽으면 컴파일 에러(dev 런타임은 경고 후 undefined) — 반드시 useStyles 결과로 읽는다.
const styles = createStyleSheet((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.bg, padding: t.space.lg, gap: t.space.md },
  title: { color: t.colors.text, fontSize: 20, fontWeight: '600' },
  card: { backgroundColor: t.colors.card, borderRadius: t.radius.md, padding: t.space.md },
  text: { color: t.colors.text, fontSize: 14 },
  button: { backgroundColor: t.colors.accent, borderRadius: t.radius.sm, padding: t.space.sm, alignItems: 'center' },
  label: { color: t.colors.bg, fontSize: 14, fontWeight: '600' },
}));

type Sheet = StylesOf<typeof styles>;

export default function ThemedScreen() {
  const s = useStyles(styles);
  const t = useTheme();
  const [rerenders, setRerenders] = useState(0);
  // 현재 theme에서 처음 받은 sheet. 같은 theme에서 재렌더되면 useStyles는 같은 객체를 돌려줘야 한다.
  const [first, setFirst] = useState<{ s: Sheet; t: StyloTheme } | null>(null);
  useEffect(() => {
    setFirst((prev) => (prev !== null && prev.t === t ? prev : { s, t }));
  }, [s, t]);

  const failed =
    s.card.backgroundColor !== t.colors.card
      ? 'card.backgroundColor !== theme.colors.card'
      : first !== null && first.t === t && first.s !== s
        ? 'useStyles returned a different object on re-render'
        : null;

  return (
    <View style={s.screen}>
      <Text style={s.title}>themed</Text>
      <View style={s.card}>
        <Text style={s.text}>createStyleSheet((t) =&gt; …) + useStyles(styles)</Text>
        <Text style={s.text}>re-renders: {rerenders}</Text>
      </View>
      <Pressable style={s.button} onPress={() => setRerenders((n) => n + 1)}>
        <Text style={s.label}>re-render</Text>
      </Pressable>
      <Text style={s.text} testID="result">
        {first === null ? 'PENDING' : failed === null ? 'PASS' : `FAIL: ${failed}`}
      </Text>
    </View>
  );
}
