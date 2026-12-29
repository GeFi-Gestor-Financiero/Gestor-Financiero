export type TransactionType = 'Ingreso' | 'Gasto' | 'Inversion' | 'Desinversion' | 'Ahorro' | 'Efectivo' | 'Gasto efectivo' | 'Transferencia' | 'Prestamo' | 'Ef+' | 'Ef-';

export interface Transaction {
  id: string;
  fecha: string;
  categoria: TransactionType;
  monto: number;
  moneda?: string;
  cotizacion?: number;
  motivo: string;
  categoriaDetalle?: string;
  userCategory?: string;
  /** Plataforma o cuenta de inversión elegida al registrar el movimiento. */
  investmentPlatform?: string;
  cuentaOrigen?: string;
  cuentaDestino?: string;
  createdAt: number;
  uid: string;
  deletedAt?: number;
  accountDelta?: number;
  accountDeltaBeforeTrash?: number;
  balanceOrigin?: 'baseline' | 'new';
  balanceTarget?: number;
  repaymentAllocations?: { loanId: string; monto: number }[];
  loanRepaid?: number;
  loanId?: string;
  loanCashDelta?: number;
}

export interface Account { id: string; nombre: string; tipo: 'Banco' | 'Billetera' | 'Efectivo'; moneda: string; saldoInicial: number; activa: boolean; priorUnassigned?: number; balanceAdjustment?: number; lastAdjustmentId?: string; createdAt?: number; }
export interface FixedExpense { id: string; nombre: string; monto: number; moneda: string; categoria: string; cuentaId: string; frecuencia: 'Mensual' | 'Semanal' | 'Anual'; proximoVencimiento: string; estado: 'Pendiente' | 'Pagado'; }
export interface LoanPayment { movementId?: string; fecha: string; monto: number; nota?: string; }
export interface Loan { createdAt?: number; id: string; persona: string; monto: number; moneda: string; motivo: string; fecha: string; estado: 'Pendiente' | 'Pagado'; cuentaId?: string; fechaEstimada?: string; pagos: LoanPayment[]; }
export interface ReservedFund { id: string; nombre: string; monto: number; cuentaId?: string; createdAt: number; }
export interface QuickLink { id: string; nombre: string; url: string; }
export interface SavingsGoal { id: string; nombre: string; objetivo: number; }
export interface FinancialPlan { id: string; nombre: string; objetivo: number; fechaObjetivo: string; }
export interface PaymentReminder { id: string; nombre: string; monto?: number; moneda: string; fecha: string; estado: 'Pendiente' | 'Pagado'; avisoDias: number; }
export interface IolPositionSnapshot { symbol: string; description?: string; quantity: number; unitPriceArs: number; valuationArs: number; dailyChangePct?: number; }
export interface IolInvestmentSnapshot {
  provider: 'iol';
  valuationArs: number;
  initialInvestedArs?: number;
  totalGainArs?: number;
  totalGainPct?: number;
  dailyChangeArs?: number;
  dailyChangePct?: number;
  marketDate: string;
  updatedAt: number;
  positions: IolPositionSnapshot[];
}
export interface MonthlyClosure {
  id: string;
  period: string;
  closedAt: number;
  currency: string;
  income: number;
  expense: number;
  invested: number;
  maxExpense: number;
  closingBank: number;
  closingCash: number;
  closingInvestments: number;
  closingSavings: number;
  closingPatrimony: number;
  emailStatus?: 'pending' | 'sent' | 'skipped' | 'failed';
  emailSentAt?: number;
}
export interface UserSettings { primaryAccountId?: string; darkMode: boolean; hideBalances: boolean; monedaBase: string; monedas: string[]; categorias: string[]; widgets: string[]; quickLinks: QuickLink[]; showSavings?: boolean; onboardingCompleted?: boolean; currencySetupCompleted?: boolean; language?: 'es' | 'en'; budgets?: Record<string, number>; savingsGoals?: SavingsGoal[]; financialPlans?: FinancialPlan[]; fontScale?: 'normal' | 'large' | 'extraLarge'; investmentPlatforms?: string[]; investmentBalanceOverrides?: Record<string, number>; paymentReminders?: PaymentReminder[]; reservedFunds?: ReservedFund[]; monthlyEmailSummary?: boolean; paymentEmailReminders?: boolean; }

export interface MonthSummary {
  plataInicial: number;
  ingresos: number;
  gastos: number;
  inversiones: number;
  dineroEnCuenta: number; // plataInicial + ingresos - gastos - inversiones (only bank / non-cash entries)
  efectivo: number; // sum of Ef+ minus Ef- up to the selected month
  totalActual: number; // dineroEnCuenta + efectivo
  patrimonioTotal?: number;
  mayorGasto?: number;
}
