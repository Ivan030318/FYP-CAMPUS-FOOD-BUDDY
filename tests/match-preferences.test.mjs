import assert from 'node:assert/strict';
import test from 'node:test';
import { canRetryInvite, canRediscoverMeal, buildMatchList, areaLifetime, approximateArea, distanceKm, hasDiningPreferences, requestedBuddyIds, scoreMatch, specificFoods } from '../src/services/matchService.ts';
import { formatMealTime, MEAL_TIMES } from '../src/types/index.ts';

const student = {
  user_id: 'one', display_name: 'Student 1', blocked_users: [],
  food_preferences: ['Asian Food'], available_meal_times: ['Lunch'], dining_location: '',
};
const buddy = { ...student, user_id: 'two' };
const campus = { campus: 'cyberjaya', updatedAt: 1 };
const localAreas = new Map([['one', campus], ['two', campus]]);
const nearby = (me, list, excluded) => buildMatchList(me, list, localAreas, 5, excluded);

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
  assert.deepEqual(nearby({ ...student, blocked_users: ['two'] }, [buddy]), []);
});

test('can find buddies with no saved dining spot', () => {
  assert.equal(hasDiningPreferences(student), true);
  assert.equal(hasDiningPreferences({ ...student, available_meal_times: [] }), false);
  assert.equal(hasDiningPreferences({ ...student, food_preferences: [] }), false);
  const [match] = nearby(student, [buddy]);
  assert.equal(match.score, 100);
  assert.equal(match.sameDiningLocation, false);
});

test('no preference is valid but never supplies food points or a shared tag', () => {
  const flexible = { ...student, food_preferences: ['No Specific Preference'] };
  const dinner = { ...buddy, food_preferences: flexible.food_preferences, available_meal_times: ['Dinner'] };
  assert.equal(hasDiningPreferences(flexible), true);
  assert.deepEqual(specificFoods(flexible), []);
  const match = scoreMatch(flexible, dinner, 0);
  assert.equal(match.score, 22);
  assert.deepEqual(match.sharedFoodPreferences, []);
  assert.deepEqual(match.sharedMealTimes, []);
  assert.deepEqual(nearby(flexible, [dinner]), []);
  const [lunch] = nearby(flexible, [{ ...dinner, available_meal_times: ['Lunch'] }]);
  assert.deepEqual(lunch.sharedMealTimes, ['Lunch']);
  assert.deepEqual(lunch.sharedFoodPreferences, []);
  assert.equal(lunch.score, scoreMatch(flexible, buddy, 0).score);
});

test('old profiles mixing no preference with a real choice only score that choice', () => {
  const foods = ['No Specific Preference', 'Asian Food'];
  const match = scoreMatch({ ...student, food_preferences: foods }, { ...buddy, food_preferences: foods }, 0);
  assert.equal(match.score, 100);
  assert.deepEqual(match.sharedFoodPreferences, ['Asian Food']);
});

test('existing requests in either direction keep the pair out of Discover until withdrawn', () => {
  for (const status of ['pending', 'accepted', 'rejected']) {
    for (const [requester_id, recipient_id] of [['one', 'two'], ['two', 'one']]) {
      const ids = requestedBuddyIds('one', [{ requester_id, recipient_id, status }]);
      assert.deepEqual(nearby(student, [buddy], ids), []);
    }
  }
  assert.equal(nearby(student, [buddy], requestedBuddyIds('one', [])).length, 1);
  assert.deepEqual(nearby({ ...student, blocked_users: ['two'] }, [student, buddy]), []);
});

test('location contributes only if both profiles specify it', () => {
  const current = { ...student, dining_location: ' Main Food Court ' };
  assert.equal(scoreMatch(current, { ...buddy, dining_location: 'main food court' }, 0).score, 100);
  assert.equal(scoreMatch(current, { ...buddy, dining_location: 'Another place' }, 0).score, 90);
  assert.equal(scoreMatch(current, { ...buddy, dining_location: ' ' }, 0).score, 100);
});

test('expanded meal choices participate in matching without changing existing values', () => {
  assert.deepEqual(MEAL_TIMES.map(formatMealTime), [
    'Breakfast', 'Brunch', 'Lunch', 'Late lunch', 'Tea break', 'Dinner', 'Supper',
  ]);
  for (const time of ['Brunch', 'Late Lunch', 'Supper', 'Tea Break / Afternoon Snack']) {
    assert.ok(MEAL_TIMES.includes(time));
    const [sameTime] = nearby(
      { ...student, available_meal_times: [time] },
      [{ ...buddy, available_meal_times: [time] }],
    );
    assert.deepEqual(sameTime.sharedMealTimes, [time]);
    assert.equal(sameTime.score, 100);
  }
  assert.deepEqual(scoreMatch(
    { ...student, available_meal_times: ['Late Lunch'] },
    { ...buddy, available_meal_times: ['Lunch'] }, 0,
  ).sharedMealTimes, []);
});

test('previously saved locations display distance only, just like fresh GPS matches', () => {
  const here = { ...approximateArea(2.926, 101.642), updatedAt: Date.now() };
  for (const area of [campus, here]) {
    const [match] = buildMatchList(student, [buddy], new Map([['one', here], ['two', area]]), 1);
    assert.equal(match.areaLabel, 'Under 1 km away');
  }
});

test('missing, expired, invalid and distant areas never qualify, even after rediscovery', () => {
  const now = Date.now();
  const lookup = (from, to) => buildMatchList(student, [{ ...buddy, discover_again_at: now }],
    new Map([['one', from], ['two', to]]), 10, [], now);
  const stale = { ...approximateArea(2.926, 101.642), updatedAt: now - areaLifetime };
  for (const area of [undefined, stale, { ...stale, updatedAt: now, latCell: 1.2 },
      { campus: 'melaka', updatedAt: now }, { campus: 'unknown' }]) {
    assert.deepEqual(lookup(campus, area), []);
    assert.deepEqual(lookup(area, campus), []);
  }
  assert.equal(lookup(campus, { ...stale, updatedAt: stale.updatedAt + 1 }).length, 1);
});

test('radius uses unrounded distances, proximity changes ranking and GPS is quantised', () => {
  const here = { ...approximateArea(2.92537, 101.64021), updatedAt: Date.now() };
  assert.deepEqual(Object.keys(here).sort(), ['latCell', 'lonCell', 'updatedAt']);
  assert.throws(() => approximateArea(NaN, 101));
  assert.ok(distanceKm(here, campus) < 0.4);
  const areas = new Map([['one', here]]);
  const people = [12, 8, 4, 1].map(offset => {
    const user_id = String(offset);
    areas.set(user_id, { ...here, latCell: here.latCell + offset });
    return { ...buddy, user_id };
  });
  for (const [radius, count] of [[1, 1], [3, 2], [5, 3], [10, 4]]) {
    const matches = buildMatchList(student, people, areas, radius);
    assert.deepEqual(matches.map(m => m.profile.user_id), ['1','4','8','12'].slice(0, count));
    assert.ok(matches.every((m, i) => m.distanceKm <= radius && (!i || matches[i - 1].score > m.score)));
  }
});

test('location and restaurant cannot replace all shared preferences', () => {
  const me = { ...student, dining_location: 'Cafe' };
  assert.deepEqual(nearby(me, [{ ...buddy, dining_location: 'Cafe', available_meal_times: ['Dinner'], food_preferences: ['Seafood'] }]), []);
});
