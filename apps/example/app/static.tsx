import { Text, View } from 'react-native';
import { createStyleSheet, useStyles } from 'stylo-native';

const cardColor = '#f2f2f2';

// static sheet: StyleSheet.create와 같은 객체를 돌려준다. hook 없이 styles.card로 직접 읽어도 된다.
const styles = createStyleSheet({
  screen: { flex: 1, padding: 16, gap: 12 },
  title: { fontSize: 20, fontWeight: '600' },
  card: { backgroundColor: cardColor, borderRadius: 12, padding: 12 },
  text: { fontSize: 14 },
});

export default function StaticScreen() {
  // static sheet를 useStyles에 넘기면 Context를 읽지 않고 같은 객체를 그대로 돌려준다.
  const s = useStyles(styles);

  const failed =
    s !== styles
      ? 'useStyles(styles) !== styles'
      : s.card.backgroundColor !== cardColor
        ? 'card.backgroundColor !== declared value'
        : null;

  return (
    <View style={s.screen}>
      <Text style={s.title}>static</Text>
      <View style={s.card}>
        <Text style={s.text}>createStyleSheet(object) — read styles.card directly, no hook needed</Text>
      </View>
      <Text testID="result">{failed === null ? 'PASS' : `FAIL: ${failed}`}</Text>
    </View>
  );
}
