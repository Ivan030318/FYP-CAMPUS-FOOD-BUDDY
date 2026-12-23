import type { AccountSuspension, PublicUserProfile, Report } from '../types';

type Names = Record<string, Pick<PublicUserProfile, 'display_name'>>;

function searchTerms(query: string) {
  return query.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

export function searchReports(reports: Report[], names: Names, query: string) {
  const terms = searchTerms(query);
  if (!terms.length) return reports;
  return reports.filter(report => {
    const text = [
      report.report_id, report.reporter_id, report.reported_user_id,
      names[report.reporter_id]?.display_name, names[report.reported_user_id]?.display_name, report.reason,
    ].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
}

export function searchSuspensions(accounts: AccountSuspension[], names: Names, query: string) {
  const terms = searchTerms(query);
  if (!terms.length) return accounts;
  return accounts.filter(account => {
    const text = [account.user_id, names[account.user_id]?.display_name, account.reason].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
}

// Use calendar dates so midnight and daylight-saving transitions line up
// with the dates in the administrator's report list.
export function reportActivity(reports: Report[], now: number) {
  const today = new Date(now);
  const midnight = (offset: number) =>
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset).getTime();
  const days = Array.from({ length: 7 }, (_, index) => ({ start: midnight(index - 6), count: 0 }));
  const previousStart = midnight(-13);
  let previous = 0;
  let total = 0;
  let resolved = 0;
  for (const report of reports) {
    if (report.status === 'resolved' && report.resolved_at !== undefined
      && report.resolved_at >= days[0].start && report.resolved_at <= now) resolved++;
    const created = report.submitted_at;
    if (!Number.isFinite(created) || created > now || created < previousStart) continue;
    if (created < days[0].start) {
      previous++;
      continue;
    }
    for (let i = days.length - 1; i >= 0; i--) {
      if (created >= days[i].start) {
        days[i].count++;
        total++;
        break;
      }
    }
  }
  return { days, total, previous, resolved, peak: Math.max(1, ...days.map(day => day.count)) };
}
