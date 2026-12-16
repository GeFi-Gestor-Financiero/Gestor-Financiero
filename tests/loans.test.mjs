import test from "node:test";
import assert from "node:assert/strict";
import {
  allocate,
  remaining,
  outstanding,
  personKey,
  loanDeltas,
} from "../src/lib/loans.ts";
import { flow, movementTone, balances } from "../src/lib/ledger.ts";

const loan = {
  id: "first",
  persona: "Ana",
  monto: 10.15,
  fecha: "2026-01-01",
  createdAt: 1,
  pagos: [],
  estado: "Pendiente",
};
const other = { ...loan, id: "second", createdAt: 2 };
test("los préstamos iguales se suman y un pago general se aplica por antigüedad", () => {
  assert.equal(personKey(" ANA  Pérez "), personKey("Ana Pérez"));
  assert.equal(outstanding([loan, other]), 20.3);
  const changes = allocate([other, loan], 11, "2026-02-01");
  assert.equal(changes[0].updated.id, "first");
  assert.equal(changes[0].updated.estado, "Pagado");
  assert.equal(remaining(changes[1].updated), 9.3);
  assert.equal(loan.pagos.length, 0);
});
test("pago individual, centavos y cancelación sin exceder el saldo", () => {
  const updated = allocate([other], 10.14, "2026-02-01")[0].updated;
  assert.equal(outstanding([loan, updated]), 10.16);
  assert.throws(() => allocate([updated], 0.02, "2026-02-02"));
  assert.throws(() => allocate([updated], 0, "2026-02-02"));
  assert.equal(
    remaining(allocate([updated], 0.01, "2026-02-02")[0].updated),
    0,
  );
});
test("préstamos y pagos afectan una sola cuenta, sin generar gastos o ingresos", () => {
  for (const tipo of ["Efectivo", "Banco", "Billetera"]) {
    const a = { tipo, id: "a", saldoInicial: 100 };
    const out = { categoria: "Prestamo", cuentaOrigen: "a", monto: 40 };
    const back = { categoria: "Prestamo", cuentaDestino: "a", monto: 15 };
    assert.equal(balances([a], [out, back]).get("a"), 75);
    for (const t of [out, back]) {
      assert.equal(flow(t), 0);
      assert.equal(movementTone(t), "loan");
      const d = loanDeltas(a, t.monto, t === back);
      assert.equal(d.accountDelta + d.loanCashDelta, t === back ? 15 : -40);
      assert.equal(tipo === "Efectivo" ? d.accountDelta : d.loanCashDelta, 0);
    }
  }
});
