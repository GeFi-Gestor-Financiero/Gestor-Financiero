import { doc, runTransaction, type Firestore } from "firebase/firestore";
import type { Account, Loan, Transaction } from "../types";
import { remaining, loanDeltas, personKey, repaymentPerson } from "./loans";
import { cents } from "./ledger";

export async function editRepayment(
  db: Firestore,
  uid: string,
  accounts: Account[],
  loans: Loan[],
  movements: Transaction[],
  previous: Transaction,
  next: Transaction,
) {
  const person = personKey(repaymentPerson(previous));
  const account = accounts.find((a) => a.id === next.cuentaDestino);
  if (!navigator.onLine || previous.id.startsWith("local-"))
    throw Error("Esperá a que se sincronice la devolución.");
  if (
    !Number.isSafeInteger(cents(next.monto)) ||
    cents(next.monto) <= 0 ||
    Math.abs(next.monto * 100 - cents(next.monto)) > 0.00001
  )
    throw Error("Ingresá un importe positivo con hasta dos decimales.");
  if (!person || !account) throw Error("Elegí una cuenta de destino.");
  const unlinked =
    "No se pudo identificar con certeza qué préstamos cubrió esta devolución anterior.";
  const ref = (group: string, id: string) => doc(db, "users", uid, group, id);
  await runTransaction(db, async (tx) => {
    const movementRef = ref("transactions", previous.id);
    const current = (await tx.get(movementRef)).data() as
      Transaction | undefined;
    if (
      !current ||
      current.deletedAt ||
      current.monto !== previous.monto ||
      current.fecha !== previous.fecha ||
      current.cuentaDestino !== previous.cuentaDestino ||
      JSON.stringify(current.repaymentAllocations) !==
        JSON.stringify(previous.repaymentAllocations)
    )
      throw Error("La devolución cambió. Volvé a abrir la edición.");
    if (
      (await tx.get(ref("accounts", account.id))).data()?.tipo !== account.tipo
    )
      throw Error("Revisá la cuenta elegida.");

    const linked = current.repaymentAllocations;
    if (
      linked &&
      (linked.some(
        (entry) =>
          !entry.loanId ||
          entry.loanId.startsWith("local-") ||
          entry.monto <= 0,
      ) ||
        linked.reduce((n, entry) => n + cents(entry.monto), 0) !==
          cents(current.monto))
    )
      throw Error(unlinked);
    if (
      !linked &&
      movements.some(
        (t) =>
          t.id !== current.id &&
          !t.repaymentAllocations &&
          t.fecha === current.fecha &&
          personKey(repaymentPerson(t)) === person,
      )
    )
      throw Error(unlinked);

    const ids = linked
      ? linked.map((entry) => entry.loanId)
      : loans
          .filter(
            (l) =>
              !l.id.startsWith("local-") &&
              personKey(l.persona) === person &&
              l.pagos?.some((p) => !p.movementId && p.fecha === current.fecha),
          )
          .map((l) => l.id);
    const sources = await Promise.all(
      [...new Set(ids)].map(async (id) => {
        const legacy = id.startsWith("tx-");
        const target = legacy
          ? ref("transactions", id.slice(3))
          : ref("loans", id);
        const snapshot = (await tx.get(target)).data();
        if (!snapshot || snapshot.deletedAt) throw Error(unlinked);
        const loan = legacy
          ? ({
              id,
              persona: repaymentPerson(current),
              monto: snapshot.monto,
              moneda: snapshot.moneda,
              fecha: snapshot.fecha,
              estado: "Pendiente",
              pagos: [],
            } as Loan)
          : ({ ...snapshot, id } as Loan);
        if (
          personKey(loan.persona) !== person ||
          (loan.moneda || "ARS") !== (current.moneda || "ARS")
        )
          throw Error(unlinked);
        const original = linked?.find((entry) => entry.loanId === id);
        const matches = (loan.pagos || []).filter((p) =>
          linked
            ? p.movementId === current.id
            : !p.movementId && p.fecha === current.fecha,
        );
        const matched = matches.reduce((n, p) => n + cents(p.monto), 0);
        if (original && !legacy && matched !== cents(original.monto))
          throw Error(unlinked);
        const paid = legacy
          ? cents(Number(snapshot.loanRepaid || 0)) -
            cents(original?.monto || 0)
          : 0;
        if (paid < 0) throw Error(unlinked);
        const pagos = legacy
          ? paid
            ? [{ fecha: loan.fecha, monto: paid / 100 }]
            : []
          : (loan.pagos || []).filter((p) => !matches.includes(p));
        return {
          target,
          legacy,
          matched,
          loan: { ...loan, pagos, estado: "Pendiente" as const },
        };
      }),
    );
    if (
      !linked &&
      sources.reduce((n, source) => n + source.matched, 0) !==
        cents(current.monto)
    )
      throw Error(unlinked);
    const portions = sources.map((source) =>
      linked
        ? cents(linked.find((entry) => entry.loanId === source.loan.id)!.monto)
        : source.matched,
    );
    let difference = cents(next.monto) - cents(current.monto);
    const ordered = sources
      .map((_, index) => index)
      .sort((a, b) =>
        sources[a].loan.fecha.localeCompare(sources[b].loan.fecha),
      );
    for (const index of difference < 0 ? ordered.reverse() : ordered) {
      const capacity = cents(remaining(sources[index].loan)) - portions[index];
      const adjustment =
        difference < 0
          ? -Math.min(-difference, portions[index])
          : Math.min(difference, Math.max(0, capacity));
      portions[index] += adjustment;
      difference -= adjustment;
    }
    if (
      difference ||
      portions.some(
        (part, index) => part > cents(remaining(sources[index].loan)),
      )
    )
      throw Error("El pago supera lo adeudado en los préstamos vinculados.");
    const allocations = sources.flatMap(({ loan }, index) =>
      portions[index]
        ? [{ loanId: loan.id, monto: portions[index] / 100 }]
        : [],
    );
    for (const [index, source] of sources.entries()) {
      const pagos = [...source.loan.pagos];
      if (portions[index])
        pagos.push({
          ...(next.userCategory !== undefined
            ? { userCategory: next.userCategory }
            : {}),
          fecha: next.fecha,
          monto: portions[index] / 100,
          movementId: current.id,
        });
      const paid = pagos.reduce((n, p) => n + cents(p.monto), 0);
      if (source.legacy) tx.update(source.target, { loanRepaid: paid / 100 });
      else
        tx.update(source.target, {
          pagos,
          estado: paid >= cents(source.loan.monto) ? "Pagado" : "Pendiente",
        });
    }
    tx.update(movementRef, {
      fecha: next.fecha,
      monto: next.monto,
      cuentaDestino: account.id,
      ...loanDeltas(
        account,
        next.monto *
          (!current.moneda || current.moneda === "ARS"
            ? 1
            : Number(current.cotizacion || 1)),
        true,
      ),
      repaymentAllocations: allocations,
    });
  });
}
