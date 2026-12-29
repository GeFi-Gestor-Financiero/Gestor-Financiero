import React, { useState } from "react";
import { HandCoins, Plus, X, ChevronDown, Trash2 } from "lucide-react";
import type { Loan, Account } from "../types";
import {
  personKey,
  remaining,
  outstanding,
  type LoanAction,
} from "../lib/loans";
import { writeMessage } from "../lib/writeErrors";

export default function Loans({
  hidden,
  loans,
  accounts,
  primary,
  balances,
  money,
  submit,
  onDelete,
}: {
  hidden: boolean;
  loans: Loan[];
  accounts: Account[];
  primary?: string;
  balances: Map<string, number>;
  money: (n: number) => string;
  onDelete: (loan: Loan) => Promise<void>;
  submit: (action: LoanAction) => Promise<void>;
}) {
  const [deleteTarget, setDeleteTarget] = useState<Loan | null>(null);
  const [form, open] = useState<{ name: string; pay?: Loan[] } | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [amount, setAmount] = useState(""),
    [notice, notify] = useState<{ text: string; amount?: number } | null>(null);
  const groups = new Map<string, Loan[]>();
  for (const l of loans) {
    const key = personKey(l.persona);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(l);
  }
  const people = [...groups.values()].sort(
    (a, b) => outstanding(b) - outstanding(a),
  );
  function start(name = "", pay?: Loan[]) {
    setAmount("");
    setError("");
    notify(null);
    open({ name, pay });
  }
  const due = outstanding(form?.pay || []);
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!form || busy) return;
    const data = new FormData(e.currentTarget);
    const name = String(data.get("person") || "")
      .trim()
      .replace(/\s+/g, " ");
    const persona = groups.get(personKey(name))?.[0].persona || name;
    const cuentaId = String(data.get("account") || "");
    const monto = Number(amount.replace(",", "."));
    setError("");
    if (!persona || personKey(persona) === "undefined")
      return setError("Ingresá un nombre.");
    if (
      !/^\d+(?:[.,]\d{1,2})?$/.test(amount) ||
      !Number.isFinite(monto) ||
      monto <= 0 ||
      (form.pay && monto > due)
    )
      return setError("Revisá el importe.");
    if (!form.pay && monto > (balances.get(cuentaId) ?? 0))
      return setError("Saldo insuficiente en esa cuenta.");
    if (!navigator.onLine)
      return setError(
        "Conectate para guardar el préstamo y el movimiento juntos.",
      );
    setBusy(true);
    try {
      await submit({
        persona,
        cuentaId,
        monto,
        motivo: String(data.get("reason") || "").trim(),
        repay: form.pay,
      });
      notify({
        text:
          (form.pay ? "Pago registrado" : "Préstamo registrado") +
          " · " +
          persona,
        amount: monto,
      });
      open(null);
    } catch (e) {
      setError(
        writeMessage(
          e,
          "No se pudo guardar. Revisá la conexión y volvé a intentar.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function remove(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deleteTarget || busy) return;
    setBusy(true);
    setError("");
    try {
      await onDelete(deleteTarget);
      setDeleteTarget(null);
      notify({ text: "Préstamo borrado" });
    } catch (error) {
      setError(
        writeMessage(error, "No se pudo borrar el préstamo. Volvé a intentar."),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="debts">
      <div className="debt-head">
        <div>
          <span>Total por cobrar</span>
          <h2>{money(outstanding(loans))}</h2>
        </div>
        <button className="primary" onClick={() => start()}>
          <Plus />
          Nuevo préstamo
        </button>
      </div>
      {!people.length && (
        <p>Registrá tu primer préstamo para ver cuánto te debe cada persona.</p>
      )}
      {notice && (
        <p role="status">
          {notice.text}
          {notice.amount !== undefined && " · " + money(notice.amount)}
        </p>
      )}
      {people.map((group) => {
        const name = group[0].persona,
          total = outstanding(group);
        const pending = group.filter((l) => remaining(l) > 0);
        return (
          <details key={personKey(name)}>
            <summary>
              <b className="icon loan">
                <HandCoins />
              </b>
              <div>
                {name}
                <span>
                  {pending.length
                    ? pending.length +
                      " pendiente" +
                      (pending.length === 1 ? "" : "s")
                    : "Sin deuda"}
                </span>
              </div>
              <strong>{money(total)}</strong>
              <ChevronDown />
            </summary>
            <div className="debt-actions">
              <button className="link" onClick={() => start(name)}>
                <Plus />
                Agregar deuda
              </button>
              {total > 0 && (
                <button
                  className="primary"
                  onClick={() => start(name, pending)}
                >
                  Registrar pago
                </button>
              )}
            </div>
            {[...group]
              .sort(
                (a, b) =>
                  b.fecha.localeCompare(a.fecha) ||
                  (b.createdAt || 0) - (a.createdAt || 0),
              )
              .map((l) => (
                <section className="debt-item" key={l.id}>
                  <div className="debt-head">
                    <strong>{l.motivo || "Sin motivo"}</strong>
                    <b>{money(l.monto)}</b>
                    <button
                      type="button"
                      className="link movement-trash"
                      aria-label={"Borrar préstamo " + (l.motivo || l.persona)}
                      onClick={() => {
                        setError("");
                        setDeleteTarget(l);
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                  <span>
                    {l.fecha.split("-").reverse().join("/")} ·{" "}
                    {accounts.find((a) => a.id === l.cuentaId)?.nombre ||
                      "Sin asignar"}
                  </span>
                  {(l.pagos || []).map((p, i) => (
                    <span key={i}>
                      Pago del {p.fecha.split("-").reverse().join("/")} ·{" "}
                      {money(p.monto)}
                    </span>
                  ))}
                  <div className="debt-head">
                    {remaining(l) > 0 ? (
                      <>
                        <b>Pendiente {money(remaining(l))}</b>
                        <button
                          className="link"
                          onClick={() => start(name, [l])}
                        >
                          Pagar este préstamo
                        </button>
                      </>
                    ) : (
                      <b className="green">Pagado</b>
                    )}
                  </div>
                </section>
              ))}
          </details>
        );
      })}
      {deleteTarget && (
        <div className="overlay">
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Borrar préstamo"
            onSubmit={remove}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !busy) setDeleteTarget(null);
            }}
          >
            <h4>Borrar préstamo</h4>
            <p>
              Se eliminará el préstamo de {deleteTarget.persona}, su movimiento
              y la parte de cada devolución que le corresponde. GeFi recalculará
              la deuda y los saldos. Esta acción es definitiva.
            </p>
            {error && <p role="alert">{error}</p>}
            <div className="movement-trash-actions">
              <button
                type="button"
                autoFocus
                disabled={busy}
                onClick={() => setDeleteTarget(null)}
              >
                Cancelar
              </button>
              <button type="submit" className="profile-danger" disabled={busy}>
                {busy ? "Borrando…" : "Borrar préstamo"}
              </button>
            </div>
          </form>
        </div>
      )}
      {form && (
        <div className="overlay">
          <form
            role="dialog"
            aria-modal="true"
            aria-label={form.pay ? "Registrar pago" : "Nuevo préstamo"}
            onSubmit={save}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !busy) open(null);
            }}
          >
            <div className="flex">
              <h4>{form.pay ? "Registrar pago" : "Nuevo préstamo"}</h4>
              <button
                type="button"
                disabled={busy}
                aria-label="Cerrar"
                onClick={() => open(null)}
              >
                <X />
              </button>
            </div>
            <label>
              Persona
              <input
                required
                name="person"
                autoFocus={!form.name}
                readOnly={!!form.name}
                defaultValue={form.name}
                list="borrowers"
                maxLength={70}
                placeholder="Nombre y apellido"
              />
            </label>
            <datalist id="borrowers">
              {people.map((g) => (
                <option key={personKey(g[0].persona)} value={g[0].persona} />
              ))}
            </datalist>
            {form.pay && (
              <>
                <p>
                  {form.pay.length === 1
                    ? form.pay[0].motivo
                    : "Los pagos se aplican primero a los préstamos más antiguos."}
                </p>
                <div className="debt-head">
                  <strong>Debe {money(due)}</strong>
                  <button
                    type="button"
                    className="link"
                    onClick={() => setAmount(String(due))}
                  >
                    Pagar todo
                  </button>
                </div>
              </>
            )}
            <label>
              Monto en pesos
              <input
                name="amount"
                required
                type={hidden ? "password" : "number"}
                autoComplete="off"
                autoFocus={!!form.name}
                min="0.01"
                max={form.pay ? due : undefined}
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
            {!form.pay && (
              <label>
                Motivo
                <input
                  name="reason"
                  maxLength={160}
                  placeholder="¿Para qué fue el préstamo?"
                />
              </label>
            )}
            <label>
              {form.pay ? "Recibir en" : "Prestar desde"}
              <select
                required
                name="account"
                defaultValue={primary || accounts[0]?.id}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre} · {money(balances.get(a.id) || 0)}
                  </option>
                ))}
              </select>
            </label>
            {!accounts.length && <p>Primero agregá una cuenta en Cuentas.</p>}
            {error && <p role="alert">{error}</p>}
            <button
              disabled={busy || !accounts.length}
              className="primary"
              type="submit"
            >
              {busy
                ? "Guardando…"
                : form.pay
                  ? "Confirmar pago"
                  : "Guardar préstamo"}
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
