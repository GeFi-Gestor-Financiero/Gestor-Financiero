import type { Transaction } from '../types';

export function mergeTransactions(remote: Transaction[], current: Transaction[]) {
  const pending = current.filter(item => item.id.startsWith('local-'));
  const ids = new Set(pending.map(item => item.id.slice(6)));
  return [...pending, ...remote.filter(item => !ids.has(item.id))];
}

export function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
