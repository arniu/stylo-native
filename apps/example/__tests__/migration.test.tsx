import { act, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from 'stylo-native';
import MigrationScreen from '../app/migration';
import { store } from '../src/theme';

afterEach(async () => {
  if (store.get().name !== 'light') await act(() => store.set('light'));
});

test('migration screen: StyleSheet.create + useContext + useMemo and createStyleSheet + useStyles give the same values', async () => {
  await render(
    <ThemeProvider store={store}>
      <MigrationScreen />
    </ThemeProvider>,
  );
  expect(await screen.findByText('PASS')).toBeTruthy();
  expect(screen.getByText('before')).toBeTruthy();
  expect(screen.getByText('after')).toBeTruthy();

  // theme이 바뀌어도 두 패턴은 같은 입력을 받으므로 같은 값을 낸다.
  await act(() => store.set('dark'));
  expect(await screen.findByText('theme: dark')).toBeTruthy();
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');

  // Provider가 아직 mount된 동안 되돌린다(unmount 뒤의 store.set은 W19).
  await act(() => store.set('light'));
  expect(await screen.findByText('theme: light')).toBeTruthy();
});
