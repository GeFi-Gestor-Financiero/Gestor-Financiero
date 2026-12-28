import type { Transaction } from '../types';

export function mergeTransactions(remote: Transaction[], current: Transaction[], fromCache = false) {
  const pending = current.filter(item => item.id.startsWith('local-'));
  const ids = new Set(pending.map(item => item.id.slice(6)));
  const confirmed = new Map<string, Transaction>();
  if (fromCache) {
    for (const item of current) if (!item.id.startsWith('local-')) confirmed.set(item.id, item);
  }
  for (const item of remote) confirmed.set(item.id, item);
  return [...pending, ...Array.from(confirmed.values()).filter(item => !ids.has(item.id))];
}

export function localDate(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}

// A settings form may stay open while another device updates other fields.
export function changedFields<T extends object>(before: T, next: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(next).filter(([key, value]) =>
      value !== undefined && JSON.stringify(before[key as keyof T]) !== JSON.stringify(value)
    )
  ) as Partial<T>;
}
