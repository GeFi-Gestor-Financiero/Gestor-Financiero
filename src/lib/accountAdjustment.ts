import type { Account } from "../types";

export type PendingAccountAdjustment = {
  id: string;
  name: string;
  delta: number;
  targets: Account[];
};

export function matchesAdjustmentBase(account: Account, base: Account) {
  return (
    account.nombre === base.nombre &&
    account.saldoInicial === base.saldoInicial &&
    Number(account.balanceAdjustment || 0) ===
      Number(base.balanceAdjustment || 0) &&
    account.lastAdjustmentId === base.lastAdjustmentId
  );
}

export function adjustmentPatch(
  pending: PendingAccountAdjustment,
  index: number,
) {
  const base = pending.targets[index];
  const difference = index === 0 ? pending.delta : -pending.delta;
  return {
    ...(index === 0 ? { nombre: pending.name } : {}),
    balanceAdjustment:
      (Math.round((base.balanceAdjustment || 0) * 100) +
        Math.round(difference * 100)) /
      100,
    lastAdjustmentId: pending.id,
  };
}

export function previewAdjustment(
  accounts: Account[],
  pending: PendingAccountAdjustment | null,
) {
  if (
    !pending ||
    !pending.targets.every((base) =>
      accounts.some(
        (account) =>
          account.id === base.id && matchesAdjustmentBase(account, base),
      ),
    )
  )
    return accounts;
  return accounts.map((account) => {
    const index = pending.targets.findIndex((base) => base.id === account.id);
    return index < 0
      ? account
      : { ...account, ...adjustmentPatch(pending, index) };
  });
}
