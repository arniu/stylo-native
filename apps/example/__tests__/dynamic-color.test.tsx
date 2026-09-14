import { render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { ThemeProvider } from 'stylo-native';
import DynamicColorScreen from '../app/dynamic-color';
import { store } from '../src/theme';

// jest.config.js가 이 파일을 iOS preset과 Android preset 양쪽에서 돌린다. 화면은 Platform.OS로 토큰을 고르므로 여기서도 같은 값으로 분기한다.
test(`dynamic-color screen (${Platform.OS}): the platform token is in the sheet untouched`, async () => {
  await render(
    <ThemeProvider store={store}>
      <DynamicColorScreen />
    </ThemeProvider>,
  );
  expect(await screen.findByText('PASS')).toBeTruthy();
  expect(screen.getByText(`platform: ${Platform.OS}`)).toBeTruthy();

  // iOS: DynamicColorIOS 토큰({ dynamic: { light, dark } }). Android: PlatformColor 토큰({ resource_paths: [...] }).
  const token = Platform.OS === 'ios' ? /"dynamic"/ : /"resource_paths"/;
  expect(screen.getByText(/^surface token: /)).toHaveTextContent(token);
  expect(screen.getByText(/^label token: /)).toHaveTextContent(token);
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');
});
