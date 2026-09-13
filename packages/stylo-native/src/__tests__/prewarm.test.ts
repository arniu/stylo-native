import { createStyleSheet, defineThemes, variants, resolveStyles, prewarm, __resetForTests } from '../core/index';
import { unwrap } from '../core/dev';
import { light, dark } from './theme';

beforeEach(() => __resetForTests());

describe('prewarm', () => {
  test('defs 생략 = 살아있는 모든 정의의 slot을 build(멱등), variant entry는 채우지 않음', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const a = createStyleSheet((t) => ({ x: { color: t.colors.fg } }));
    const b = createStyleSheet((t) => ({ v: variants({ axes: { on: { true: { color: t.colors.fg } } } }) }));
    const fa = jest.spyOn(a, 'factory');
    const fb = jest.spyOn(b, 'factory');
    prewarm(handles.dark);
    expect(fa).toHaveBeenCalledTimes(2); // canonical(initial) 먼저 + dark
    expect(fb).toHaveBeenCalledTimes(2);
    expect(unwrap(a).slots[handles.dark.i]!.handle).toBe(handles.dark);
    expect(unwrap(b).slots[handles.dark.i]!.tables[0].entries.filter((e) => e !== undefined)).toEqual([]);
    prewarm(handles.dark);
    expect(fa).toHaveBeenCalledTimes(2); // 멱등
    expect(resolveStyles(a, handles.dark)).toBe(unwrap(a).slots[handles.dark.i]!.sheet);
  });

  test('defs 지정 = 그 def만(dev Proxy는 unwrap)', () => {
    const { handles } = defineThemes({ light, dark }, 'light');
    const a = createStyleSheet((t) => ({ x: { color: t.colors.fg } }));
    const b = createStyleSheet((t) => ({ y: { color: t.colors.bg } }));
    const fb = jest.spyOn(b, 'factory');
    prewarm(handles.dark, [a]);
    expect(unwrap(a).slots[handles.dark.i]).toBeDefined();
    expect(unwrap(b).slots.length).toBe(0);
    expect(fb).not.toHaveBeenCalled();
  });
});
