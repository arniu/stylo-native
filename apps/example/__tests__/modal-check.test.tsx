import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from 'stylo-native';
import ModalCheckScreen from '../app/modal-check';
import { store } from '../src/theme';

afterEach(async () => {
  if (store.get().name !== 'light') await act(() => store.set('light'));
});

// jest preset의 Modal mock은 visible이 false가 아니면 children을 렌더하므로 모달 안 소비자를 그대로 조회할 수 있다.
test('modal-check screen: a useStyles consumer inside Modal follows store.set while the modal is open', async () => {
  await render(
    <ThemeProvider store={store}>
      <ModalCheckScreen />
    </ThemeProvider>,
  );
  expect(await screen.findByText('PENDING')).toBeTruthy();
  expect(screen.queryByText('modal card: #f2f2f2')).toBeNull();

  await fireEvent.press(screen.getByText('open modal'));
  expect(await screen.findByText('modal card: #f2f2f2')).toBeTruthy();
  expect(await screen.findByText('PASS')).toBeTruthy();

  // 모달이 열린 채 전환: 모달 안 소비자가 새 theme의 card 색으로 갱신돼야 한다.
  await act(() => store.set('dark'));
  expect(await screen.findByText('modal card: #1e1e1e')).toBeTruthy();
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');

  // 모달 안 버튼으로 되돌리기.
  await fireEvent.press(screen.getByText('light'));
  expect(await screen.findByText('modal card: #f2f2f2')).toBeTruthy();
  expect(screen.getByTestId('result')).toHaveTextContent('PASS');

  await fireEvent.press(screen.getByText('close'));
  expect(await screen.findByText('PASS')).toBeTruthy();
  expect(screen.queryByText('close')).toBeNull();
});
