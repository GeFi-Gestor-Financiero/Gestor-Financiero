import ProfileActions, { type ProfileAction } from "./ProfileActions";
import { repaymentPerson } from "../lib/loans";
import Loans from "./Loans";
import type { LoanAction } from "../lib/loans";
import { useAccountNames } from "../lib/useAccountNames";
import { writeMessage, isDailyWriteLimit } from "../lib/writeErrors";
import React, { useState } from "react";
import {
  LayoutDashboard,
  ArrowLeftRight,
  RefreshCw,
  ChartPie,
  Wallet,
  HandCoins,
  Pencil,
  Trash2,
  Star,
  Plus,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Banknote,
  Landmark,
  TrendingDown,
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
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import type { Transaction, Account, UserSettings, Loan } from "../types";
import {
  availableBalances,
  cents,
  flow,
  direction,
  movementTone,
  originalAmount,
} from "../lib/ledger";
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
const nav = ["Resumen", "Movimientos", "Categorías", "Cuentas", "Préstamos"],
  ni = [LayoutDashboard, ArrowLeftRight, ChartPie, Wallet, HandCoins];
const cash = (n: number) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(n);
type Props = {
  loans: Loan[];
  onDeleteLoan: (loan: Loan) => Promise<void>;
  submitLoan: (action: LoanAction) => Promise<void>;
  ownerId: string;
  investments: { name: string; value: number }[];
  settings: UserSettings;
  save: (s: UserSettings) => Promise<void>;
  accounts: Account[];
  rows: Transaction[];
  name: string;
  photoURL?: string | null;
  onProfileAction: (action: ProfileAction) => Promise<void>;
  summary: {
    income: number;
    expense: number;
    patrimonio: number;
    accountsTotal: number;
    accounts: number;
    max: number;
    cash: number;
    investment: number;
    savings: number;
    historicalBase: number;
    bankOpenings: number;
    accountChanges: number;
    cashMovements: number;
    reserved: number;
  };
  month: number;
  year: number;
  period: (m: number, y: number) => void;
  onSettings: () => void;
  classic: () => void;
  status: string;
  adjustmentPending?: boolean;
  adjustmentError?: string;
  discardAdjustment?: () => void;
  onRetrySync?: () => Promise<number>;
  profileEmail?: string;
  editAccount: (
    account: Account,
    name: string,
    delta: number,
    offset?: Account,
  ) => Promise<void>;
  setPrimaryAccount: (id: string) => Promise<void>;
  create: (
    a: Pick<Account, "nombre" | "tipo" | "saldoInicial">,
    makePrimary?: boolean,
  ) => Promise<void>;
  onDeleteTransaction: (id: string) => Promise<void>;
  onEditTransaction: (transaction: Transaction) => Promise<void>;
  register: (t: Omit<Transaction, "id" | "createdAt" | "uid">) => Promise<void>;
};
export default function Dashboard({
  ownerId,
  loans,
  onDeleteLoan,
  submitLoan,
  investments,
  settings,
  save,
  accounts: cloudAccounts,
  rows,
  name,
  photoURL,
  onProfileAction,
  summary,
  month,
  year,
  period,
  onSettings,
  classic,
  status,
  adjustmentPending,
  adjustmentError,
  discardAdjustment,
  onRetrySync,
  profileEmail,
  create,
  setPrimaryAccount,
  editAccount,
  register,
  onEditTransaction,
  onDeleteTransaction,
}: Props) {
  const names = useAccountNames(ownerId, cloudAccounts, editAccount);
  const { accounts } = names;
  const [requested, request] = useState(
    () =>
      new URLSearchParams(window.location.search)
        .get("principal")
        ?.trim()
        .slice(0, 50) || "",
  );
  const [page, P] = useState(requested ? 3 : 0),
    [modal, M] = useState(() =>
      new URLSearchParams(window.location.search).get("desglose") === "1"
        ? "wealth"
        : "",
    ),
    [kind, K] = useState<"Gasto" | "Ingreso" | "Transferencia" | "Inversion">(
      "Gasto",
    ),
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
      [t.motivo, t.categoria, t.categoriaDetalle, t.userCategory]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const { byAccount, bankId, cashId, unallocatedBank, unallocatedCash } =
    availableBalances(accounts, rows, summary, settings.reservedFunds);
  const primary =
    accounts.find(
      (a) => a.id === settings.primaryAccountId && a.tipo !== "Efectivo",
    ) || accounts.find((a) => a.id === bankId);
  const suggested = accounts.find(
    (a) => a.nombre.trim().toLowerCase() === requested.toLowerCase(),
  );
  const [source, setSource] = useState(""),
    [destination, setDestination] = useState(""),
    [amountText, setAmountText] = useState("");
  const [newType, setNewType] = useState("Banco");
  const [primaryError, setPrimaryError] = useState("");
  const choosePrimary = async (a: Account) => {
    if (busy) return;
    B(true);
    setPrimaryError("");
    try {
      await setPrimaryAccount(a.id);
      request("");
      S(a.nombre + " · Cuenta principal");
      window.setTimeout(() => S(""), 3000);
    } catch (err) {
      setPrimaryError(
        writeMessage(
          err,
          "No se pudo guardar la cuenta principal. Verificá la conexión y volvé a intentar.",
        ),
      );
    } finally {
      B(false);
    }
  };
  const [editing, setEditing] = useState<{
    account: Account;
    before: number;
  } | null>(null);
  const editKey = (id: string) => "gefi:accountDraft:" + ownerId + ":" + id;
  const [editName, setEditName] = useState("");
  const [savedDraft, setSavedDraft] = useState(false);
  const clearDraft = (id: string) => {
    try {
      sessionStorage.removeItem(editKey(id));
    } catch {}
    setSavedDraft(false);
  };
  const [draft, setDraft] = useState("");
  const [offsetId, setOffsetId] = useState("");
  const offset = accounts.find((a) => a.id === offsetId);
  const changeAmount =
    editing && draft !== ""
      ? (cents(Number(draft)) - cents(editing.before)) / 100
      : 0;
  const available = summary.accounts + summary.cash;
  const startEdit = (a: Account) => {
    const before = byAccount.get(a.id) ?? 0;
    setEditing({ account: a, before });
    setEditName(a.nombre);
    setDraft(before.toFixed(2));
    setOffsetId("");
    setSavedDraft(false);
    open("edit");
    try {
      const saved = JSON.parse(sessionStorage.getItem(editKey(a.id)) || "null");
      if (
        saved &&
        saved.before === before &&
        saved.original === a.nombre &&
        typeof saved.name === "string" &&
        typeof saved.amount === "string"
      ) {
        setEditName(saved.name);
        setDraft(saved.amount);
        setSavedDraft(true);
        if (accounts.some((other) => other.id === saved.offsetId))
          setOffsetId(saved.offsetId);
      } else if (saved) clearDraft(a.id);
    } catch {}
  };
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
  let angle = 0;
  const donut = parts
    .map(({ i, v }) => {
      const start = angle;
      angle += (360 * v) / spent;
      return colors[i % 6] + " " + start + "deg " + angle + "deg";
    })
    .join(",");
  const goto = (i: number) => {
    P(i);
    Q("");
    A("");
    window.scrollTo(0, 0);
  };
  const open = (mode: string) => {
    S("");
    E("");
    M(mode);
    setSource(account || primary?.id || cashId || "");
    setAmountText("");
    setDestination("");
    setNewType(requested && !suggested ? "Billetera" : "Banco");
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
  const indicators = [
    {
      label: "En cuentas",
      value: summary.accounts,
      icon: Landmark,
      tone: "neutral",
      hint: primary ? primary.nombre + " · Principal" : "Disponible ahora",
    },
    {
      label: "Efectivo",
      value: summary.cash,
      icon: Banknote,
      tone: "green",
      hint: "Saldo actual",
    },
    {
      label: "Mayor gasto",
      value: summary.max,
      icon: TrendingDown,
      tone: "red",
      hint: label,
    },
    {
      label: "Gasto total",
      value: spent,
      icon: ArrowUpRight,
      tone: "red",
      hint: label,
    },
  ];
  const [trashTarget, setTrashTarget] = useState<Transaction | null>(null);
  const [trashError, setTrashError] = useState("");
  async function trashMovement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trashTarget || busy) return;
    B(true);
    setTrashError("");
    try {
      await onDeleteTransaction(trashTarget.id);
      setTrashTarget(null);
      S("Movimiento enviado a la papelera");
      window.setTimeout(() => S(""), 3500);
    } catch (error) {
      setTrashError(
        writeMessage(
          error,
          "No se pudo enviar a la papelera. Volvé a intentar.",
        ),
      );
    } finally {
      B(false);
    }
  }
  const [movement, setMovement] = useState<Transaction | null>(null);
  const [movementError, setMovementError] = useState("");
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncResult, setSyncResult] = useState<{
    text: string;
    error: boolean;
  } | null>(null);
  const syncNow = async () => {
    if (!onRetrySync || syncBusy) return;
    setSyncBusy(true);
    setSyncResult(null);
    names.reload();
    try {
      const count = await onRetrySync();
      setSyncResult({
        text:
          count === 1
            ? "Datos actualizados. Hay 1 movimiento confirmado en la nube."
            : `Datos actualizados. Hay ${count} movimientos confirmados en la nube.`,
        error: false,
      });
    } catch (error) {
      setSyncResult({
        text: writeMessage(
          error,
          "No se pudo consultar la nube. Revisá la conexión y volvé a intentar.",
        ),
        error: true,
      });
    } finally {
      setSyncBusy(false);
    }
  };
  const [profileOpen, setProfileOpen] = useState(false);
  const avatar = (
    <b className="avatar">
      {photoURL && failedPhoto !== photoURL ? (
        <img
          src={photoURL}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailedPhoto(photoURL)}
        />
      ) : (
        name[0]?.toUpperCase()
      )}
    </b>
  );

  const hasProtectedCategory = (t: Transaction) =>
    t.categoria === "Prestamo" ||
    t.balanceTarget !== undefined ||
    t.categoriaDetalle === "Corrección de saldo" ||
    /^Corrección de\s/i.test(t.motivo || "");
  const categoryOnly = (t: Transaction) =>
    hasProtectedCategory(t) && !repaymentPerson(t);
  const movementType = (t: Transaction) => {
    if (t.categoria === "Ef+" || t.categoria === "Efectivo") return "Ingreso";
    if (t.categoria === "Ef-" || t.categoria === "Gasto efectivo")
      return "Gasto";
    return t.categoria;
  };
  const saveMovement = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!movement || busy) return;
    const data = new FormData(event.currentTarget);
    const onlyCategory = categoryOnly(movement);
    const fecha = onlyCategory
      ? movement.fecha
      : String(data.get("date") || "");
    const monto = onlyCategory ? movement.monto : Number(data.get("amount"));
    const tipo = (
      onlyCategory || repaymentPerson(movement)
        ? movement.categoria
        : String(data.get("type"))
    ) as Transaction["categoria"];
    const cuentaOrigen = onlyCategory
      ? movement.cuentaOrigen
      : String(data.get("from") || "");
    const cuentaDestino = onlyCategory
      ? movement.cuentaDestino
      : tipo === "Transferencia" || repaymentPerson(movement)
        ? String(data.get("to") || "")
        : "";
    if (
      !fecha ||
      !Number.isFinite(monto) ||
      monto <= 0 ||
      (tipo === "Transferencia" &&
        (!cuentaOrigen || !cuentaDestino || cuentaOrigen === cuentaDestino))
    ) {
      setMovementError("Revisá la fecha, el importe y las cuentas elegidas.");
      return;
    }
    const cashSource = accounts.some(
      (a) => a.id === cuentaOrigen && a.tipo === "Efectivo",
    );
    const keepType =
      tipo === movementType(movement) &&
      cuentaOrigen === (movement.cuentaOrigen || "");
    const categoria = keepType
      ? movement.categoria
      : cashSource && tipo === "Ingreso"
        ? "Ef+"
        : cashSource && tipo === "Gasto"
          ? "Ef-"
          : tipo;
    B(true);
    setMovementError("");
    try {
      await onEditTransaction({
        ...movement,
        fecha,
        monto,
        categoria,
        cuentaOrigen,
        cuentaDestino,
        motivo: hasProtectedCategory(movement)
          ? movement.motivo
          : String(data.get("detail") || "").trim(),
        ...(hasProtectedCategory(movement)
          ? { userCategory: String(data.get("category") || "").trim() }
          : { categoriaDetalle: String(data.get("category") || "").trim() }),
      });
      setMovement(null);
      period(Number(fecha.slice(5, 7)) - 1, Number(fecha.slice(0, 4)));
      S("Movimiento actualizado");
      window.setTimeout(() => S(""), 3500);
    } catch (error) {
      setMovementError(
        writeMessage(
          error,
          "No se pudo guardar el movimiento. Volvé a intentar.",
        ),
      );
    } finally {
      B(false);
    }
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
      if (!Number.isFinite(amount) || (modal !== "edit" && amount < 0))
        throw Error("Revisá el importe.");
      if (modal === "edit" && editing) {
        const old = editing.account;
        if (
          !title ||
          accounts.some(
            (a) =>
              a.id !== old.id &&
              a.nombre.trim().toLowerCase() === title.toLowerCase(),
          )
        )
          throw Error("Ingresá un nombre único.");
        if (
          changeAmount &&
          (names.pending.has(old.id) ||
            (offset && names.pending.has(offset.id)))
        )
          throw Error("Sincronizá el nombre antes de cambiar el saldo.");
        if (
          changeAmount &&
          (byAccount.get(old.id) !== editing.before || (offsetId && !offset))
        )
          throw Error("Los saldos cambiaron. Volvé a abrir la edición.");
        if (
          offset &&
          changeAmount > 0 &&
          changeAmount > (byAccount.get(offset.id) ?? 0)
        )
          throw Error("El saldo de la otra cuenta es insuficiente.");
        if (
          changeAmount &&
          old.tipo !== "Efectivo" &&
          summary.accountsTotal -
            summary.reserved +
            (offset ? 0 : changeAmount) <
            -0.001
        )
          throw Error(
            "Revisá los fondos reservados antes de reducir el saldo.",
          );
        if (!changeAmount && title === old.nombre) {
          clearDraft(old.id);
          M("");
          return;
        }
        if (changeAmount) await editAccount(old, title, changeAmount, offset);
        else names.rename(old, title);
        clearDraft(old.id);
        S(
          changeAmount
            ? "Ajuste guardado en este dispositivo"
            : "Nombre guardado en este dispositivo",
        );
      } else if (modal === "account") {
        if (
          !title ||
          accounts.some(
            (a) => a.nombre.trim().toLowerCase() === title.toLowerCase(),
          )
        )
          throw Error("Ingresá un nombre único.");
        await create(
          {
            nombre: title,
            tipo: get("type") as Account["tipo"],
            saldoInicial: amount,
          },
          get("makePrimary") === "on",
        );
        request("");
        if (page !== 0) goto(3);
        S("Cuenta creada");
      } else {
        const from = get("from"),
          to = get("to"),
          transfer = kind === "Transferencia",
          investing = kind === "Inversion",
          fecha = get("date");
        if (
          transfer &&
          (!from ||
            !to ||
            from === to ||
            !byAccount.has(from) ||
            !byAccount.has(to))
        )
          throw Error("Elegí dos cuentas distintas.");
        if (transfer && cents(amount) > cents(byAccount.get(from) || 0))
          throw Error("Saldo insuficiente en la cuenta de origen.");
        const cashAccount =
          accounts.find((a) => a.id === from)?.tipo === "Efectivo";
        if (investing && (!accounts.some((a) => a.id === from) || cashAccount))
          throw Error(
            "Elegí un banco o billetera como origen de la inversión.",
          );
        if (investing && cents(amount) > cents(byAccount.get(from) || 0))
          throw Error("Saldo insuficiente en la cuenta de origen.");
        await register({
          fecha,
          categoria:
            cashAccount && !transfer && !investing
              ? kind === "Ingreso"
                ? "Ef+"
                : "Ef-"
              : kind,
          monto: amount,
          moneda: "ARS",
          cotizacion: 1,
          motivo:
            title ||
            (transfer
              ? "Transferencia propia"
              : investing
                ? "Inversión"
                : kind),
          categoriaDetalle: transfer
            ? "Transacción personal"
            : investing
              ? "Inversión"
              : get("category"),
          ...(investing && get("platform")
            ? { investmentPlatform: get("platform") }
            : {}),
          cuentaOrigen: from || undefined,
          cuentaDestino: transfer ? to : undefined,
        });
        period(Number(fecha.slice(5, 7)) - 1, Number(fecha.slice(0, 4)));
        if (page !== 0) goto(transfer ? 3 : page === 1 ? 1 : 0);
        S(kind + " · " + money(amount) + " · Registrado en el dispositivo");
      }
      M("");
      window.setTimeout(() => S(""), 3500);
    } catch (err) {
      if (modal === "edit" && editing && isDailyWriteLimit(err)) {
        try {
          sessionStorage.setItem(
            editKey(editing.account.id),
            JSON.stringify({
              before: editing.before,
              original: editing.account.nombre,
              name: title,
              amount: draft,
              offsetId,
            }),
          );
          setSavedDraft(true);
        } catch {
          setSavedDraft(false);
        }
      }
      E(
        writeMessage(
          err,
          "No se pudo guardar. Revisá tu conexión y volvé a intentar.",
        ),
      );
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
        <button type="button" onClick={onSettings} aria-haspopup="dialog">
          <Settings />
          Ajustes
        </button>
        <button
          type="button"
          className="foot profile-trigger"
          aria-label="Abrir perfil"
          aria-haspopup="dialog"
          onClick={() => setProfileOpen(true)}
        >
          <div className="flex">
            {avatar}
            <div>
              {name}
              <br />
              <span>GeFi</span>
            </div>
          </div>
        </button>
      </aside>
      <main>
        <header>
          <button
            type="button"
            className="profile-trigger-mobile"
            aria-label="Abrir perfil"
            aria-haspopup="dialog"
            onClick={() => setProfileOpen(true)}
          >
            {avatar}
          </button>
          <h1>{nav[page]}</h1>
          {page === 4 && (
            <button
              aria-label={
                hide
                  ? "Mostrar montos de préstamos"
                  : "Ocultar montos de préstamos"
              }
              onClick={() => save({ ...settings, hideBalances: !hide })}
            >
              {hide ? <EyeOff /> : <Eye />}
            </button>
          )}
          <button
            aria-label="Cambiar tema"
            onClick={() => save({ ...settings, darkMode: light })}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          {page !== 4 && (
            <button className="primary" onClick={() => open("entry")}>
              <Plus />
              Nuevo movimiento
            </button>
          )}
        </header>
        {page !== 4 && (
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
        )}
        {status && (
          <div className="sync-status">
            <p role="status">
              {names.pending.size && status === "Cambios sincronizados"
                ? "Hay nombres de cuentas pendientes de sincronización"
                : status}
            </p>
            {onRetrySync && (
              <button
                type="button"
                className="link"
                disabled={syncBusy}
                onClick={syncNow}
              >
                <RefreshCw />{" "}
                {syncBusy ? "Consultando la nube…" : "Sincronizar ahora"}
              </button>
            )}
            <div
              className={
                syncResult?.error
                  ? "sync-result sync-result-error"
                  : "sync-result"
              }
              aria-live="polite"
            >
              {syncBusy ? "Conectando con GeFi…" : syncResult?.text}
            </div>
          </div>
        )}
        {adjustmentPending && (
          <div className="sync-status">
            <p role="status">
              {adjustmentError || "Ajuste de saldo pendiente de sincronización"}
            </p>
            {(adjustmentError || !navigator.onLine) && (
              <button
                type="button"
                className="link"
                onClick={discardAdjustment}
              >
                Descartar ajuste pendiente
              </button>
            )}
          </div>
        )}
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
              <button className="show-total" onClick={() => open("wealth")}>
                Ver desglose del patrimonio <ArrowRight />
              </button>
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
              <div className="monthly-income">
                Ingresos del mes <strong>{money(income)}</strong>
              </div>
            </article>
            <div className="metrics">
              {indicators.map(({ label, value, icon: Icon, tone, hint }) => (
                <article
                  key={label}
                  className={Icon === Landmark ? "account-trigger" : undefined}
                >
                  <div className="flex">
                    <b className={"icon " + tone}>
                      <Icon />
                    </b>
                    {label}
                  </div>
                  <h3>{money(value)}</h3>
                  <span className="metric-hint">{hint}</span>
                  {Icon === Landmark && (
                    <button
                      type="button"
                      aria-label="En cuentas"
                      aria-controls="account-breakdown"
                      onClick={() =>
                        document
                          .getElementById("account-breakdown")
                          ?.scrollIntoView({ block: "start" })
                      }
                    >
                      <ChevronDown />
                    </button>
                  )}
                </article>
              ))}
            </div>
          </section>
        )}
        {(page === 3 || page === 0) && (
          <article
            id="account-breakdown"
            className={page === 0 ? "home-accounts" : undefined}
          >
            <div className="flex actions">
              <h4>Mis cuentas</h4>
              <button className="primary" onClick={() => open("account")}>
                <Plus />
                Agregar cuenta
              </button>
            </div>
            {requested && (!suggested || suggested.id !== primary?.id) && (
              <div className="primary-prompt">
                {suggested && suggested.tipo !== "Efectivo" ? (
                  <button
                    disabled={busy}
                    className="link"
                    onClick={() => choosePrimary(suggested)}
                  >
                    <Star />
                    Marcar {suggested.nombre} como principal
                  </button>
                ) : !suggested ? (
                  <button className="link" onClick={() => open("account")}>
                    <Plus />
                    Agregar {requested} como cuenta principal
                  </button>
                ) : null}
              </div>
            )}
            {primaryError && <p role="alert">{primaryError}</p>}
            {Array.from(names.pending.values()).map((r) => {
              const conflict = cloudAccounts.some((a) =>
                a.id === r.id
                  ? a.nombre !== r.original
                  : a.nombre.trim().toLowerCase() === r.name.toLowerCase(),
              );
              return (
                <div key={r.id} role="status">
                  {conflict
                    ? "Revisá el nombre en conflicto"
                    : "Nombre pendiente de sincronización"}{" "}
                  · {r.name}
                  {names.error(r.id) && <p>{names.error(r.id)}</p>}
                  {!conflict && (
                    <button className="link" onClick={names.reload}>
                      Reintentar
                    </button>
                  )}
                  {(conflict || names.error(r.id) || !navigator.onLine) && (
                    <button
                      className="link"
                      onClick={() => names.discard(r.id)}
                    >
                      Descartar cambio local
                    </button>
                  )}
                </div>
              );
            })}
            {accounts.map((a) => (
              <div key={a.id} className="row account-line">
                <Wallet />
                <button
                  className="account-name"
                  onClick={() => {
                    goto(1);
                    A(a.id);
                  }}
                >
                  <strong>{a.nombre}</strong>
                  <span>
                    {a.tipo}
                    {a.id === primary?.id ? " · Principal" : ""}
                  </span>
                </button>
                <strong>{money(byAccount.get(a.id) ?? 0)}</strong>
                {a.tipo !== "Efectivo" ? (
                  <button
                    aria-label={"Marcar " + a.nombre + " como principal"}
                    aria-pressed={a.id === primary?.id}
                    title={
                      a.id === primary?.id
                        ? "Cuenta principal"
                        : "Marcar como principal"
                    }
                    className="account-star"
                    disabled={busy || a.id === primary?.id}
                    onClick={() => choosePrimary(a)}
                  >
                    <Star
                      fill={a.id === primary?.id ? "currentColor" : "none"}
                    />
                  </button>
                ) : (
                  <span aria-hidden="true" />
                )}
                <button
                  type="button"
                  className="edit-account"
                  aria-label={"Editar " + a.nombre}
                  title="Editar nombre y saldo"
                  onClick={() => startEdit(a)}
                >
                  <Pencil />
                </button>
                {page === 0 && (
                  <div className="account-shortcuts">
                    <button
                      className="link"
                      aria-label={"Movimiento en " + a.nombre}
                      onClick={() => {
                        open("entry");
                        setSource(a.id);
                      }}
                    >
                      <Plus />
                      Movimiento
                    </button>
                    {accounts.length > 1 && (
                      <button
                        className="link"
                        aria-label={"Transferir desde " + a.nombre}
                        onClick={() => {
                          open("entry");
                          setSource(a.id);
                          K("Transferencia");
                        }}
                      >
                        <ArrowLeftRight />
                        Transferir
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
            {unallocatedBank !== 0 && (
              <div className="row">
                Saldo anterior sin asignar<div>{money(unallocatedBank)}</div>
              </div>
            )}
            {unallocatedCash !== 0 && (
              <div className="row">
                Efectivo anterior sin asignar
                <div>{money(unallocatedCash)}</div>
              </div>
            )}
            {summary.reserved > 0 && (
              <p>
                Fondos reservados · {money(summary.reserved)} (fuera del
                disponible)
              </p>
            )}
            {!accounts.length && (
              <p>
                Agregá tu banco, billetera o efectivo para separar tus saldos.
              </p>
            )}
            {page === 3 && accounts.length > 1 && (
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
            {page === 3 && (
              <>
                <div className="row">
                  Disponible en cuentas
                  <div>{money(summary.accounts)}</div>
                </div>
                <div className="row">
                  Efectivo<div>{money(summary.cash)}</div>
                </div>
                <div className="row">
                  Total disponible<div>{money(available)}</div>
                </div>
                <p>
                  Usá la estrella para elegir la cuenta principal. Se
                  seleccionará al registrar movimientos. Cambiarla no mueve
                  dinero.
                </p>
              </>
            )}
          </article>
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
                const c = t.userCategory || t.categoriaDetalle || t.categoria,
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
                    t.categoria === "Prestamo"
                      ? HandCoins
                      : t.categoria === "Transferencia"
                        ? ArrowLeftRight
                        : [ShoppingCart, House, Car, Gamepad2, Utensils][
                            index
                          ] || Briefcase;
                return (
                  <div className="row movement-row" key={t.id}>
                    <b className={"icon " + movementTone(t)}>
                      <Icon />
                    </b>
                    <div>
                      {t.motivo || c}
                      <span>
                        {c} · {bank(t.cuentaOrigen || t.cuentaDestino)}
                        {t.categoria === "Transferencia"
                          ? " → " + bank(t.cuentaDestino)
                          : ""}
                      </span>
                    </div>
                    <div
                      className={
                        "movement-amount " +
                        (t.categoria === "Prestamo"
                          ? "loan"
                          : direction(t) > 0
                            ? "green"
                            : "")
                      }
                    >
                      {direction(t) > 0 ? "+ " : direction(t) < 0 ? "− " : ""}
                      {hide ? "••••••" : originalAmount(t)}
                      <span>
                        {t.id.startsWith("local-") ? "Pendiente · " : ""}
                        {t.fecha.slice(5).split("-").reverse().join("/")}
                      </span>
                    </div>
                    {
                      <button
                        type="button"
                        className="movement-edit"
                        aria-label={"Editar movimiento " + (t.motivo || c)}
                        onClick={() => {
                          setMovementError("");
                          setMovement(t);
                        }}
                      >
                        <Pencil />
                      </button>
                    }
                    {page === 1 && t.categoria !== "Prestamo" && (
                      <button
                        type="button"
                        className="movement-edit movement-trash"
                        aria-label={"Eliminar movimiento " + (t.motivo || c)}
                        onClick={() => {
                          setTrashError("");
                          setTrashTarget(t);
                        }}
                      >
                        <Trash2 />
                      </button>
                    )}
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
          {page === 4 && (
            <Loans
              hidden={!!hide}
              loans={loans}
              accounts={accounts}
              primary={primary?.id}
              balances={byAccount}
              money={money}
              submit={submitLoan}
              onDelete={onDeleteLoan}
            />
          )}
        </section>
        <footer>
          <button className="link" onClick={classic}>
            Panel clásico · Inversiones, préstamos y edición <ArrowRight />
          </button>
        </footer>
      </main>
      {profileOpen && (
        <ProfileActions
          name={name}
          email={profileEmail}
          close={() => setProfileOpen(false)}
          execute={onProfileAction}
          openClassic={() => {
            setProfileOpen(false);
            classic();
          }}
        />
      )}
      {trashTarget && (
        <div className="overlay">
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Eliminar movimiento"
            onSubmit={trashMovement}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !busy) setTrashTarget(null);
            }}
          >
            <div className="flex">
              <h4>Eliminar movimiento</h4>
              <button
                type="button"
                aria-label="Cerrar"
                disabled={busy}
                onClick={() => setTrashTarget(null)}
              >
                <X />
              </button>
            </div>
            <p>
              Se enviará{" "}
              <strong>{trashTarget.motivo || trashTarget.categoria}</strong> a
              la papelera y se recalcularán los saldos. Podés restaurarlo desde
              Ajustes → Papelera durante 30 días.
            </p>
            {trashError && <p role="alert">{trashError}</p>}
            <div className="movement-trash-actions">
              <button
                autoFocus
                type="button"
                disabled={busy}
                onClick={() => setTrashTarget(null)}
              >
                Cancelar
              </button>
              <button type="submit" className="profile-danger" disabled={busy}>
                {busy ? "Eliminando…" : "Enviar a la papelera"}
              </button>
            </div>
          </form>
        </div>
      )}
      {movement && (
        <div className="overlay">
          <form
            aria-label="Editar movimiento"
            role="dialog"
            aria-modal="true"
            onSubmit={saveMovement}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !busy) setMovement(null);
            }}
          >
            <div className="flex">
              <h4>Editar movimiento</h4>
              <button
                type="button"
                disabled={busy}
                aria-label="Cerrar"
                onClick={() => setMovement(null)}
              >
                <X />
              </button>
            </div>
            {categoryOnly(movement) ? (
              <p>{movement.motivo || movement.categoria}</p>
            ) : (
              <>
                {repaymentPerson(movement) ? (
                  <p>Devolución de {repaymentPerson(movement)}</p>
                ) : (
                  <label>
                    Tipo de movimiento
                    <select name="type" defaultValue={movementType(movement)}>
                      <option value="Gasto">Gasto</option>
                      <option value="Ingreso">Ingreso</option>
                      <option value="Transferencia">Transferencia</option>
                      {["Inversion", "Desinversion", "Ahorro"].includes(
                        movement.categoria,
                      ) && (
                        <option value={movement.categoria}>
                          {movement.categoria}
                        </option>
                      )}
                    </select>
                  </label>
                )}
                <label>
                  Importe en {movement.moneda || "ARS"}
                  <input
                    name="amount"
                    type={hide ? "password" : "number"}
                    inputMode="decimal"
                    step="any"
                    autoFocus
                    required
                    defaultValue={movement.monto}
                  />
                </label>
                <label>
                  Fecha
                  <input
                    name="date"
                    type="date"
                    required
                    defaultValue={movement.fecha}
                  />
                </label>
                {!repaymentPerson(movement) && (
                  <>
                    <label>
                      Detalle
                      <input name="detail" defaultValue={movement.motivo} />
                    </label>
                  </>
                )}
                {(["from", "to"] as const)
                  .filter(
                    (field) => !repaymentPerson(movement) || field === "to",
                  )
                  .map((field) => {
                    const id =
                      field === "from"
                        ? movement.cuentaOrigen
                        : movement.cuentaDestino;
                    return (
                      <label key={field}>
                        {field === "from"
                          ? "Cuenta de origen"
                          : repaymentPerson(movement)
                            ? "Cuenta de destino"
                            : "Destino (para transferencias)"}
                        <select name={field} defaultValue={id || ""}>
                          <option value="">Sin asignar</option>
                          {id &&
                            !accounts.some((account) => account.id === id) && (
                              <option value={id}>Cuenta anterior</option>
                            )}
                          {accounts.map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.nombre}
                            </option>
                          ))}
                        </select>
                      </label>
                    );
                  })}
              </>
            )}
            <label>
              Categoría
              <input
                name="category"
                autoFocus={categoryOnly(movement)}
                list="movement-categories"
                defaultValue={
                  movement.userCategory ??
                  (hasProtectedCategory(movement)
                    ? ""
                    : movement.categoriaDetalle)
                }
              />
            </label>
            <datalist id="movement-categories">
              {settings.categorias.map((category) => (
                <option key={category} value={category} />
              ))}
            </datalist>
            {movementError && <p role="alert">{movementError}</p>}
            <button className="primary" disabled={busy}>
              {busy ? "Guardando…" : "Guardar movimiento"}
            </button>
          </form>
        </div>
      )}
      {modal === "wealth" && (
        <div
          className="overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) M("");
          }}
        >
          <article
            className="wealth"
            role="dialog"
            aria-modal="true"
            aria-label="Desglose del patrimonio"
            onKeyDown={(e) => {
              if (e.key === "Escape") M("");
            }}
          >
            <div className="flex">
              <h4>Desglose del patrimonio</h4>
              <button autoFocus aria-label="Cerrar" onClick={() => M("")}>
                <X />
              </button>
            </div>
            <p>Importes en pesos argentinos · {label}</p>
            {[
              {
                name: "Cuentas",
                amount: summary.accounts,
                items: [
                  [
                    "Saldos iniciales y ajustes de cuentas",
                    summary.bankOpenings,
                  ],
                  ["Base histórica fija", summary.historicalBase],
                  ["Movimientos y ajustes", summary.accountChanges],
                  ["Fondos reservados", -summary.reserved],
                  ...(summary.accountsTotal < summary.reserved
                    ? [
                        [
                          "Ajuste al disponible mínimo de cero",
                          summary.reserved - summary.accountsTotal,
                        ],
                      ]
                    : []),
                ],
              },
              {
                name: "Efectivo",
                amount: summary.cash,
                items: [
                  [
                    "Saldo inicial y ajustes",
                    summary.cash - summary.cashMovements,
                  ],
                  ["Movimientos de efectivo", summary.cashMovements],
                ],
              },
              {
                name: "Inversiones",
                amount: summary.investment,
                items: investments
                  .filter((i) => i.value !== 0)
                  .map((i) => [i.name, i.value]),
              },
              { name: "Ahorros", amount: summary.savings, items: [] },
            ].map(({ name, amount, items }) => (
              <section key={name}>
                <div className="part">
                  <strong>{name}</strong>
                  <strong>{money(amount)}</strong>
                </div>
                {items.map(([title, value]) => (
                  <div className="part sub" key={title}>
                    <span>{title}</span>
                    <span>{money(Number(value))}</span>
                  </div>
                ))}
              </section>
            ))}
            <div className="part total">
              <strong>Patrimonio total</strong>
              <strong>{money(balance)}</strong>
            </div>
            <p>
              Cuentas disponibles + efectivo + ahorros + inversiones. Los fondos
              reservados quedan fuera del total.
            </p>
            {!!summary.historicalBase && (
              <p>
                La base fija se aplica porque hay movimientos de la versión
                anterior. Revisá si los saldos iniciales ya incluían ese dinero.
              </p>
            )}
          </article>
        </div>
      )}
      {modal && modal !== "wealth" && (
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
                {modal === "edit"
                  ? "Editar cuenta"
                  : modal === "account"
                    ? "Agregar cuenta"
                    : "Nuevo movimiento"}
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
            {modal === "edit" && editing ? (
              <>
                <label>
                  Nombre
                  <input
                    autoFocus
                    required
                    name="name"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    maxLength={50}
                  />
                </label>
                <label>
                  Saldo disponible en pesos
                  <input
                    placeholder="Vacío conserva el saldo actual"
                    type={hide ? "password" : "number"}
                    inputMode="decimal"
                    step=".01"
                    name="amount"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                </label>
                {changeAmount !== 0 && (
                  <>
                    <label>
                      Cómo aplicar la diferencia
                      <select
                        value={offsetId}
                        onChange={(e) => setOffsetId(e.target.value)}
                      >
                        <option value="">
                          Corregir el saldo y el patrimonio
                        </option>
                        {accounts
                          .filter(
                            (a) =>
                              a.id !== editing.account.id &&
                              (a.tipo === "Efectivo") ===
                                (editing.account.tipo === "Efectivo"),
                          )
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              Redistribuir con {a.nombre}
                            </option>
                          ))}
                      </select>
                    </label>
                    <p role="status">
                      {offset
                        ? offset.nombre +
                          " quedará en " +
                          money(
                            (byAccount.get(offset.id) || 0) - changeAmount,
                          ) +
                          ". El patrimonio no cambia."
                        : "El patrimonio pasará de " +
                          money(balance) +
                          " a " +
                          money(balance + changeAmount) +
                          "."}
                    </p>
                  </>
                )}
                <p>
                  Disponible después del cambio ·{" "}
                  {money(available + (offset ? 0 : changeAmount))}. Se conservan
                  los movimientos.
                </p>
              </>
            ) : modal === "account" ? (
              <>
                <label>
                  Nombre
                  <input
                    required
                    autoFocus
                    name="name"
                    maxLength={50}
                    defaultValue={!suggested ? requested : ""}
                    placeholder="Ej. Mercado Pago"
                  />
                </label>
                <label>
                  Tipo
                  <select
                    name="type"
                    value={newType}
                    onChange={(e) => setNewType(e.target.value)}
                  >
                    <option>Banco</option>
                    <option>Billetera</option>
                    <option>Efectivo</option>
                  </select>
                </label>
                <label>
                  Saldo inicial en pesos (opcional)
                  <input
                    type="number"
                    min="0"
                    step=".01"
                    name="amount"
                    placeholder="0,00"
                  />
                </label>
                {newType !== "Efectivo" && (
                  <label className="make-primary">
                    <input
                      type="checkbox"
                      name="makePrimary"
                      defaultChecked={!!requested && !suggested}
                    />
                    Usar como cuenta principal
                  </label>
                )}
                <p>
                  Si lo dejás vacío, la cuenta empieza en $0. El saldo inicial
                  se suma al patrimonio. Si ese dinero ya está registrado,
                  empezá en cero y utilizá una transferencia.
                </p>
              </>
            ) : (
              <>
                <div className="flex movement-kinds">
                  {(
                    ["Gasto", "Ingreso", "Transferencia", "Inversion"] as const
                  ).map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={kind === n ? "selected" : ""}
                      onClick={() => {
                        K(n);
                        if (
                          n === "Inversion" &&
                          !accounts.some(
                            (a) => a.id === source && a.tipo !== "Efectivo",
                          )
                        )
                          setSource(primary?.id || bankId || "");
                        E("");
                      }}
                    >
                      {n === "Inversion" ? "Inversión" : n}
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
                    value={amountText}
                    onChange={(e) => setAmountText(e.target.value)}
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
                    placeholder={
                      kind === "Transferencia"
                        ? "Transferencia propia"
                        : "Ej. Supermercado"
                    }
                  />
                </label>
                {kind === "Inversion" ? (
                  <label>
                    Plataforma de inversión
                    <select name="platform">
                      <option value="">Sin plataforma</option>
                      {settings.investmentPlatforms?.map((name) => (
                        <option key={name}>{name}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  kind !== "Transferencia" && (
                    <label>
                      Categoría
                      <select name="category">
                        {settings.categorias.map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                  )
                )}
                <label>
                  {kind === "Transferencia" || kind === "Inversion"
                    ? "Desde"
                    : "Cuenta"}
                  <select
                    name="from"
                    required={kind === "Transferencia" || kind === "Inversion"}
                    value={source}
                    onChange={(e) => {
                      setSource(e.target.value);
                      if (destination === e.target.value) setDestination("");
                    }}
                  >
                    {!bankId && kind !== "Transferencia" && (
                      <option value="">Sin cuenta</option>
                    )}
                    {kind === "Inversion" && (
                      <option value="">Elegí una cuenta</option>
                    )}
                    {accounts
                      .filter(
                        (a) => kind !== "Inversion" || a.tipo !== "Efectivo",
                      )
                      .map((a) => (
                        <option value={a.id} key={a.id}>
                          {a.nombre}
                        </option>
                      ))}
                  </select>
                </label>
                {kind === "Transferencia" && (
                  <>
                    <div className="transfer-source">
                      <span>
                        Disponible · {money(byAccount.get(source) ?? 0)}
                      </span>
                      {!hide && (
                        <button
                          type="button"
                          className="link"
                          disabled={(byAccount.get(source) ?? 0) <= 0}
                          onClick={() =>
                            setAmountText(String(byAccount.get(source)))
                          }
                        >
                          Usar todo
                        </button>
                      )}
                    </div>
                    <label>
                      Hasta
                      <select
                        name="to"
                        required
                        value={destination}
                        onChange={(e) => setDestination(e.target.value)}
                      >
                        <option value="">Seleccionar destino</option>
                        {accounts
                          .filter((a) => a.id !== source)
                          .map((a) => (
                            <option value={a.id} key={a.id}>
                              {a.nombre}
                            </option>
                          ))}
                      </select>
                    </label>
                    <p>
                      Se registra como transacción personal en GeFi. El
                      patrimonio, los ingresos y los gastos no cambian. No envía
                      dinero al banco.
                    </p>
                  </>
                )}
                {(!accounts.length ||
                  (kind === "Inversion" && !bankId) ||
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
            {modal === "edit" && editing && savedDraft && (
              <div>
                <p role="status">
                  Borrador en esta pestaña. Los cambios todavía no se aplicaron.
                </p>
                <button
                  className="link"
                  type="button"
                  onClick={() => {
                    clearDraft(editing.account.id);
                    startEdit(editing.account);
                  }}
                >
                  Descartar borrador
                </button>
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="primary">
              {busy
                ? "Guardando…"
                : modal === "edit"
                  ? "Guardar cambios"
                  : modal === "account"
                    ? "Crear cuenta"
                    : kind === "Inversion"
                      ? "Registrar inversión"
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
