import { doc, runTransaction, type Firestore } from "firebase/firestore";
import type { Loan, Transaction } from "../types";
import { cents } from "./ledger";
import { personKey } from "./loans";

export async function deleteLinkedLoan(
  db: Firestore,
  uid: string,
  loan: Loan,
  movements: Transaction[],
) {
  if (!navigator.onLine)
    throw Error("Conectate para borrar el préstamo y sus movimientos juntos.");
  const legacy = loan.id.startsWith("tx-");
  const candidates = movements.filter((movement) => {
    if (
      movement.deletedAt ||
      movement.categoria !== "Prestamo" ||
      movement.cuentaDestino
    )
      return false;
    if (legacy) return movement.id === loan.id.slice(3);
    if (movement.loanId) return movement.loanId === loan.id;
    const person = /^Préstamo a\s+([^·]+)/i
      .exec(movement.motivo || "")?.[1]
      ?.trim();
    return (
      !!person &&
      personKey(person) === personKey(loan.persona) &&
      movement.fecha === loan.fecha &&
      cents(movement.monto) === cents(loan.monto) &&
      (movement.moneda || "ARS") === (loan.moneda || "ARS")
    );
  });
  const original = candidates.length === 1 ? candidates[0] : undefined;
  if (
    !original ||
    original.id.startsWith("local-") ||
    loan.id.startsWith("local-")
  )
    throw Error(
      "GeFi no pudo identificar un único movimiento de origen sincronizado.",
    );
  const unlinked =
    "Esta devolución antigua no tiene un vínculo verificable con el préstamo.";
  const payments = loan.pagos || [];
  if (payments.some((payment) => !payment.movementId)) throw Error(unlinked);
  const ref = (group: string, id: string) => doc(db, "users", uid, group, id);
  await runTransaction(db, async (tx) => {
    const movementRef = ref("transactions", original.id);
    const loanRef = legacy ? movementRef : ref("loans", loan.id);
    const [movementSnapshot, loanSnapshot] = await Promise.all([
      tx.get(movementRef),
      tx.get(loanRef),
    ]);
    const currentMovement = movementSnapshot.data();
    const currentLoan = loanSnapshot.data();
    if (
      !currentMovement ||
      currentMovement.deletedAt ||
      !currentLoan ||
      currentMovement.monto !== original.monto ||
      currentMovement.fecha !== original.fecha ||
      currentLoan.monto !== loan.monto
    )
      throw Error("El préstamo cambió. Volvé a abrirlo antes de borrar.");
    if (
      legacy
        ? Number(currentLoan.loanRepaid || 0) > 0
        : JSON.stringify((currentLoan as Loan).pagos || []) !==
          JSON.stringify(payments)
    )
      throw Error(unlinked);

    const paidByMovement = new Map<string, number>();
    for (const payment of payments) {
      const id = payment.movementId!;
      paidByMovement.set(
        id,
        (paidByMovement.get(id) || 0) + cents(payment.monto),
      );
    }
    if (
      movements.some(
        (movement) =>
          !movement.deletedAt &&
          movement.repaymentAllocations?.some(
            (item) => item.loanId === loan.id,
          ) &&
          !paidByMovement.has(movement.id),
      )
    )
      throw Error(unlinked);
    const repayments = await Promise.all(
      [...paidByMovement].map(async ([id, paid]) => {
        const target = ref("transactions", id);
        const record = (await tx.get(target)).data() as Transaction | undefined;
        if (
          !record ||
          record.deletedAt ||
          !record.repaymentAllocations ||
          record.repaymentAllocations
            .filter((item) => item.loanId === loan.id)
            .reduce((sum, item) => sum + cents(item.monto), 0) !== paid ||
          record.repaymentAllocations.reduce(
            (sum, item) => sum + cents(item.monto),
            0,
          ) !== cents(record.monto)
        )
          throw Error(unlinked);
        const remaining = record.repaymentAllocations.filter(
          (item) => item.loanId !== loan.id,
        );
        const amount = (cents(record.monto) - paid) / 100;
        return { target, record, remaining, amount };
      }),
    );
    for (const { target, record, remaining, amount } of repayments) {
      if (!remaining.length) tx.delete(target);
      else {
        const ratio = amount / record.monto;
        tx.update(target, {
          monto: amount,
          repaymentAllocations: remaining,
          accountDelta:
            Math.round(Number(record.accountDelta || 0) * ratio * 100) / 100,
          loanCashDelta:
            Math.round(Number(record.loanCashDelta || 0) * ratio * 100) / 100,
        });
      }
    }
    tx.delete(movementRef);
    if (!legacy) tx.delete(loanRef);
  });
}
