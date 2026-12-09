import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyArrival } from '../src/services/arrivalStatus.ts';
import { mealDecision, readMealPlan, restaurantOptions } from '../src/services/mealPlan.ts';

const cafe = { name: 'Campus Cafe', latitude: 2.927, longitude: 101.642 };
const court = { name: 'Food Court', latitude: 2.929, longitude: 101.643 };
const proposal = { venueId: 'meetup-1', proposedBy: 'alex', status: 'pending', options: [cafe, court] };

test('builds up to three distinct valid options and removes picker-only data', () => {
  const result = restaurantOptions([
    { ...cafe, name: ' Campus Cafe ', distance: 30 },
    { ...cafe, name: 'CAMPUS CAFE' },
    { ...court, latitude: NaN },
    court, { ...cafe, name: 'Tea Shop' }, { ...court, name: 'Other spot' },
  ]);
  assert.deepEqual(result, [cafe, court, { ...cafe, name: 'Tea Shop' }]);
});

test('the recipient may choose any proposed place or decline; the proposer cannot confirm', () => {
  const plan = readMealPlan(proposal);
  assert.equal(plan.restaurant, null);
  assert.equal(mealDecision(plan, 'alex', 0), null);
  assert.equal(mealDecision(plan, 'sam', 2), null);
  assert.deepEqual(mealDecision(plan, 'sam', 1), { status: 'confirmed', restaurant: court });
  assert.deepEqual(mealDecision(plan, 'sam', null), { status: 'declined' });
});

test('arrival is calculated against only the confirmed option', () => {
  const plan = readMealPlan({ ...proposal, ...mealDecision(readMealPlan(proposal), 'sam', 1) });
  assert.deepEqual(plan.restaurant, court);
  assert.equal(classifyArrival(plan.restaurant, { ...cafe, accuracy: 5 }), 'away');
  assert.equal(classifyArrival(plan.restaurant, { ...court, accuracy: 5 }), 'nearby');
  assert.equal(readMealPlan({ ...proposal, status: 'confirmed' }).restaurant, null);
  assert.equal(readMealPlan({ ...proposal, status: 'confirmed', restaurant: { ...cafe, longitude: 0 } }).restaurant, null);
});

test('existing one-restaurant proposals and arrival plans remain usable', () => {
  const legacy = { venueId: 'old-meetup', proposedBy: 'alex', status: 'pending', ...cafe };
  assert.deepEqual(readMealPlan(legacy).options, [cafe]);
  const decision = mealDecision(readMealPlan(legacy), 'sam', 0);
  assert.deepEqual(decision, { status: 'confirmed' });
  assert.deepEqual(readMealPlan({ ...legacy, ...decision }).restaurant, cafe);
});
