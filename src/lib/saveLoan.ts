import { doc, runTransaction, type Firestore } from "firebase/firestore";
import type { Account, Loan, Transaction } from "../types";
import {
  allocate,
  loanDeltas,
  personKey,
  remaining,
  type LoanAction,
} from "./loans";
import { localDate } from "./transactionSync";

export async function saveLoan(
  db: Firestore,
  uid: string,
  accounts: Account[],
  action: LoanAction,
) {
  const { persona, motivo, monto, cuentaId, repay } = action;
  const account = accounts.find((a) => a.id === cuentaId);
  if (!account || !persona.trim() || !Number.isFinite(monto) || monto <= 0)
    throw Error("Revisá la persona, el importe y la cuenta.");
  const fecha = localDate(),
    createdAt = Date.now(),
    id = crypto.randomUUID();
  if (repay?.some((l) => l.moneda && l.moneda !== "ARS"))
    throw Error("Para préstamos en otra moneda usá el panel clásico.");
  const changes = repay ? allocate(repay, monto, fecha) : [];
  const movement: Transaction = {
    id,
    uid,
    fecha,
    createdAt,
    categoria: "Prestamo",
    monto,
    moneda: "ARS",
    cotizacion: 1,
    balanceOrigin: "new",
    ...loanDeltas(account, monto, !!repay),
    ...(repay
      ? {
          cuentaDestino: cuentaId,
          repaymentAllocations: changes.map(({ loan, updated }) => ({
            loanId: loan.id,
            monto: updated.pagos.at(-1)!.monto,
          })),
          motivo: "Devolución de préstamo · " + persona,
          categoriaDetalle: "Pago de préstamo",
        }
      : {
          cuentaOrigen: cuentaId,
          loanId: id,
          motivo: "Préstamo a " + persona + (motivo ? " · " + motivo : ""),
          categoriaDetalle: "Préstamo realizado",
        }),
  };
  const ref = (group: string, key: string) => doc(db, "users", uid, group, key);
  await runTransaction(db, async (tx) => {
    const bank = await tx.get(ref("accounts", cuentaId));
    if (bank.data()?.tipo !== account.tipo)
      throw Error("Revisá la cuenta elegida.");
    const updates = await Promise.all(
      changes.map(async ({ loan, updated }) => {
        const legacy = loan.id.startsWith("tx-");
        const target = legacy
          ? ref("transactions", loan.id.slice(3))
          : ref("loans", loan.id);
        const data = (await tx.get(target)).data();
        if (
          !data ||
          data.deletedAt ||
          data.monto !== loan.monto ||
          (!legacy && personKey(data.persona) !== personKey(persona)) ||
          (legacy && data.categoria !== "Prestamo") ||
          personKey(loan.persona) !== personKey(persona) ||
          (legacy
            ? Number(data.loanRepaid || 0) >
              loan.monto - remaining(loan) + 0.001
            : remaining(data as Loan) < remaining(loan))
        )
          throw Error("La deuda cambió. Volvé a abrir el pago.");
        return () => {
          if (legacy)
            tx.update(target, {
              loanRepaid:
                Math.round((loan.monto - remaining(updated)) * 100) / 100,
            });
          else
            tx.update(target, {
              pagos: updated.pagos.map((payment, i) =>
                i === updated.pagos.length - 1
                  ? { ...payment, movementId: id }
                  : payment,
              ),
              estado: updated.estado,
            });
        };
      }),
    );
    updates.forEach((apply) => apply());
    if (!repay) {
      const loan: Loan = {
        id,
        createdAt,
        persona,
        motivo,
        monto,
        cuentaId,
        fecha,
        estado: "Pendiente",
        moneda: "ARS",
        pagos: [],
      };
      tx.set(ref("loans", id), loan);
    }
    tx.set(ref("transactions", id), movement);
  });
}
