import { fillIntoListUsing } from '../src/common/general-helpers';

describe('fillIntoListUsing', () => {
  test('clamps to zero when at capacity', () => {
    const result = [1, 2, 3];

    fillIntoListUsing(result, [4, 5], 3, 3);

    expect(result).toEqual([1, 2, 3]);
  });

  test('clamps to zero when already over capacity', () => {
    const result = [1, 2, 3, 4];

    fillIntoListUsing(result, [5, 6], 3, 3);

    expect(result).toEqual([1, 2, 3, 4]);
  });

  test('respects per-call maxSlots when capacity allows more', () => {
    const result = [1];

    fillIntoListUsing(result, [2, 3, 4], 1, 3);

    expect(result).toEqual([1, 2]);
  });

  test('respects remaining capacity when maxSlots is large', () => {
    const result = [1];

    fillIntoListUsing(result, [2, 3, 4, 5], 5, 3);

    expect(result).toEqual([1, 2, 3]);
  });

  test('does nothing when maxSlots is zero', () => {
    const result = [1];

    fillIntoListUsing(result, [2, 3], 0, 5);

    expect(result).toEqual([1]);
  });

  test('does nothing when provider list is empty', () => {
    const result = [1];

    fillIntoListUsing(result, [], 3, 5);

    expect(result).toEqual([1]);
  });

  test('preserves provider order and fills up to remaining capacity', () => {
    const result: number[] = [];

    fillIntoListUsing(result, [5, 4, 3], 2, 2);

    expect(result).toEqual([5, 4]);
  });
});
