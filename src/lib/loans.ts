import type { Loan, Account, Transaction } from "../types";
export type LoanAction = {
  persona: string;
  motivo: string;
  monto: number;
  cuentaId: string;
  repay?: Loan[];
};
export const personKey = (name: string) =>
  name.trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
const cents = (v: number) => Math.round(v * 100);
export function remaining(l: Loan) {
  return l.estado === "Pagado"
    ? 0
    : Math.max(
        0,
        cents(l.monto) -
          (l.pagos || []).reduce((n, p) => n + cents(p.monto), 0),
      ) / 100;
}
export const outstanding = (loans: Loan[]) =>
  loans.reduce((n, l) => n + cents(remaining(l)), 0) / 100;
export function allocate(loans: Loan[], amount: number, fecha: string) {
  let left = cents(amount);
  if (
    !Number.isSafeInteger(left) ||
    left <= 0 ||
    left > cents(outstanding(loans))
  )
    throw Error("Revisá el monto del pago.");
  const changes: { loan: Loan; updated: Loan }[] = [];
  for (const loan of [...loans].sort(
    (a, b) =>
      a.fecha.localeCompare(b.fecha) || (a.createdAt || 0) - (b.createdAt || 0),
  )) {
    const due = cents(remaining(loan)),
      part = Math.min(left, due);
    if (!part) continue;
    const done = part === due;
    changes.push({
      loan,
      updated: {
        ...loan,
        estado: done ? "Pagado" : "Pendiente",
        pagos: [
          ...(loan.pagos || []),
          {
            fecha,
            monto: part / 100,
            nota: done ? "Devolución final" : "Devolución parcial",
          },
        ],
      },
    });
    left -= part;
    if (!left) break;
  }
  return changes;
}
export function loanDeltas(
  account: Account,
  amount: number,
  repayment: boolean,
) {
  const delta = repayment ? amount : -amount;
  return account.tipo === "Efectivo"
    ? { accountDelta: 0, loanCashDelta: delta }
    : { accountDelta: delta, loanCashDelta: 0 };
}

export function repaymentPerson(movement: Transaction) {
  if (movement.categoria !== "Prestamo") return "";
  return (
    /^Devolución de préstamo\s*·\s*(.+)$/i
      .exec(movement.motivo || "")?.[1]
      .trim() || ""
  );
}
