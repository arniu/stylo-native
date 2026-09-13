import { StyleSheet } from 'react-native';
import { createStyleSheet, variants, __resetForTests } from '../core/index';

beforeEach(() => __resetForTests());

describe('static sheet', () => {
  test('identity == input object (StyleSheet.create 결과 그대로)', () => {
    const input = { row: { flexDirection: 'row' as const }, gap: { width: 8 } };
    const s = createStyleSheet(input);
    expect(s).toBe(input);
    expect(s.row).toBe(input.row);
    expect(s.row.flexDirection).toBe('row');
    // RN dev: 값은 freeze (StyleSheet.create와 동일)
    expect(Object.isFrozen(s.row)).toBe(StyleSheet.create({ a: { width: 1 } }).a && Object.isFrozen(StyleSheet.create({ a: { width: 1 } }).a));
  });

  test('variants marker가 있으면 plain 키 부분집합만 StyleSheet.create에 넘기고 marker는 closure로 교체', () => {
    const spy = jest.spyOn(StyleSheet, 'create');
    const input = {
      row: { flexDirection: 'row' as const },
      button: variants({ base: { height: 40 }, axes: { tone: { primary: { opacity: 1 }, ghost: { opacity: 0.5 } } } }),
    };
    const s = createStyleSheet(input);
    expect(s).toBe(input);
    expect(typeof s.button).toBe('function');
    expect(spy).toHaveBeenCalledTimes(1);
    const arg = spy.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(arg)).toEqual(['row']);
    expect(arg.row).toBe(input.row);
    spy.mockRestore();
    const p = s.button({ tone: 'ghost' });
    expect(p).toEqual({ height: 40, opacity: 0.5 });
    expect(s.button({ tone: 'ghost' })).toBe(p);
    expect(s.button()).toEqual({ height: 40, opacity: 1 });
    expect(Object.isFrozen(p)).toBe(true); // V1: entry 1개짜리 StyleSheet.create({e}).e → dev freeze
  });

  test('marker 없는 static sheet는 StyleSheet.create(obj) 1회 그대로', () => {
    const spy = jest.spyOn(StyleSheet, 'create');
    const input = { a: { width: 1 } };
    createStyleSheet(input);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toBe(input);
    spy.mockRestore();
  });
});
