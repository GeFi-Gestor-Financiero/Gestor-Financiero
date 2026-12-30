import type { Transaction, Account } from "../types";
export const valueOfTx = (t: Transaction) =>
  t.monto * (!t.moneda || t.moneda === "ARS" ? 1 : Number(t.cotizacion || 1));
export function direction(t: Transaction) {
  if (t.categoria === "Transferencia") return 0;
  if (t.categoria === "Prestamo") return t.cuentaDestino ? 1 : -1;
  return ["Ingreso", "Desinversion", "Ef+", "Efectivo"].includes(t.categoria)
    ? 1
    : -1;
}
export function openingBalance(a: Account) {
  return (Number(a.saldoInicial) || 0) + (Number(a.balanceAdjustment) || 0);
}

export function balances(accounts: Account[], transactions: Transaction[]) {
  const result = new Map(accounts.map((a) => [a.id, openingBalance(a)]));
  const add = (id: string | undefined, v: number) => {
    if (id && result.has(id)) result.set(id, result.get(id)! + v);
  };
  for (const t of transactions) {
    if (t.deletedAt) continue;
    const value = valueOfTx(t);
    if (t.categoria === "Transferencia") {
      add(t.cuentaOrigen, -value);
      add(t.cuentaDestino, value);
    } else
      add(
        t.categoria === "Prestamo" && t.cuentaDestino
          ? t.cuentaDestino
          : t.cuentaOrigen || t.cuentaDestino,
        direction(t) * value,
      );
  }
  return result;
}
export function flow(t: Transaction) {
  if (
    t.categoriaDetalle === "Corrección de saldo" ||
    /^Corrección de\s/i.test(t.motivo || "")
  )
    return 0;
  if (["Ingreso", "Ef+"].includes(t.categoria)) return valueOfTx(t);
  if (["Gasto", "Ef-", "Gasto efectivo"].includes(t.categoria))
    return -valueOfTx(t);
  return 0;
}

export function movementTone(t: Transaction) {
  if (t.categoria === "Prestamo") return "loan";
  if (["Inversion", "Desinversion"].includes(t.categoria)) return "investment";
  if (["Ingreso", "Ef+", "Efectivo"].includes(t.categoria)) return "green";
  if (["Gasto", "Ef-", "Gasto efectivo"].includes(t.categoria)) return "red";
  return "neutral";
}
export function originalAmount(t: Transaction) {
  const currency = t.moneda || "ARS";
  if (!/^[A-Za-z]{3}$/.test(currency))
    return t.monto.toLocaleString("es-AR") + " " + currency;
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency,
    currencyDisplay: currency === "ARS" ? "symbol" : "code",
    minimumFractionDigits: 0,
    maximumFractionDigits: 8,
  }).format(t.monto);
}

export const cents = (value: number) => Math.round(value * 100);

// The summary includes legacy and unallocated changes. Use the same available
// totals here, preserving the other accounts and assigning only the remainder
// to the first account of each group. Keep the order independent of names.
export function availableBalances(
  accounts: Account[],
  rows: Transaction[],
  summary: { accounts: number; cash: number },
  reserves: { cuentaId?: string; monto: number }[] = [],
) {
  const raw = balances(accounts, rows);
  const byAccount = new Map<string, number>();
  const ordered = [...accounts].sort(
    (a, b) => {
      const age = (a.createdAt || 0) - (b.createdAt || 0);
      if (age) return age;
      // Older accounts can lack a creation date. Firestore and local caches
      // may return them in different orders, so use their stable identifiers.
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    },
  );
  function distribute(cash: boolean, total: number) {
    const [primary, ...others] = ordered.filter(
      (a) => (a.tipo === "Efectivo") === cash,
    );
    if (!primary) return {id:undefined,unallocated:total};
    let remainder = cents(total);
    for (const a of others) {
      const reserved = cash
        ? 0
        : reserves
            .filter((r) => r.cuentaId === a.id)
            .reduce((n, r) => n + Math.max(0, Number(r.monto) || 0), 0);
      const amount = cents((raw.get(a.id) || 0) - reserved);
      byAccount.set(a.id, amount / 100);
      remainder -= amount;
    }
    // A newly opened empty account must not inherit an existing balance.
    const unallocated = cents(primary.priorUnassigned ?? 0);
    byAccount.set(primary.id, (remainder-unallocated) / 100);
    return {id:primary.id,unallocated:unallocated/100};
  }
  const {id:bankId,unallocated:unallocatedBank} = distribute(false, summary.accounts);
  const {id:cashId,unallocated:unallocatedCash} = distribute(true, summary.cash);
  return { byAccount, bankId, cashId, unallocatedBank, unallocatedCash };
}

// Sum the four displayed amounts in cents, excluding unavailable funds.
export function wealthSummary(bank: number, reserved: number, cash: number, savings: number, investment: number) {
  const accounts = Math.max(0, cents(bank - reserved)) / 100;
  const patrimonio = [accounts, cash, savings, investment].reduce(
    (sum, amount) => sum + cents(amount), 0
  ) / 100;
  return { accounts, patrimonio };
}
