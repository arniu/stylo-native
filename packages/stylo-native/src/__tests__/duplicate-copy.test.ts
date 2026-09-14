/** 패키지 중복 설치: Symbol.for 슬롯을 통해 두 번째 패키지 copy가 ThemedDef/ThemeHandle 클래스·store·카운터를 채택한다. */
import { light, dark } from './theme';
type Core = typeof import('../core/index');
type Main = typeof import('../index');

function load<T>(path: string): T {
  let m!: T;
  jest.isolateModules(() => {
    m = require(path);
  });
  return m;
}

describe('duplicate package copies', () => {
  test('copy A의 defineThemes + copy B의 createStyleSheet → A의 resolveStyles/useStyles에서 instanceof·slot 공유 성립', () => {
    const A = load<Core>('../core/index');
    A.__resetForTests();
    const B = load<Core>('../core/index');
    const mainA = load<Main>('../index');
    expect(A).not.toBe(B);
    const { handles, store } = A.defineThemes({ light, dark }, 'light');
    const defB = B.createStyleSheet((t) => ({ card: { backgroundColor: t.colors.bg } }));
    const s = A.resolveStyles(defB, handles.dark);
    expect(s.card).toEqual({ backgroundColor: '#000' });
    expect(B.resolveStyles(defB, handles.dark)).toBe(s);
    const hB = B.createTheme({ ...light }, 'fromB');
    expect(hB.i).toBe(2); // 같은 카운터
    store.set(hB); // A의 store가 B의 handle을 instanceof로 인정
    expect(store.get()).toBe(hB);
    expect(B.releaseTheme(handles.dark)).toBe(true);
    expect(mainA.useStyles).toBeDefined();
  });
});
