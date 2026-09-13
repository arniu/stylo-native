import { types } from 'node:util';
import { createStyleSheet, defineThemes, resolveStyles, __resetForTests } from '../core/index';
import { useStyles } from '../index';
import { G } from '../core/global';
import { RAW, unwrap } from '../core/dev';
import { light, dark } from './theme';

beforeEach(() => __resetForTests());

describe('dev Proxy', () => {
  test('allowlist 밖 문자열 키 → console.error 1회(defId:key) + undefined, non-throwing', () => {
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    const styles = createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg } }));
    expect(types.isProxy(styles)).toBe(true);
    const anyS = styles as unknown as Record<string, unknown>;
    expect(anyS.card).toBeUndefined();
    expect(anyS.card).toBeUndefined();
    expect(err).toHaveBeenCalledTimes(1);
    expect(err.mock.calls[0][0]).toBe(
      '[stylo] styles.card was read on a themed definition. Call useStyles(styles) inside a component (or resolveStyles(styles, handle) outside React) and read .card on the result.',
    );
    expect(anyS.title).toBeUndefined();
    expect(err).toHaveBeenCalledTimes(2); // 다른 키는 다시 1회
    const other = createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg } }));
    expect((other as unknown as Record<string, unknown>).card).toBeUndefined();
    expect(err).toHaveBeenCalledTimes(3); // 다른 def는 다시 1회
    err.mockRestore();
  });

  test('symbol 키·allowlist 키 통과, instanceof 성립, RAW unwrap, Jest/console/await 프로브가 throw하지 않음', async () => {
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    const styles = createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg } }));
    const anyS = styles as unknown as Record<string | symbol, unknown>;
    expect(styles instanceof G.ThemedDef).toBe(true);
    expect(Array.isArray(anyS.slots)).toBe(true);
    expect(typeof anyS.factory).toBe('function');
    expect(anyS.then).toBeUndefined();
    expect(anyS.toJSON).toBeUndefined();
    expect(anyS.$$typeof).toBeUndefined();
    expect(anyS['@@__IMMUTABLE_ITERABLE__@@']).toBeUndefined();
    expect(anyS[Symbol.toStringTag]).toBeUndefined();
    expect(anyS[Symbol.iterator]).toBeUndefined();
    expect(anyS[RAW]).toBe(unwrap(styles));
    expect(types.isProxy(unwrap(styles))).toBe(false);
    expect(await styles).toBe(styles); // thenable 프로브
    expect(() => JSON.stringify(styles)).not.toThrow();
    expect(() => String(styles)).not.toThrow();
    expect(() => expect(styles).toEqual(expect.anything())).not.toThrow(); // pretty-format 프로브
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });

  test('spread된 def는 static passthrough + W2 경고 1회(객체당)', () => {
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    defineThemes({ light, dark }, 'light');
    const styles = createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg } }));
    const spread = { ...(styles as object) } as Record<string, unknown>;
    expect(Object.keys(spread)).toEqual(['factory', 'slots', 'canonical', 'meta']);
    expect(useStyles(spread)).toBe(spread);
    useStyles(spread);
    expect(err).toHaveBeenCalledTimes(1);
    expect(err.mock.calls[0][0]).toMatch(/spread ThemedSheet/);
    err.mockRestore();
  });

  test('Proxy를 통한 build/캐시 쓰기가 raw target에 반영된다', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const styles = createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg } }));
    const s = resolveStyles(styles, handles.light);
    expect(unwrap(styles).slots[0]!.sheet).toBe(s);
    expect(unwrap(styles).meta!.keys).toEqual(['card']);
  });
});
