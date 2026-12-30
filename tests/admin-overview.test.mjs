import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchReports, searchSuspensions, reportActivity } from '../src/services/adminOverview.ts';

const names = { a: { display_name: 'Sam Tan' }, b: { display_name: 'Alex Lee' } };
const report = { reporter_id: 'a', reported_user_id: 'b', report_id: 'a_b', reason: 'Missed lunch', status: 'pending' };

test('search uses both students, the reason and IDs, including when a profile is absent', () => {
  const list = [report];
  assert.deepEqual(searchReports(list, names, '  ALeX   lunch Tan  '), list);
  assert.deepEqual(searchReports(list, names, 'dinner'), []);
  assert.deepEqual(searchReports(list, {}, 'A_B'), list);
  const accounts = [{ user_id: 'a', reason: 'Spam messages' }];
  assert.deepEqual(searchSuspensions(accounts, names, 'spam sam'), accounts);
  assert.deepEqual(searchSuspensions(accounts, names, 'Alex'), []);
  assert.deepEqual(searchSuspensions(accounts, {}, '   '), accounts);
});

test('analytics use local calendar days across a year boundary and count resolutions separately', () => {
  const now = new Date(2026, 0, 3, 12).getTime();
  const at = offset => new Date(2026, 0, 3 + offset).getTime();
  const list = [-14, -13, -7, -6, -6, -1, 0, 1].map(day => ({ ...report, submitted_at: at(day) }));
  list[0].status = 'resolved';
  list[0].resolved_at = now;
  const summary = reportActivity(list, now);
  assert.deepEqual(summary.days.map(d => d.count), [2, 0, 0, 0, 0, 1, 1]);
  assert.equal(summary.total, 4);
  assert.equal(summary.previous, 2);
  assert.equal(summary.resolved, 1);
  assert.equal(summary.peak, 2);
  assert.equal(reportActivity([], now).total, 0);
  assert.equal(reportActivity([], now).peak, 1);
});
