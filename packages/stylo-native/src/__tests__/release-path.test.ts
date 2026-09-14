/** __DEV__ = false 경로: Proxy·freeze·dev 메시지가 존재하지 않는다(dev/release 분리 테스트). */
import { types } from 'node:util';
import { light, dark } from './theme';

type Core = typeof import('../core/index');

function loadRelease(): Core {
  let core!: Core;
  jest.isolateModules(() => {
    (globalThis as { __DEV__?: boolean }).__DEV__ = false;
    core = require('../core/index');
    core.__resetForTests();
  });
  return core;
}
afterEach(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = true;
});

describe('release path (__DEV__ = false)', () => {
  test('themed def는 raw 인스턴스(Proxy 없음), sheet 컨테이너 non-frozen, W1/W15 없음', () => {
    const core = loadRelease();
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { handles } = core.defineThemes({ light, dark }, 'light');
    const styles = core.createStyleSheet((t) => ({
      card: { backgroundColor: t.colors.bg },
      v: core.variants({ axes: { tone: { a: { width: 1 }, b: { width: 2 } } } }),
      fn: () => ({ width: 3 }),
    }));
    expect(types.isProxy(styles)).toBe(false);
    expect((styles as unknown as { card: unknown }).card).toBeUndefined(); // 경고 없이 undefined(키가 없음)
    const s = core.resolveStyles(styles, handles.light);
    expect(Object.isFrozen(s)).toBe(false);
    expect(Object.isFrozen(s.fn())).toBe(false);
    expect((s.v as (a: object) => object)({ tone: 'zzz' })).toEqual({ width: 1 });
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });

  test('release에서 released handle 선택은 detached build만(메시지 없음), releaseTheme(current)는 false', () => {
    const core = loadRelease();
    const err = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { handles, store } = core.defineThemes({ light, dark }, 'light');
    const styles = core.createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg } }));
    const h = core.createTheme({ ...light });
    core.releaseTheme(h);
    expect(core.resolveStyles(styles, h)).not.toBe(core.resolveStyles(styles, h));
    expect(core.releaseTheme(handles.light)).toBe(false);
    store.set('nope' as never);
    expect(err).not.toHaveBeenCalled();
    err.mockRestore();
  });
});
