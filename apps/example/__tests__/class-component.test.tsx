import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from 'stylo-native';
import ClassComponentScreen from '../app/class-component';
import { store } from '../src/theme';

afterEach(async () => {
  if (store.get().name !== 'light') await act(() => store.set('light'));
});

test('class-component screen: contextType + resolveStyles follows store.set', async () => {
  await render(
    <ThemeProvider store={store}>
      <ClassComponentScreen />
    </ThemeProvider>,
  );
  expect(await screen.findByText('PASS')).toBeTruthy();
  expect(screen.getByText('context theme: light')).toBeTruthy();

  // Provider가 Context 값을 바꾸면 class component도 this.context로 새 handle을 받아 재렌더된다.
  await act(() => store.set('dark'));
  expect(await screen.findByText('context theme: dark')).toBeTruthy();
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');

  await fireEvent.press(screen.getByText('light'));
  expect(await screen.findByText('context theme: light')).toBeTruthy();
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');
});
