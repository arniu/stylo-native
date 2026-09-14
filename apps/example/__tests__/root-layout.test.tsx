import { renderRouter, screen } from 'expo-router/testing-library';
import RootLayout from '../app/_layout';
import IndexScreen from '../app/index';
import { store } from '../src/theme';

test('root layout renders the index and store.initial is light', async () => {
  await renderRouter({ _layout: RootLayout, index: IndexScreen }, { initialUrl: '/' });
  expect(await screen.findByText('theme-switch')).toBeTruthy();
  expect(store.initial.name).toBe('light');
});
