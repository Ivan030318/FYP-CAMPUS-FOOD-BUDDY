import assert from 'node:assert/strict';
import test from 'node:test';
import { mealPreferences, rankForTwo } from '../src/services/mealSuggestions.ts';

const cafe = (name, distance, other, extra = {}) => ({ id: name, name, distance, other, ...extra });
const rank = (places, foods = []) => rankForTwo(places, foods, 2000, place => place.other);
const names = rows => rows.map(row => row.place.name);

test('joint picks favour overlap, then shared foods, then the shorter worst trip', () => {
  const places = [
    cafe('Closest Sushi', 20, 2001), cafe('Local Cafe', 200, 900),
    cafe('Thai Kitchen', 150, 2000), cafe('Sushi', 1100, 1200),
  ];
  const picks = rank(places, ['Asian Food']);
  assert.deepEqual(names(picks), ['Sushi', 'Thai Kitchen', 'Local Cafe', 'Closest Sushi']);
  assert.equal(picks[0].reason, 'Near both · Asian');
  assert.equal(picks[2].reason, 'Near both');
  assert.equal(picks[3].reason, 'Asian');
  assert.deepEqual(places.map(p => p.name), ['Closest Sushi', 'Local Cafe', 'Thai Kitchen', 'Sushi']);
  assert.equal('other' in picks[0], false);
});

test('with no shared area, only actual cuisine hints affect nearest ordering', () => {
  const list = [cafe('Other', 50), cafe('Kitchen', 80, undefined, { cuisine: 'italian;seafood' })];
  assert.deepEqual(names(rankForTwo(list, [], 2000)), ['Other', 'Kitchen']);
  const result = rankForTwo(list, ['Western Food', 'Seafood'], 2000);
  assert.equal(result[0].reason, 'Western · Seafood');
  assert.equal(result[1].reason, '');
  assert.equal(rank([cafe('Somewhere', 2001, 5)])[0].reason, '');
});

test('one flexible buddy accepts specific choices, missing or incompatible preferences do not match', () => {
  const any = ['No Specific Preference'];
  assert.deepEqual(mealPreferences(any, ['Seafood']), ['Seafood']);
  assert.deepEqual(mealPreferences(any, any), []);
  assert.deepEqual(mealPreferences([], ['Asian Food']), []);
  assert.deepEqual(mealPreferences(['Asian Food'], ['Western Food']), []);
  assert.deepEqual(mealPreferences(['Halal Food', 'Seafood'], ['Seafood', 'Western Food']), ['Seafood']);
});

test('dietary hints require explicit positive map tags, never just names', () => {
  const rows = rank([
    cafe('Non-Halal Vegetarian Cafe', 10, undefined),
    cafe('A', 30, undefined, { halal: 'no', vegetarian: 'only' }),
    cafe('B', 40, undefined, { halal: 'yes', vegetarian: 'no' }),
  ], ['Vegetarian Food', 'Halal Food']);
  assert.deepEqual(rows.map(r => r.reason), ['Vegetarian', 'Halal', '']);
});
