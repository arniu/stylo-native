import { useContext } from 'react';
import { G } from '../core/global';
import type { StyloTheme } from '../core/types';
import { ThemeContext } from './context';

/** = (useContext(ThemeContext) ?? store.initial).theme */
export function useTheme(): StyloTheme {
  const h = useContext(ThemeContext);
  return (h === null ? G.store!.initial : h).theme;
}
