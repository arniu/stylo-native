import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from 'stylo-native';
import ThemeSwitchScreen from '../app/theme-switch';
import { store } from '../src/theme';

// 테스트 간 store 상태가 새지 않도록 initial(light)로 되돌린다.
// RNTL의 자동 cleanup이 먼저 돌아 Provider가 이미 unmount된 뒤이므로, 이미 light면 부르지 않는다(구독자 0 경고 W19 회피).
afterEach(async () => {
  if (store.get().name !== 'light') await act(() => store.set('light'));
});

test('theme-switch screen: store.set switches the theme and the self-check still passes', async () => {
  await render(
    <ThemeProvider store={store}>
      <ThemeSwitchScreen />
    </ThemeProvider>,
  );
  expect(await screen.findByText('PASS')).toBeTruthy();
  expect(screen.getByText('theme: light')).toBeTruthy();

  await act(() => store.set('dark'));
  expect(await screen.findByText('theme: dark')).toBeTruthy();
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');

  await fireEvent.press(screen.getByText('light'));
  expect(await screen.findByText('theme: light')).toBeTruthy();
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');
});
