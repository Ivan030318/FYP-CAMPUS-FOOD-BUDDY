import assert from 'node:assert/strict';
import test from 'node:test';
import { buildMatchList, hasDiningPreferences, scoreMatch } from '../src/services/matchService.ts';
import { formatMealTime, MEAL_TIMES } from '../src/types/index.ts';

const student = {
  user_id: 'one', display_name: 'Student 1', blocked_users: [],
  food_preferences: ['Asian Food'], available_meal_times: ['Lunch'], dining_location: '',
};
const buddy = { ...student, user_id: 'two' };

test('can find buddies with no saved dining spot', () => {
  assert.equal(hasDiningPreferences(student), true);
  assert.equal(hasDiningPreferences({ ...student, available_meal_times: [] }), false);
  assert.equal(hasDiningPreferences({ ...student, food_preferences: [] }), false);
  const [match] = buildMatchList(student, [buddy]);
  assert.equal(match.score, 100);
  assert.equal(match.sameDiningLocation, false);
});

test('location contributes only if both profiles specify it', () => {
  const current = { ...student, dining_location: ' MMU Food Court ' };
  assert.equal(scoreMatch(current, { ...buddy, dining_location: 'mmu food court' }).score, 100);
  assert.equal(scoreMatch(current, { ...buddy, dining_location: 'Another place' }).score, 80);
  assert.equal(scoreMatch(current, { ...buddy, dining_location: ' ' }).score, 100);
});

test('expanded meal choices participate in matching without changing existing values', () => {
  assert.deepEqual(MEAL_TIMES.map(formatMealTime), [
    'Breakfast', 'Brunch', 'Lunch', 'Late lunch', 'Tea break', 'Dinner', 'Supper',
  ]);
  for (const time of ['Brunch', 'Late Lunch', 'Supper', 'Tea Break / Afternoon Snack']) {
    assert.ok(MEAL_TIMES.includes(time));
    const [sameTime] = buildMatchList(
      { ...student, available_meal_times: [time] },
      [{ ...buddy, available_meal_times: [time] }],
    );
    assert.deepEqual(sameTime.sharedMealTimes, [time]);
    assert.equal(sameTime.score, 100);
  }
  assert.deepEqual(scoreMatch(
    { ...student, available_meal_times: ['Late Lunch'] },
    { ...buddy, available_meal_times: ['Lunch'] },
  ).sharedMealTimes, []);
});
