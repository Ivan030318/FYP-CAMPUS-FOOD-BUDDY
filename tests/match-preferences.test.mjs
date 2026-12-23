import assert from 'node:assert/strict';
import test from 'node:test';
import { canRetryInvite, canRediscoverMeal, buildMatchList, hasDiningPreferences, requestedBuddyIds, scoreMatch, specificFoods } from '../src/services/matchService.ts';
import { formatMealTime, MEAL_TIMES } from '../src/types/index.ts';

const student = {
  user_id: 'one', display_name: 'Student 1', blocked_users: [],
  food_preferences: ['Asian Food'], available_meal_times: ['Lunch'], dining_location: '',
};
const buddy = { ...student, user_id: 'two' };

test('cooldowns include the boundary and do not override pending, accepted or blocked states', () => {
  const now = Date.now(), day = 86_400_000;
  assert.equal(canRediscoverMeal(now - day + 1, now), false);
  assert.equal(canRediscoverMeal(now - day, now), true);
  assert.equal(canRediscoverMeal(undefined, now), false);
  assert.equal(canRediscoverMeal(undefined, now, now), false);
  assert.equal(canRediscoverMeal(now - 100, now, now - 101), false);
  assert.equal(canRediscoverMeal(now - 100, now, now - 10), true);
  const old = { requester_id: 'two', recipient_id: 'one', status: 'rejected', responded_at: now - 7 * day };
  assert.equal(canRetryInvite(old, now - 1), false);
  assert.equal(canRetryInvite(old, now), true);
  assert.deepEqual(requestedBuddyIds('one', [old]), []);
  for (const status of ['pending', 'accepted']) {
    assert.deepEqual(requestedBuddyIds('one', [{ ...old, status }]), ['two']);
  }
  assert.deepEqual(buildMatchList({ ...student, blocked_users: ['two'] }, [buddy]), []);
});

test('can find buddies with no saved dining spot', () => {
  assert.equal(hasDiningPreferences(student), true);
  assert.equal(hasDiningPreferences({ ...student, available_meal_times: [] }), false);
  assert.equal(hasDiningPreferences({ ...student, food_preferences: [] }), false);
  const [match] = buildMatchList(student, [buddy]);
  assert.equal(match.score, 100);
  assert.equal(match.sameDiningLocation, false);
});

test('no preference is valid but never supplies food points or a shared tag', () => {
  const flexible = { ...student, food_preferences: ['No Specific Preference'] };
  const dinner = { ...buddy, food_preferences: flexible.food_preferences, available_meal_times: ['Dinner'] };
  assert.equal(hasDiningPreferences(flexible), true);
  assert.deepEqual(specificFoods(flexible), []);
  const match = scoreMatch(flexible, dinner);
  assert.equal(match.score, 0);
  assert.deepEqual(match.sharedFoodPreferences, []);
  assert.deepEqual(match.sharedMealTimes, []);
  assert.deepEqual(buildMatchList(flexible, [dinner]), []);
  const [lunch] = buildMatchList(flexible, [{ ...dinner, available_meal_times: ['Lunch'] }]);
  assert.deepEqual(lunch.sharedMealTimes, ['Lunch']);
  assert.deepEqual(lunch.sharedFoodPreferences, []);
  assert.equal(lunch.score, scoreMatch(flexible, buddy).score);
});

test('old profiles mixing no preference with a real choice only score that choice', () => {
  const foods = ['No Specific Preference', 'Asian Food'];
  const match = scoreMatch({ ...student, food_preferences: foods }, { ...buddy, food_preferences: foods });
  assert.equal(match.score, 100);
  assert.deepEqual(match.sharedFoodPreferences, ['Asian Food']);
});

test('existing requests in either direction keep the pair out of Discover until withdrawn', () => {
  for (const status of ['pending', 'accepted', 'rejected']) {
    for (const [requester_id, recipient_id] of [['one', 'two'], ['two', 'one']]) {
      const ids = requestedBuddyIds('one', [{ requester_id, recipient_id, status }]);
      assert.deepEqual(buildMatchList(student, [buddy], ids), []);
    }
  }
  assert.equal(buildMatchList(student, [buddy], requestedBuddyIds('one', [])).length, 1);
  assert.deepEqual(buildMatchList({ ...student, blocked_users: ['two'] }, [student, buddy]), []);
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
