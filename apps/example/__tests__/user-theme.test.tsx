import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from 'stylo-native';
import UserThemeScreen from '../app/user-theme';
import { store } from '../src/theme';

// 테스트 간 store 상태가 새지 않도록 initial(light)로 되돌린다.
// RNTL의 자동 cleanup이 먼저 돌아 Provider가 이미 unmount된 뒤이므로, 이미 light면 부르지 않는다(구독자 0 경고 W19 회피).
afterEach(async () => {
  if (store.get().name !== 'light') await act(() => store.set('light'));
});

test('user-theme screen: createTheme applies a user accent, re-creating with the same name works, release returns to light', async () => {
  await render(
    <ThemeProvider store={store}>
      <UserThemeScreen />
    </ThemeProvider>,
  );
  expect(await screen.findByText('PASS')).toBeTruthy();
  expect(screen.getByText('theme: light')).toBeTruthy();

  // createTheme은 핸들러에서 호출되고 store.set(handle)로 전역 적용된다. 전역 카드와 scoped 카드 둘 다 사용자 accent를 보여준다.
  await fireEvent.press(screen.getByText('#ff3b30'));
  expect(await screen.findByText('theme: user-1')).toBeTruthy();
  expect(screen.getAllByText('accent: #ff3b30')).toHaveLength(2);
  expect(store.get().name).toBe('user-1');
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');

  // 같은 이름으로 다시 만들기: 기존 handle을 먼저 해제하므로 dev throw(W24)가 나지 않는다.
  await fireEvent.press(screen.getByText('#34c759'));
  expect(await screen.findAllByText('accent: #34c759')).toHaveLength(2);
  expect(store.get().name).toBe('user-1');
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');

  // initial theme은 해제할 수 없다: false를 돌려주고 dev 메시지(W4)를 낸다.
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    await fireEvent.press(screen.getByText('release initial'));
    expect(await screen.findByText('releaseTheme(initial): false')).toBeTruthy();
    expect(error).toHaveBeenCalledWith(expect.stringContaining('the initial theme cannot be released'));
  } finally {
    error.mockRestore();
  }
  expect(store.get().name).toBe('user-1');
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');

  // reset: light로 전환한 뒤 해제. handle.released === true.
  await fireEvent.press(screen.getByText('reset'));
  expect(await screen.findByText('theme: light')).toBeTruthy();
  expect(screen.getByText('last release: true')).toBeTruthy();
  expect(store.get().name).toBe('light');
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');
});
