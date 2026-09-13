/** V7: React Compiler 1.0.0이 `const s = useStyles(def)` 샘플에서 s.card · cond && s.row · variant 호출을 deps로 갖는지. */
import { transformSync } from '@babel/core';

const SAMPLE = `
import { View } from 'react-native';
import { useStyles } from 'stylo-native';
import { styles } from './styles';
export function Card({ cond, tone, disabled, style }) {
  const s = useStyles(styles);
  return (
    <View style={[s.card, cond && s.row, style]}>
      <View style={s.button({ tone, disabled })} />
    </View>
  );
}
`;

function compile(src: string): string {
  const out = transformSync(src, {
    filename: 'Card.jsx',
    configFile: false,
    babelrc: false,
    parserOpts: { plugins: ['jsx'] },
    plugins: [['babel-plugin-react-compiler', { target: '19' }]],
  });
  return out!.code!;
}

describe('React Compiler snapshot (V7)', () => {
  test('useStyles 결과 s는 reactive: s.card, cond && s.row, s.button(args)가 memo deps에 들어간다', () => {
    const code = compile(SAMPLE);
    expect(code).toContain('_c(');
    expect(code).toMatch(/const s = useStyles\(styles\)/);
    expect(code).toMatch(/\$\[\d+\] !== s\.card/);
    expect(code).toMatch(/cond && s\.row/);
    expect(code).toMatch(/\$\[\d+\] !== (s|s\.button)\b/); // variant 호출은 s(또는 s.button)+tone+disabled에 memo
    expect(code).toMatch(/\$\[\d+\] !== disabled/);
    expect(code).toMatch(/\$\[\d+\] !== tone/);
    expect(code).toMatch(/s\.button\(\{\s*tone,\s*disabled,?\s*\}\)/);
    expect(code).toMatchSnapshot();
  });

  test('대조군: module-scope 읽기(styles.card)는 deps에 없다(non-reactive)', () => {
    const code = compile(`
import { View } from 'react-native';
import { styles } from './styles';
export function Static({ cond }) {
  return <View style={[styles.card, cond && styles.row]} />;
}`);
    expect(code).not.toMatch(/!== styles\.card/);
  });
});
