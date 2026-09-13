import { StyleSheet } from 'react-native';
import { createStyleSheet, defineThemes, variants, resolveStyles, __resetForTests } from '../core/index';
import { light, dark } from './theme';

beforeEach(() => __resetForTests());

describe('variants', () => {
  test('mixed-radix index 정확성(boolean 합성·기본 false·enum 첫값·defaults)', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const styles = createStyleSheet((t) => ({
      button: variants({
        base: { borderRadius: 8 },
        axes: {
          tone: { primary: { backgroundColor: t.colors.accent }, ghost: { borderWidth: 1 } },
          size: { sm: { height: 32 }, md: { height: 40 } },
          disabled: { true: { opacity: 0.4 } },
        },
        defaults: { size: 'md' },
      }),
    }));
    const s = resolveStyles(styles, handles.light);
    expect(s.button()).toEqual({ borderRadius: 8, backgroundColor: '#06f', height: 40 });
    expect(s.button({})).toBe(s.button());
    expect(s.button({ disabled: false })).toBe(s.button());
    expect(s.button({ tone: 'primary', size: 'md', disabled: false })).toBe(s.button());
    expect(s.button({ disabled: true })).toEqual({ borderRadius: 8, backgroundColor: '#06f', height: 40, opacity: 0.4 });
    expect(s.button({ tone: 'ghost', size: 'sm' })).toEqual({ borderRadius: 8, borderWidth: 1, height: 32 });
    expect(s.button({ tone: 'ghost', size: 'sm' })).toBe(s.button({ size: 'sm', tone: 'ghost' })); // 순서 무관
    // 축 순서 적용: 뒤 축이 앞 축을 덮는다
    const styles2 = createStyleSheet({
      x: variants({ axes: { a: { one: { width: 1 }, two: { width: 2 } }, b: { true: { width: 9 } } } }),
    });
    expect(styles2.x({ a: 'two', b: true })).toEqual({ width: 9 });
    expect(styles2.x({ a: 'two' })).toEqual({ width: 2 });
  });

  test('entry는 index별 lazy(holey)이고 identity가 (def, handle, index)당 고정, 렌더된 조합만 생성', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const styles = createStyleSheet(() => ({
      v: variants({ axes: { tone: { a: { width: 1 }, b: { width: 2 } }, on: { true: { height: 1 } } } }),
    }));
    const spy = jest.spyOn(StyleSheet, 'create');
    const s = resolveStyles(styles, handles.light);
    const createCallsAfterBuild = spy.mock.calls.length; // buildSheet의 plain create 1회
    const e1 = s.v({ tone: 'b', on: true });
    expect(spy.mock.calls.length).toBe(createCallsAfterBuild + 1);
    expect(spy.mock.calls[createCallsAfterBuild][0]).toEqual({ e: { width: 2, height: 1 } });
    expect(s.v({ tone: 'b', on: true })).toBe(e1);
    expect(spy.mock.calls.length).toBe(createCallsAfterBuild + 1); // warm path: create 재호출 없음
    expect(Object.isFrozen(e1)).toBe(true);
    spy.mockRestore();
  });

  test('theme 간 entry dedupe: canonical 같은 index와 구조 동일하면 공유', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const styles = createStyleSheet((t) => ({
      v: variants({ base: { height: 1 }, axes: { tone: { plain: {}, accent: { color: t.colors.accent } } } }),
    }));
    const sDark = resolveStyles(styles, handles.dark);
    const sLight = resolveStyles(styles, handles.light);
    expect(sDark.v({ tone: 'plain' })).toBe(sLight.v({ tone: 'plain' }));
    expect(sDark.v({ tone: 'accent' })).not.toBe(sLight.v({ tone: 'accent' }));
    expect(sDark.v({ tone: 'accent' })).toEqual({ height: 1, color: '#6af' });
  });

  test('release 경로: 미선언 값은 default ordinal(경고 없음), 모르는 키 무시', () => {
    const styles = createStyleSheet({ v: variants({ axes: { tone: { a: { width: 1 }, b: { width: 2 } } } }) });
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect((styles.v as (a: object) => object)({ tone: 'zzz', extra: 1 })).toEqual({ width: 1 });
    expect(spy).toHaveBeenCalledTimes(1); // dev: W15 1회
    expect((styles.v as (a: object) => object)({ tone: 'zzz' })).toEqual({ width: 1 });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
