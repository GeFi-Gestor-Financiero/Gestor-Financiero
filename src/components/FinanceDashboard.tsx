import React, { useState } from "react";
import {
  LayoutDashboard,
  ArrowLeftRight,
  ChartPie,
  Wallet,
  Plus,
  Eye,
  EyeOff,
  Sun,
  Moon,
  ArrowDownLeft,
  ArrowUpRight,
  ShoppingCart,
  Car,
  House,
  Utensils,
  Gamepad2,
  Briefcase,
  ArrowRight,
  X,
  Search,
  TrendingUp,
  Settings,
  Check,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type { Transaction, Account, UserSettings } from "../types";
import { balances, flow, direction, valueOfTx } from "../lib/ledger";
import { localDate } from "../lib/transactionSync";
import "./dashboard.css";
const colors = [
  "#538aff",
  "#a48aff",
  "#33d6bf",
  "#ffb25b",
  "#fc759c",
  "#3bd89e",
];
const nav = ["Resumen", "Movimientos", "Categorías", "Cuentas"],
  ni = [LayoutDashboard, ArrowLeftRight, ChartPie, Wallet];
const cash = (n: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n);
type Props = {
  settings: UserSettings;
  save: (s: UserSettings) => Promise<void>;
  accounts: Account[];
  rows: Transaction[];
  name: string;
  summary: {
    income: number;
    expense: number;
    patrimonio: number;
    accountsTotal: number;
    cash: number;
    investment: number;
    reserved: number;
  };
  month: number;
  year: number;
  period: (m: number, y: number) => void;
  classic: () => void;
  status: string;
  create: (
    a: Pick<Account, "nombre" | "tipo" | "saldoInicial">,
  ) => Promise<void>;
  register: (t: Omit<Transaction, "id" | "createdAt" | "uid">) => Promise<void>;
};
export default function Dashboard({
  settings,
  save,
  accounts,
  rows,
  name,
  summary,
  month,
  year,
  period,
  classic,
  status,
  create,
  register,
}: Props) {
  const [page, P] = useState(0),
    [modal, M] = useState(""),
    [kind, K] = useState<"Gasto" | "Ingreso" | "Transferencia">("Gasto"),
    [q, Q] = useState(""),
    [range, T] = useState(1),
    [toast, S] = useState(""),
    [error, E] = useState(""),
    [busy, B] = useState(false),
    [account, A] = useState("");
  const now = new Date(),
    date = new Date(year, month, 1),
    label = date.toLocaleDateString("es-AR", {
      month: "long",
      year: "numeric",
    }),
    prefix = localDate(date).slice(0, 7);
  const change = (n: number) => {
    const d = new Date(year, month + n, 1);
    period(d.getMonth(), d.getFullYear());
  };
  const hide = settings.hideBalances,
    light = !settings.darkMode,
    money = (v: number) => (hide ? "••••••" : cash(v));
  const history = rows
    .filter((t) => t.fecha.startsWith(prefix))
    .sort(
      (a, b) => b.fecha.localeCompare(a.fecha) || b.createdAt - a.createdAt,
    );
  const shown = history.filter(
    (t) =>
      (!account || [t.cuentaOrigen, t.cuentaDestino].includes(account)) &&
      [t.motivo, t.categoria, t.categoriaDetalle]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const byAccount = balances(accounts, rows),
    unassigned =
      summary.accountsTotal +
      summary.cash -
      [...byAccount.values()].reduce((a, b) => a + b, 0);
  const income = summary.income,
    spent = summary.expense,
    balance = summary.patrimonio;
  const groups = new Map<string, number>();
  history.forEach((t) => {
    const v = flow(t),
      key = t.categoriaDetalle || "General";
    if (v < 0) groups.set(key, (groups.get(key) || 0) - v);
  });
  const parts = [...groups]
    .sort((a, b) => b[1] - a[1])
    .map(([name, v], i) => ({ name, v, i }));
  let offset = 0;
  const donut = parts
    .map(({ i, v }) => {
      const start = offset;
      offset += (360 * v) / spent;
      return colors[i % 6] + " " + start + "deg " + offset + "deg";
    })
    .join(",");
  const goto = (i: number) => {
    P(i);
    Q("");
    A("");
    window.scrollTo(0, 0);
  };
  const open = (mode: string) => {
    E("");
    M(mode);
    K("Gasto");
  };
  const end =
    prefix === localDate(now).slice(0, 7) ? now : new Date(year, month + 1, 0);
  const days = [7, 30, 365][range];
  const dates = Array.from({ length: days + 1 }, (_, i) =>
    localDate(
      new Date(end.getFullYear(), end.getMonth(), end.getDate() - days + i),
    ),
  );
  const daily = new Map<string, number>();
  for (const t of rows) daily.set(t.fecha, (daily.get(t.fecha) || 0) + flow(t));
  let total = 0;
  const values = dates.map((d) => (total += daily.get(d) || 0));
  const hi = Math.max(...values),
    lo = Math.min(...values);
  const chart = values.map((v) =>
    hide ? 55 : hi === lo ? 55 : 95 - (85 * (v - lo)) / (hi - lo),
  );
  const line = chart
    .map((y, i) => (i ? "L" : "M") + (i * 600) / days + " " + y)
    .join(" ");
  const previous = localDate(new Date(year, month - 1, 1)).slice(0, 7);
  const prior = rows.filter((t) => t.fecha.startsWith(previous)).map(flow);
  const compare = (i: number, v: number) => {
    const before = prior.reduce((s, x) => s + Math.max(0, i ? -x : x), 0);
    return before
      ? ((v / before - 1) * 100).toLocaleString("es-AR", {
          maximumFractionDigits: 1,
          signDisplay: "always",
        }) + "%"
      : "Sin datos";
  };
  const add = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    B(true);
    E("");
    const f = new FormData(e.currentTarget),
      get = (key: string) => String(f.get(key) || ""),
      amount = Number(get("amount")),
      title = get("name").trim();
    try {
      if (!Number.isFinite(amount) || amount < 0)
        throw Error("Revisá el importe.");
      if (modal === "account") {
        if (
          !title ||
          accounts.some(
            (a) => a.nombre.trim().toLowerCase() === title.toLowerCase(),
          )
        )
          throw Error("Ingresá un nombre único.");
        await create({
          nombre: title,
          tipo: get("type") as Account["tipo"],
          saldoInicial: amount,
        });
        goto(3);
        S("Cuenta creada");
      } else {
        const from = get("from"),
          to = get("to"),
          transfer = kind === "Transferencia",
          fecha = get("date");
        if (transfer && from === "unassigned" && to === "unassigned")
          throw Error("Elegí una cuenta de destino.");
        if (transfer && (!from || !to || from === to))
          throw Error("Elegí dos cuentas distintas.");
        if (transfer && from === "unassigned" && amount > unassigned + 0.00001)
          throw Error("Saldo sin asignar insuficiente.");
        if (
          transfer &&
          from !== "unassigned" &&
          amount > (byAccount.get(from) || 0) + 0.00001
        )
          throw Error("Saldo insuficiente en la cuenta de origen.");
        const cashAccount =
          accounts.find((a) => a.id === from)?.tipo === "Efectivo";
        await register({
          fecha,
          categoria:
            cashAccount && !transfer
              ? kind === "Ingreso"
                ? "Ef+"
                : "Ef-"
              : kind,
          monto: amount,
          moneda: "ARS",
          cotizacion: 1,
          motivo: title || kind,
          categoriaDetalle: transfer
            ? "Transferencia interna"
            : get("category"),
          cuentaOrigen: from || undefined,
          cuentaDestino: transfer ? to : undefined,
        });
        period(Number(fecha.slice(5, 7)) - 1, Number(fecha.slice(0, 4)));
        goto(transfer ? 3 : page === 1 ? 1 : 0);
        S(kind + " · " + money(amount) + " · Registrado en el dispositivo");
      }
      M("");
      window.setTimeout(() => S(""), 3500);
    } catch (err) {
      E(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      B(false);
    }
  };
  return (
    <div className={light ? "gfpanel light" : "gfpanel"}>
      <aside>
        <strong className="logo">
          <img src={import.meta.env.BASE_URL + "favicon.svg"} />
          GeFi
        </strong>
        <small>MENÚ PRINCIPAL</small>
        {nav.map((n, i) => {
          let Icon = ni[i];
          return (
            <button
              key={n}
              className={page === i ? "selected" : ""}
              onClick={() => goto(i)}
            >
              <Icon />
              {n}
            </button>
          );
        })}
        <button onClick={classic} title="Panel clásico y herramientas">
          <Settings />
          Más
        </button>
        <div className="foot">
          <div className="flex">
            <b className="avatar">{name[0]?.toUpperCase()}</b>
            <div>
              {name}
              <br />
              <span>GeFi</span>
            </div>
          </div>
        </div>
      </aside>
      <main>
        <header>
          <h1>{nav[page]}</h1>
          <button
            aria-label="Cambiar tema"
            onClick={() => save({ ...settings, darkMode: light })}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          <button className="primary" onClick={() => open("entry")}>
            <Plus />
            Nuevo movimiento
          </button>
        </header>
        <div className="flex period">
          <button aria-label="Mes anterior" onClick={() => change(-1)}>
            <ChevronLeft />
          </button>
          {label}
          <button aria-label="Mes siguiente" onClick={() => change(1)}>
            <ChevronRight />
          </button>
          <button
            aria-label="Alternar saldos"
            onClick={() => save({ ...settings, hideBalances: !hide })}
          >
            {hide ? <EyeOff /> : <Eye />}
          </button>
        </div>
        {status && <p role="status">{status}</p>}
        {!page && (
          <section className="overview">
            <article className="hero">
              <div className="flex">
                Patrimonio total{" "}
                <div className="ranges">
                  {["7D", "1M", "1A"].map((a, i) => (
                    <button
                      key={a}
                      onClick={() => T(i)}
                      className={i === range ? "active" : ""}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </div>
              <h2>
                {money(balance)} <span>ARS</span>
              </h2>
              <div className="flex">
                <b className="gain">
                  <TrendingUp /> {money(total)}
                </b>{" "}
                Flujo neto · {days} días
              </div>
              <svg
                className="chart"
                viewBox="-6 0 612 115"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="blue" x2="0" y2="1">
                    <stop stopColor="#62baff" stopOpacity=".48" />
                    <stop offset="1" stopColor="#448aff" stopOpacity="0" />
                  </linearGradient>
                </defs>
                {[25, 55, 85].map((y) => (
                  <path
                    key={y}
                    d={"M0 " + y + "h600"}
                    stroke="#ffffff22"
                    strokeDasharray="4 5"
                  />
                ))}
                <path d={line + " L600 115 H0Z"} fill="url(#blue)" />
                <path
                  d={line}
                  fill="none"
                  stroke="#a4dcff"
                  strokeLinejoin="round"
                  strokeWidth="3"
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx="600"
                  cy={chart[days]}
                  r="5"
                  fill="white"
                  stroke="#63bfff"
                  strokeWidth="3"
                />
              </svg>
              <div className="axis">
                {[4, 3, 2, 1, 0].map((i) => (
                  <span key={i}>
                    {dates[Math.round(((4 - i) * days) / 4)]
                      .slice(5)
                      .split("-")
                      .reverse()
                      .join("/")}
                  </span>
                ))}
              </div>
            </article>
            <div className="metrics">
              {[income, spent].map((v, i) => (
                <article key={i}>
                  <div className="flex">
                    <b className={"icon " + (i ? "red" : "green")}>
                      {i ? <ArrowUpRight /> : <ArrowDownLeft />}
                    </b>
                    {i ? "Gastos del mes" : "Ingresos del mes"}
                  </div>
                  <h3>{money(v)}</h3>
                  <div className="flex">
                    <span className={i ? "red" : "green"}>
                      {hide ? "—" : compare(i, v)}
                    </span>{" "}
                    vs. mes anterior
                  </div>
                  <svg viewBox="0 0 110 50">
                    {Array.from({ length: 7 }, (_, j) => {
                      const amount = history
                        .filter(
                          (t) =>
                            Math.floor(
                              ((Number(t.fecha.slice(8)) - 1) * 7) /
                                new Date(year, month + 1, 0).getDate(),
                            ) === j,
                        )
                        .reduce(
                          (s, t) => s + Math.max(0, i ? -flow(t) : flow(t)),
                          0,
                        );
                      const height = hide ? 3 : 3 + (45 * amount) / (v || 1);
                      return (
                        <rect
                          key={j}
                          x={j * 16}
                          y={50 - height}
                          width={9}
                          height={height}
                          rx={3}
                          fill={i ? "#ff7386" : "#36d9aa"}
                        />
                      );
                    })}
                  </svg>
                </article>
              ))}
            </div>
          </section>
        )}
        <section className={!page ? "lower" : ""}>
          {page < 2 && (
            <article>
              <div className="flex">
                <h4>{page ? "Historial" : "Últimos movimientos"}</h4>
                {!page ? (
                  <button className="link" onClick={() => goto(1)}>
                    Ver todos <ArrowRight />
                  </button>
                ) : (
                  <Search />
                )}
              </div>
              {!!page && (
                <input
                  placeholder="Buscar por nombre o categoría"
                  value={q}
                  onChange={(e) => Q(e.target.value)}
                />
              )}
              {page === 1 && (
                <select
                  aria-label="Filtrar por cuenta"
                  value={account}
                  onChange={(e) => A(e.target.value)}
                >
                  <option value="">Todas las cuentas</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </select>
              )}
              {!shown.length && <p>Sin movimientos para este período.</p>}
              {shown.slice(0, page ? undefined : 5).map((t) => {
                const c = t.categoriaDetalle || t.categoria,
                  bank = (id?: string) =>
                    accounts.find((a) => a.id === id)?.nombre || "Sin asignar",
                  index = [
                    "Alimentos",
                    "Hogar",
                    "Transporte",
                    "Ocio",
                    "Comidas",
                  ].indexOf(c),
                  Icon =
                    t.categoria === "Transferencia"
                      ? ArrowLeftRight
                      : [ShoppingCart, House, Car, Gamepad2, Utensils][index] ||
                        Briefcase;
                return (
                  <div className="row" key={t.id}>
                    <b
                      className="icon"
                      style={{ color: colors[index] || colors[5] }}
                    >
                      <Icon />
                    </b>
                    <div>
                      {t.motivo || c}
                      <span>
                        {c} · {bank(t.cuentaOrigen)}
                        {t.categoria === "Transferencia"
                          ? " → " + bank(t.cuentaDestino)
                          : ""}
                      </span>
                    </div>
                    <div className={direction(t) > 0 ? "green" : ""}>
                      {direction(t) > 0 ? "+ " : direction(t) < 0 ? "− " : ""}
                      {money(valueOfTx(t))}
                      <span>
                        {t.id.startsWith("local-") ? "Pendiente · " : ""}
                        {t.fecha.slice(5).split("-").reverse().join("/")}
                      </span>
                    </div>
                  </div>
                );
              })}
            </article>
          )}
          {(page === 0 || page === 2) && (
            <article>
              <h4>Gastos por categoría</h4>
              <div
                className="gf-ring"
                style={{
                  background:
                    spent && !hide
                      ? "conic-gradient(" + donut + ")"
                      : "var(--edge)",
                }}
              >
                <div>
                  <span>Total del mes</span>
                  {money(spent)}
                </div>
              </div>
              {!parts.length && <p>Todavía no hay gastos este mes.</p>}
              {parts.map(({ i, name, v }) => (
                <div key={i} className="legend">
                  <i style={{ background: colors[i % 6] }} />
                  {name}
                  <span>{money(v)}</span>
                  <b>{hide ? "—" : Math.round((100 * v) / spent) + "%"}</b>
                </div>
              ))}
            </article>
          )}
          {page === 3 && (
            <article>
              <div className="flex actions">
                <h4>Mis cuentas</h4>
                <button className="primary" onClick={() => open("account")}>
                  <Plus />
                  Agregar cuenta
                </button>
              </div>
              {accounts.map((a) => (
                <div key={a.id} className="row">
                  <Wallet />
                  <button
                    onClick={() => {
                      goto(1);
                      A(a.id);
                    }}
                  >
                    {a.nombre} · {a.tipo}
                  </button>
                  <div>{money(byAccount.get(a.id) || 0)}</div>
                </div>
              ))}
              {Math.abs(unassigned) >= 0.005 && (
                <div className="row">
                  Saldo sin asignar y ajustes anteriores
                  <div>{money(unassigned)}</div>
                </div>
              )}
              {!accounts.length && (
                <p>
                  Agregá tu banco, billetera o efectivo para separar tus saldos.
                </p>
              )}
              {(accounts.length > 1 ||
                (accounts.length > 0 && unassigned > 0)) && (
                <button
                  className="link"
                  onClick={() => {
                    open("entry");
                    K("Transferencia");
                  }}
                >
                  <ArrowLeftRight />
                  Transferir entre cuentas
                </button>
              )}
              <div className="row">
                Total en cuentas y efectivo
                <div>{money(summary.accountsTotal + summary.cash)}</div>
              </div>
              <p>
                Los saldos incluyen todos los movimientos. Seleccioná una cuenta
                para ver su historial mensual.
              </p>
            </article>
          )}
        </section>
        <footer>
          <button className="link" onClick={classic}>
            Panel clásico · Inversiones, préstamos, edición y ajustes{" "}
            <ArrowRight />
          </button>
        </footer>
      </main>
      {modal && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) M("");
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            onSubmit={add}
            onKeyDown={(e) => {
              if (e.key === "Escape" && !busy) M("");
            }}
          >
            <div className="flex">
              <h4>
                {modal === "account" ? "Agregar cuenta" : "Nuevo movimiento"}
              </h4>
              <button
                type="button"
                disabled={busy}
                aria-label="Cerrar"
                onClick={() => M("")}
              >
                <X />
              </button>
            </div>
            {modal === "account" ? (
              <>
                <label>
                  Nombre
                  <input
                    required
                    autoFocus
                    name="name"
                    maxLength={50}
                    placeholder="Ej. Mercado Pago"
                  />
                </label>
                <label>
                  Tipo
                  <select name="type">
                    <option>Banco</option>
                    <option>Billetera</option>
                    <option>Efectivo</option>
                  </select>
                </label>
                <label>
                  Saldo inicial en pesos
                  <input
                    required
                    type="number"
                    min="0"
                    step=".01"
                    name="amount"
                    defaultValue="0"
                  />
                </label>
                <p>
                  El saldo inicial se suma al patrimonio. Si ese dinero ya está
                  registrado, empezá en cero y utilizá una transferencia.
                </p>
              </>
            ) : (
              <>
                <div className="flex">
                  {(["Gasto", "Ingreso", "Transferencia"] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={kind === n ? "selected" : ""}
                      onClick={() => {
                        K(n);
                        E("");
                      }}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <label>
                  Importe en pesos
                  <input
                    autoFocus
                    required
                    type="number"
                    min=".01"
                    step=".01"
                    name="amount"
                    placeholder="$ 0,00"
                  />
                </label>
                <label>
                  Fecha
                  <input
                    type="date"
                    name="date"
                    required
                    defaultValue={localDate(end)}
                  />
                </label>
                <label>
                  Detalle
                  <input
                    name="name"
                    maxLength={100}
                    placeholder="Ej. Supermercado"
                  />
                </label>
                {kind !== "Transferencia" && (
                  <label>
                    Categoría
                    <select name="category">
                      {settings.categorias.map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  {kind === "Transferencia" ? "Desde" : "Cuenta"}
                  <select
                    name="from"
                    required={kind === "Transferencia"}
                    defaultValue={account || accounts[0]?.id || ""}
                  >
                    <option
                      value={kind === "Transferencia" ? "unassigned" : ""}
                    >
                      Sin asignar
                    </option>
                    {accounts.map((a) => (
                      <option value={a.id} key={a.id}>
                        {a.nombre}
                      </option>
                    ))}
                  </select>
                </label>
                {kind === "Transferencia" && (
                  <label>
                    Hasta
                    <select name="to" required defaultValue="">
                      <option value="">Seleccionar destino</option>
                      <option value="unassigned">Sin asignar</option>
                      {accounts.map((a) => (
                        <option value={a.id} key={a.id}>
                          {a.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {(!accounts.length ||
                  (kind === "Transferencia" && accounts.length < 2)) && (
                  <button
                    className="link"
                    type="button"
                    onClick={() => open("account")}
                  >
                    + Agregar cuenta
                  </button>
                )}
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="primary">
              {busy
                ? "Guardando…"
                : modal === "account"
                  ? "Crear cuenta"
                  : "Registrar " + kind.toLowerCase()}
            </button>
          </form>
        </div>
      )}
      {toast && (
        <div role="status" className="toast">
          <Check />
          {toast}
        </div>
      )}
    </div>
  );
}
