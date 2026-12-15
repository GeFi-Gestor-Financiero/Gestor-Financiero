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
export function balances(accounts: Account[], transactions: Transaction[]) {
  const result = new Map(
    accounts.map((a) => [a.id, Number(a.saldoInicial) || 0]),
  );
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
  if (["Inversion", "Desinversion"].includes(t.categoria)) return "investment";
  if (["Ingreso", "Ef+", "Efectivo"].includes(t.categoria)) return "green";
  if (["Gasto", "Ef-", "Gasto efectivo"].includes(t.categoria)) return "red";
  return "neutral";
}
export function originalAmount(t: Transaction) {
  const currency = t.moneda || "ARS";
  if (!/^[A-Za-z]{3}$/.test(currency)) return t.monto.toLocaleString("es-AR")+" "+currency;
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency,
    currencyDisplay: currency === "ARS" ? "symbol" : "code",
    minimumFractionDigits: 0,
    maximumFractionDigits: 8,
  }).format(t.monto);
}
