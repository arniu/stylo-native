import { render, screen } from '@testing-library/react-native';
import { ThemeProvider } from 'stylo-native';
import StaticScreen from '../app/static';
import { store } from '../src/theme';

test('static screen: useStyles identity and declared background pass', async () => {
  await render(
    <ThemeProvider store={store}>
      <StaticScreen />
    </ThemeProvider>,
  );
  expect(await screen.findByText('PASS')).toBeTruthy();
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');
});
