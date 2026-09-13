// Phase 6 벤치 하네스 진입점. 시나리오는 이 배열에 등록한다(App.tsx가 id로 선택해 렌더).
import type { ComponentType } from 'react';
import { BenchScreen } from './bench/BenchScreen';
import { SmokeScreen } from './smoke/SmokeScreen';

export interface Scenario {
  readonly id: string;
  readonly title: string;
  readonly Component: ComponentType;
}

export const scenarios: readonly Scenario[] = [
  { id: 'smoke', title: 'Smoke', Component: SmokeScreen },
  { id: 'bench', title: 'Bench', Component: BenchScreen },
];
