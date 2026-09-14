import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from 'stylo-native';
import ThemedScreen from '../app/themed';
import { store } from '../src/theme';

test('themed screen: background matches theme and sheet identity holds across re-renders', async () => {
  await render(
    <ThemeProvider store={store}>
      <ThemedScreen />
    </ThemeProvider>,
  );
  expect(await screen.findByText('PASS')).toBeTruthy();

  await fireEvent.press(screen.getByText('re-render'));
  await fireEvent.press(screen.getByText('re-render'));
  expect(await screen.findByText('re-renders: 2')).toBeTruthy();
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');
});
