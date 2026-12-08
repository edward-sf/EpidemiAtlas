import { expect, test } from 'vitest';
import {
  classIndex,
  divergingBenchmark,
  rampFor,
  sequentialAdverse,
  sequentialProtective,
} from '../../src/lib/color-scales';

test('classIndex counts breaks strictly below the value', () => {
  expect(classIndex(13.82, [13.82, 14.16, 15.92, 18.86])).toBe(0);
  expect(classIndex(13.83, [13.82, 14.16, 15.92, 18.86])).toBe(1);
  expect(classIndex(99, [13.82, 14.16, 15.92, 18.86])).toBe(4);
});

test('ramps', () => {
  expect(rampFor('adverse')).toBe(sequentialAdverse);
  expect(rampFor('protective')).toBe(sequentialProtective);
  for (const r of [sequentialAdverse, sequentialProtective, divergingBenchmark]) expect(r).toHaveLength(5);
});
