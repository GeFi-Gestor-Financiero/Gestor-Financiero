import { localDate } from '../lib/transactionSync';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { motion, useSpring } from 'motion/react';
import {
  ArrowLeft,
  ArrowDownLeft, ArrowRight, ArrowUpRight, CalendarDays,
  ChevronLeft, ChevronRight, CircleDollarSign, HandCoins, Home, Landmark, LineChart,
  Plus, Search, ShieldCheck, SlidersHorizontal, Target,
  UserRound, WalletCards, Trash2, Check, X, EyeOff, Moon, Sun,
  LogOut, Download, Globe2, CircleHelp, Mail, Sparkles, KeyRound, FileText, Pencil, BellRing, Cloud,
} from 'lucide-react';
import { Account, Loan, Transaction, UserSettings } from '../types';
import SmartTransactionInput from './SmartTransactionInput';

type Screen = 'home' | 'activity' | 'add' | 'transfer' | 'loan' | 'plan' | 'profile';

const money = (value: number, currency: string) => new Intl.NumberFormat('es-AR', {
  style: 'currency', currency, maximumFractionDigits: 2,
}).format(value);

type MobileConceptProps = {
  userName: string;
  userEmail: string;
  userPhotoURL?: string;
  isAnonymousUser: boolean;
  summary: { patrimonio: number; accounts: number; accountsTotal: number; reserved: number; cash: number; investment: number; income: number; expense: number };
  transactions: Transaction[];
  historyTransactions: Transaction[];
  accounts: Account[];
  loans: Loan[];
  investmentBreakdown: Array<{ name: string; value: number; source?: 'manual'|'iol'; initialInvestedArs?: number; totalGainArs?: number; totalGainPct?: number; dailyChangeArs?: number; dailyChangePct?: number; marketDate?: string }>;
  settings: UserSettings;
  onAddTransaction: (data: Omit<Transaction, 'id' | 'createdAt' | 'uid'>) => Promise<void>;
  onDeleteTransaction: (id: string) => Promise<void>;
  onEditTransaction: (transaction: Transaction) => Promise<void>;
  onAddAccount: (data: { nombre: string; tipo: Account['tipo']; saldoInicial: number }) => Promise<void>;
  onDeleteAccount: (id: string) => Promise<void>;
  onSaveSettings: (settings: UserSettings) => Promise<void>;
  onRepayLoan: (loan: Loan, amount: number, accountId: string) => Promise<void>;
  onAddLoan: (data: { persona: string; monto: number; motivo: string; cuentaId: string; fecha?: string }) => Promise<void>;
  onRepayPerson: (person: string, amount: number, accountId: string) => Promise<void>;
  onWithdrawInvestment: (amount: number, platform: string, accountId: string) => Promise<void>;
  onClearInvestmentBalance: (platform: string) => Promise<void>;
  onCorrectBalance: (kind: 'accounts'|'cash'|'patrimony'|'investment', target: number) => Promise<void>;
  onExport: () => void;
  onMigrateToAccount: () => Promise<void>;
  onResetPassword: () => Promise<void>;
  onResetData: () => Promise<void>;
  onDeleteUserAccount: () => Promise<void>;
  onLogout: () => void;
  onOpenSupport: () => void;
};

function Topbar({ eyebrow, title }: { eyebrow: string; title: string }) {
  return <header className="mc-topbar">
    <div className="mc-topbar-brand"><img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="Logo de GeFi"/><div><p>{eyebrow}</p><h1>{title}</h1></div></div>
  </header>;
}

function Movements({ transactions, accounts, currency, hidden, limit, onHold }: { transactions: Transaction[]; accounts: Account[]; currency: string; hidden: boolean; limit?: number; onHold?: (transaction:Transaction)=>void }) {
  const holdTimer=useRef<number|undefined>(undefined);
  const visibleMovements = transactions.slice(0, limit);
  if (!visibleMovements.length) return <div className="mc-empty-state">Todavía no hay movimientos en este mes.</div>;
  return <div className="mc-movement-list">
    {visibleMovements.map(transaction => { const isLoanRepayment=transaction.categoria==='Prestamo'&&(/^Devolución de préstamo\b/i.test(transaction.motivo||'')||/^Devolución\b/i.test(transaction.categoriaDetalle||'')); const isPositive=['Ingreso','Ef+','Desinversion'].includes(transaction.categoria)||isLoanRepayment; const account=accounts.find(item=>item.id===transaction.cuentaOrigen)?.nombre||accounts.find(item=>item.id===transaction.cuentaDestino)?.nombre; const Icon=isPositive?ArrowDownLeft:transaction.categoria==='Inversion'?LineChart:transaction.categoria==='Transferencia'?ArrowRight:WalletCards; return <article key={transaction.id} className={onHold?'holdable':''} onPointerDown={()=>{if(onHold)holdTimer.current=window.setTimeout(()=>onHold(transaction),520)}} onPointerUp={()=>window.clearTimeout(holdTimer.current)} onPointerCancel={()=>window.clearTimeout(holdTimer.current)} onPointerLeave={()=>window.clearTimeout(holdTimer.current)}>
      <span className="mc-movement-icon"><Icon size={18}/></span>
      <div><strong>{transaction.motivo||transaction.categoria}</strong><small>{transaction.categoriaDetalle||transaction.categoria} · {account||transaction.fecha}</small></div>
      <b className={isPositive ? 'positive' : ''}>{hidden?'••••':`${isPositive?'+':'-'}${money(transaction.monto,currency)}`}</b>
    </article>})}
  </div>;
}

function HomeScreen({ navigate, userName, summary, transactions, accounts, loans, investmentBreakdown, settings, onSaveSettings, onAddTransaction, onDeleteTransaction, onEditTransaction, onAddLoan, onRepayPerson, onWithdrawInvestment, onClearInvestmentBalance }: { navigate: (screen: Screen) => void } & MobileConceptProps) {
  const nextPayment=[...(settings.paymentReminders||[])].filter(item=>item.estado==='Pendiente').sort((a,b)=>a.fecha.localeCompare(b.fecha))[0];
  const hour=new Date().getHours();
  const greeting=hour>=5&&hour<12?'Buenos días':hour>=12&&hour<20?'Buenas tardes':'Buenas noches';
  const [smartOpen,setSmartOpen]=useState(false);
  const [actionTransaction,setActionTransaction]=useState<Transaction|null>(null);
  const [editing,setEditing]=useState<Transaction|null>(null);
  const [investmentOpen,setInvestmentOpen]=useState(false),[investmentAmount,setInvestmentAmount]=useState(''),[investmentPlatform,setInvestmentPlatform]=useState(settings.investmentPlatforms?.[0]||''),[investmentAccount,setInvestmentAccount]=useState(accounts[0]?.id||'');
  const [loansOpen,setLoansOpen]=useState(false),[loanDetailsPerson,setLoanDetailsPerson]=useState<string|null>(null),[loanPerson,setLoanPerson]=useState<string|null>(null),[loanMode,setLoanMode]=useState<'add'|'repay'>('add'),[loanAmount,setLoanAmount]=useState(''),[loanMotive,setLoanMotive]=useState(''),[repaymentAccount,setRepaymentAccount]=useState(''),[reserveOpen,setReserveOpen]=useState(false),[reserveName,setReserveName]=useState(''),[reserveAmount,setReserveAmount]=useState(''),[reserveReleaseId,setReserveReleaseId]=useState<string|null>(null),[reserveReleaseAmount,setReserveReleaseAmount]=useState(''),[formError,setFormError]=useState('');
  const selectedInvestmentItem=investmentBreakdown.find(item=>item.name===investmentPlatform),selectedInvestment=selectedInvestmentItem?.value||0,selectedInvestmentIsSynced=selectedInvestmentItem?.source==='iol';
  const remaining=(loan:Loan)=>Math.max(0,loan.monto-(loan.pagos||[]).reduce((sum,payment)=>sum+Number(payment.monto||0),0));
  const debtTotal=loans.reduce((sum,loan)=>sum+remaining(loan),0);
  const loanGroups=[...loans.reduce((map,loan)=>{const key=loan.persona.trim().toLowerCase(),current=map.get(key)||{person:loan.persona,total:0};current.total+=remaining(loan);map.set(key,current);return map},new Map<string,{person:string;total:number}>()).values()].filter(group=>group.total>0);
  const selectedDebt=loanGroups.find(group=>group.person===loanPerson)?.total||0;
  const selectedLoanDetails=loans.filter(loan=>loan.persona.trim().toLowerCase()===loanDetailsPerson?.trim().toLowerCase()).sort((a,b)=>a.fecha.localeCompare(b.fecha));
  const cardRotateX=useSpring(0,{stiffness:240,damping:22}),cardRotateY=useSpring(0,{stiffness:240,damping:22});
  const lastCardTap=useRef(0);
  const setCardTilt=(event:PointerEvent<HTMLElement>)=>{if(event.pointerType==='mouse'&&event.buttons===0)return;const bounds=event.currentTarget.getBoundingClientRect(),x=(event.clientX-bounds.left)/bounds.width-.5,y=(event.clientY-bounds.top)/bounds.height-.5;cardRotateX.set(-y*11);cardRotateY.set(x*14);event.currentTarget.style.setProperty('--mc-card-shine-x',`${(x*92).toFixed(1)}%`);event.currentTarget.classList.add('mc-balance-tilting')};
  const resetCardTilt=(event:PointerEvent<HTMLElement>)=>{cardRotateX.set(0);cardRotateY.set(0);event.currentTarget.classList.remove('mc-balance-tilting');event.currentTarget.style.removeProperty('--mc-card-shine-x')};
  const toggleCardPrivacy=()=>void onSaveSettings({...settings,hideBalances:!settings.hideBalances});
  const resetCardMotion=()=>{cardRotateX.set(0);cardRotateY.set(0)};
  const handleCardTap=()=>{const time=Date.now();if(time-lastCardTap.current<320){lastCardTap.current=0;toggleCardPrivacy();return}lastCardTap.current=time};
  return <main className="mc-screen">
    <Topbar eyebrow="RESUMEN FINANCIERO" title={`${greeting}, ${userName.split(' ')[0]}`}/>
    <motion.div className="mc-balance-stage" aria-label="Tarjeta de patrimonio total. Deslizá o tocá dos veces para ocultar o mostrar los importes." drag="x" dragConstraints={{left:0,right:0}} dragElastic={.14} animate={{rotateY:settings.hideBalances?180:0}} transition={{duration:.18,ease:'easeOut'}} style={{transformPerspective:1000}} onTap={handleCardTap} onDragEnd={(_,info)=>{resetCardMotion();if(Math.abs(info.offset.x)>48||Math.abs(info.velocity.x)>420)toggleCardPrivacy()}}>
      <motion.section className="mc-balance mc-balance-front" aria-hidden={settings.hideBalances} style={{rotateX:cardRotateX,rotateY:cardRotateY}} onPointerDown={setCardTilt} onPointerMove={setCardTilt} onPointerUp={resetCardTilt} onPointerCancel={resetCardTilt} onPointerLeave={resetCardTilt}>
        <div className="mc-card-top">
          <strong className="mc-card-brand">GeFi</strong>
          <div className="mc-card-chip" aria-hidden="true"><i/></div>
        </div>
        <div className="mc-card-amount">
          <p className="mc-balance-title">Patrimonio total</p>
          <h2>{money(summary.patrimonio,settings.monedaBase)}</h2>
        </div>
        <div className="mc-card-footer">
          <div className="mc-card-holder"><small>Titular</small><strong>{userName}</strong></div>
          <div className="mc-card-currency"><small>Moneda</small><strong>{settings.monedaBase}</strong></div>
        </div>
      </motion.section>
      <section className="mc-balance mc-balance-back" aria-hidden={!settings.hideBalances}>
        <strong className="mc-card-brand">GeFi</strong>
        <div className="mc-card-private-status"><span><EyeOff size={30} aria-hidden="true"/></span><h2>Gestor Financiero</h2><p>Datos ocultos</p><small>Deslizá para mostrar</small></div>
        <span className="mc-card-back-hint">Privacidad activada</span>
      </section>
    </motion.div>

    <div className="mc-overview-grid">
      <button type="button" className="primary mc-overview-action" onClick={()=>setReserveOpen(true)}><Landmark size={18}/><p>Disponible en cuenta</p><strong>{settings.hideBalances?'••••':money(summary.accounts,settings.monedaBase)}</strong><small>{settings.hideBalances?'Reservado: ••••':`Reservado: ${money(summary.reserved,settings.monedaBase)}`}</small></button>
      <article><WalletCards size={18}/><p>Disponible en efectivo</p><strong>{settings.hideBalances?'••••':money(summary.cash,settings.monedaBase)}</strong></article>
      <article><ArrowUpRight size={18}/><p>Gasto total</p><strong className="expense">{settings.hideBalances?'••••':money(summary.expense,settings.monedaBase)}</strong></article>
      <button type="button" className="mc-overview-action" onClick={()=>setInvestmentOpen(true)}><LineChart size={18}/><p>Inversiones</p><strong>{settings.hideBalances?'••••':money(summary.investment,settings.monedaBase)}</strong><small>Retirar dinero</small></button>
    </div>

    <section className="mc-section">
      <div className="mc-section-title"><h3>Acciones rápidas</h3></div>
      <div className="mc-actions">
        <button onClick={() => navigate('add')}><Plus size={20}/><span>Registrar</span></button>
        <button onClick={() => setSmartOpen(true)}><Sparkles size={20}/><span>Registro inteligente</span></button>
        <button onClick={() => navigate('transfer')}><ArrowRight size={20}/><span>Transferir</span></button>
      </div>
    </section>

    <section className="mc-section">
      <div className="mc-section-title"><h3>Última actividad</h3><button onClick={() => navigate('activity')}>Ver todo</button></div>
      <Movements transactions={transactions} accounts={accounts} currency={settings.monedaBase} hidden={settings.hideBalances} limit={4} onHold={setActionTransaction}/>
      {transactions.length>0&&<small className="mc-hold-hint">Mantené presionado un movimiento para editarlo o eliminarlo.</small>}
    </section>

    {smartOpen&&<div className="mc-sheet-backdrop" onClick={()=>setSmartOpen(false)}><div className="mc-smart-sheet" onClick={event=>event.stopPropagation()}><div className="mc-sheet-head"><div><small>REGISTRO INTELIGENTE</small><h3>Contame qué pasó</h3></div><button onClick={()=>setSmartOpen(false)} aria-label="Cerrar"><X size={19}/></button></div><SmartTransactionInput accounts={accounts} categories={settings.categorias} investmentPlatforms={settings.investmentPlatforms||[]} currency={settings.monedaBase} language={settings.language||'es'} onAddTransaction={async data=>{await onAddTransaction(data);setSmartOpen(false)}}/></div></div>}
    {actionTransaction&&<div className="mc-sheet-backdrop" onClick={()=>setActionTransaction(null)}><div className="mc-action-sheet" onClick={event=>event.stopPropagation()}><div><strong>{actionTransaction.motivo||actionTransaction.categoria}</strong><small>{money(actionTransaction.monto,actionTransaction.moneda||settings.monedaBase)}</small></div><button onClick={()=>{setEditing(actionTransaction);setActionTransaction(null)}}><Pencil size={18}/>Editar movimiento</button><button className="danger" onClick={async()=>{await onDeleteTransaction(actionTransaction.id);setActionTransaction(null)}}><Trash2 size={18}/>Eliminar movimiento</button><button onClick={()=>setActionTransaction(null)}>Cancelar</button></div></div>}
    {editing&&<div className="mc-sheet-backdrop" onClick={()=>setEditing(null)}><form className="mc-sheet" onClick={event=>event.stopPropagation()} onSubmit={async event=>{event.preventDefault();await onEditTransaction(editing);setEditing(null)}}><div className="mc-sheet-head"><h3>Editar movimiento</h3><button type="button" onClick={()=>setEditing(null)}><X size={19}/></button></div><label>Fecha<input type="date" value={editing.fecha} onChange={event=>setEditing({...editing,fecha:event.target.value})}/></label><label>Importe<input type="number" min="0.01" step="any" value={editing.monto} onChange={event=>setEditing({...editing,monto:Number(event.target.value)})}/></label><label>Detalle<input value={editing.motivo||''} onChange={event=>setEditing({...editing,motivo:event.target.value})}/></label><button className="mc-submit">Guardar cambios</button></form></div>}
    {reserveOpen&&<div className="mc-sheet-backdrop" onClick={()=>setReserveOpen(false)}><div className="mc-sheet" onClick={event=>event.stopPropagation()}><div className="mc-sheet-head"><div><small>DINERO EN CUENTA</small><h3>Reservas</h3></div><button onClick={()=>setReserveOpen(false)}><X size={19}/></button></div><p className="mc-sheet-summary">Disponible: {settings.hideBalances?'••••':money(summary.accounts,settings.monedaBase)} · Reservado: {settings.hideBalances?'••••':money(summary.reserved,settings.monedaBase)}</p><form onSubmit={async event=>{event.preventDefault();const value=Number(reserveAmount.replace(',','.'));if(!reserveName.trim()||!Number.isFinite(value)||value<=0||value>summary.accounts){setFormError('Ingresá un nombre y un monto disponible válido.');return}await onSaveSettings({...settings,reservedFunds:[...(settings.reservedFunds||[]),{id:crypto.randomUUID(),nombre:reserveName.trim(),monto:value,createdAt:Date.now()}]});setReserveName('');setReserveAmount('');setFormError('')}}><label>Nombre de la reserva<input value={reserveName} onChange={event=>setReserveName(event.target.value)} placeholder="Ej. Alquiler"/></label><label>Monto<input inputMode="decimal" value={reserveAmount} onChange={event=>setReserveAmount(event.target.value)} placeholder="0,00"/></label>{formError&&<p className="mc-form-error">{formError}</p>}<button className="mc-submit">Reservar dinero</button></form><div className="mc-reserve-list">{(settings.reservedFunds||[]).map(item=><div key={item.id} className={reserveReleaseId===item.id?'editing':''}><span><strong>{item.nombre}</strong><small>{settings.hideBalances?'••••':money(item.monto,settings.monedaBase)}</small></span><button type="button" onClick={()=>{setReserveReleaseId(item.id);setReserveReleaseAmount('');setFormError('')}}>Sacar dinero</button>{reserveReleaseId===item.id&&<div className="mc-reserve-release"><input autoFocus inputMode="decimal" value={reserveReleaseAmount} onChange={event=>setReserveReleaseAmount(event.target.value)} placeholder="Monto a sacar"/><button type="button" onClick={async()=>{const value=Number(reserveReleaseAmount.replace(',','.'));if(!Number.isFinite(value)||value<=0||value>item.monto){setFormError(`Ingresá un monto de hasta ${money(item.monto,settings.monedaBase)}.`);return}const remaining=Math.max(0,item.monto-value),items=(settings.reservedFunds||[]);await onSaveSettings({...settings,reservedFunds:remaining<0.01?items.filter(current=>current.id!==item.id):items.map(current=>current.id===item.id?{...current,monto:remaining}:current)});setReserveReleaseId(null);setReserveReleaseAmount('');setFormError('')}}>Confirmar</button><button type="button" onClick={()=>{setReserveReleaseId(null);setReserveReleaseAmount('');setFormError('')}}>Cancelar</button></div>}</div>)}</div></div></div>}
    {investmentOpen&&<div className="mc-sheet-backdrop" onClick={()=>setInvestmentOpen(false)}><form className="mc-sheet" onClick={event=>event.stopPropagation()} onSubmit={async event=>{event.preventDefault();setFormError('');try{await onWithdrawInvestment(Number(investmentAmount.replace(',','.')),investmentPlatform,investmentAccount);setInvestmentOpen(false);setInvestmentAmount('')}catch(reason){setFormError(reason instanceof Error?reason.message:'No se pudo registrar el retiro.')}}}><div className="mc-sheet-head"><div><small>INVERSIONES</small><h3>Tu dinero por plataforma</h3></div><button type="button" onClick={()=>setInvestmentOpen(false)} aria-label="Cerrar"><X size={19}/></button></div><div className="mc-investment-list">{investmentBreakdown.map(item=><button type="button" key={item.name} className={investmentPlatform===item.name?'active':''} onClick={()=>{setInvestmentPlatform(item.name);setInvestmentAmount('');setFormError('')}}><span>{item.name}{item.source==='iol'&&<small>Sincronizado · cierre {item.marketDate}</small>}</span><strong>{settings.hideBalances?'••••':money(item.value,settings.monedaBase)}{item.source==='iol'&&Number.isFinite(item.totalGainArs)&&<small className={(item.totalGainArs||0)>=0?'positive':'negative'}>{(item.totalGainArs||0)>=0?'+':''}{settings.hideBalances?'••••':money(item.totalGainArs||0,settings.monedaBase)} ganancia total</small>}{item.source==='iol'&&Number.isFinite(item.dailyChangeArs)&&<small className={(item.dailyChangeArs||0)>=0?'positive':'negative'}>{(item.dailyChangeArs||0)>=0?'+':''}{settings.hideBalances?'••••':money(item.dailyChangeArs||0,settings.monedaBase)} último cierre</small>}</strong></button>)}</div><p className="mc-sheet-summary">Disponible en {investmentPlatform}: {settings.hideBalances?'••••':money(selectedInvestment,settings.monedaBase)}</p>{selectedInvestmentIsSynced?<p className="mc-form-error">Este saldo se administra en IOL y se actualizará automáticamente en el próximo cierre.</p>:<><label>Monto<input autoFocus inputMode="decimal" value={investmentAmount} onChange={event=>setInvestmentAmount(event.target.value)} placeholder="0,00"/></label><button type="button" className="mc-withdraw-all" disabled={selectedInvestment<=0} onClick={()=>setInvestmentAmount(String(selectedInvestment))}>Retirar todo de {investmentPlatform}</button>{selectedInvestment>0&&<button type="button" className="mc-withdraw-all" onClick={async()=>{await onClearInvestmentBalance(investmentPlatform);setInvestmentOpen(false)}}>Quitar saldo sin registrar movimiento</button>}<label>Destino<select value={investmentAccount} onChange={event=>setInvestmentAccount(event.target.value)}><option value="">Sin cuenta</option>{accounts.map(account=><option key={account.id} value={account.id}>{account.nombre}</option>)}</select></label>{formError&&<p className="mc-form-error">{formError}</p>}<button className="mc-submit" disabled={selectedInvestment<=0}>Confirmar retiro</button></>}</form></div>}
    {loansOpen&&<div className="mc-sheet-backdrop" onClick={()=>setLoansOpen(false)}><div className="mc-sheet" onClick={event=>event.stopPropagation()}><div className="mc-sheet-head"><div><small>PRÉSTAMOS</small><h3>Personas que te deben</h3></div><button onClick={()=>setLoansOpen(false)}><X size={19}/></button></div><div className="mc-loan-list">{loanGroups.map(group=><button key={group.person.toLowerCase()} onClick={()=>{setLoanPerson(group.person);setLoanMode('repay');setRepaymentAccount(accounts[0]?.id||'');setLoansOpen(false)}}><span><strong>{group.person}</strong><small>Tocá para agregar deuda o registrar un pago</small></span><b>{settings.hideBalances?'••••':money(group.total,settings.monedaBase)}</b></button>)}</div></div></div>}
    {loanDetailsPerson&&<div className="mc-sheet-backdrop" onClick={()=>setLoanDetailsPerson(null)}><div className="mc-sheet" onClick={event=>event.stopPropagation()}><div className="mc-sheet-head"><div><small>DETALLE DE PRÉSTAMOS</small><h3>{loanDetailsPerson}</h3></div><button onClick={()=>setLoanDetailsPerson(null)} aria-label="Cerrar"><X size={19}/></button></div><div className="mc-loan-details">{selectedLoanDetails.map(loan=>{const paid=(loan.pagos||[]).reduce((sum,payment)=>sum+Number(payment.monto||0),0),pending=remaining(loan);return <article key={loan.id}><div><time>{loan.fecha}</time><strong>{loan.motivo||'Sin detalle'}</strong></div><dl><div><dt>Prestado</dt><dd>{settings.hideBalances?'••••':money(loan.monto,loan.moneda||settings.monedaBase)}</dd></div><div><dt>Devuelto</dt><dd className="paid">{settings.hideBalances?'••••':money(paid,loan.moneda||settings.monedaBase)}</dd></div><div><dt>Pendiente</dt><dd>{settings.hideBalances?'••••':money(pending,loan.moneda||settings.monedaBase)}</dd></div></dl></article>})}</div><div className="mc-loan-detail-actions"><button type="button" onClick={()=>{setLoanPerson(loanDetailsPerson);setLoanMode('add');setRepaymentAccount(accounts[0]?.id||'');setLoanDetailsPerson(null)}}>Agregar deuda</button><button type="button" className="primary" onClick={()=>{setLoanPerson(loanDetailsPerson);setLoanMode('repay');setRepaymentAccount(accounts[0]?.id||'');setLoanDetailsPerson(null)}}>Registrar devolución</button></div></div></div>}
    {loanPerson&&<div className="mc-sheet-backdrop" onClick={()=>setLoanPerson(null)}><form className="mc-sheet" onClick={event=>event.stopPropagation()} onSubmit={async event=>{event.preventDefault();setFormError('');try{const value=Number(loanAmount.replace(',','.'));if(loanMode==='add')await onAddLoan({persona:loanPerson,monto:value,motivo:loanMotive,cuentaId:repaymentAccount});else await onRepayPerson(loanPerson,value,repaymentAccount);setLoanPerson(null);setLoanAmount('');setLoanMotive('')}catch(reason){setFormError(reason instanceof Error?reason.message:'No se pudo actualizar la deuda.')}}}><div className="mc-sheet-head"><div><small>DEUDA DE {loanPerson.toUpperCase()}</small><h3>Gestionar préstamo</h3></div><button type="button" onClick={()=>setLoanPerson(null)}><X size={19}/></button></div><div className="mc-loan-tabs"><button type="button" className={loanMode==='add'?'active':''} onClick={()=>setLoanMode('add')}>Agregar deuda</button><button type="button" className={loanMode==='repay'?'active':''} onClick={()=>setLoanMode('repay')}>Registrar pago</button></div><p className="mc-sheet-summary">Pendiente: {settings.hideBalances?'••••':money(selectedDebt,settings.monedaBase)}</p><label>{loanMode==='add'?'Nueva deuda':'Monto devuelto'}<input autoFocus inputMode="decimal" value={loanAmount} onChange={event=>setLoanAmount(event.target.value)} placeholder="0,00"/></label>{loanMode==='add'&&<label>Motivo opcional<input value={loanMotive} onChange={event=>setLoanMotive(event.target.value)} placeholder="Detalle de la deuda"/></label>}<label>{loanMode==='add'?'Cuenta de origen':'Cuenta donde recibiste el pago'}<select value={repaymentAccount} onChange={event=>setRepaymentAccount(event.target.value)}><option value="">Sin cuenta</option>{accounts.map(account=><option key={account.id} value={account.id}>{account.nombre}</option>)}</select></label>{formError&&<p className="mc-form-error">{formError}</p>}<button className="mc-submit">{loanMode==='add'?'Agregar deuda':'Registrar devolución'}</button></form></div>}
  </main>;
}

function ActivityScreen({ historyTransactions, accounts, loans, settings, onDeleteTransaction, onEditTransaction, onAddLoan, onRepayPerson }: Pick<MobileConceptProps,'historyTransactions'|'accounts'|'loans'|'settings'|'onDeleteTransaction'|'onEditTransaction'|'onAddLoan'|'onRepayPerson'>) {
  const [query,setQuery]=useState('');
  const [selected,setSelected]=useState<string[]>([]);
  const [editing,setEditing]=useState<Transaction|null>(null);
  const [confirmDelete,setConfirmDelete]=useState(false);
  const [loansOpen,setLoansOpen]=useState(false);
  const [loanDetailsPerson,setLoanDetailsPerson]=useState<string|null>(null);
  const [loanPerson,setLoanPerson]=useState<string|null>(null);
  const [loanIsNew,setLoanIsNew]=useState(false);
  const [loanMode,setLoanMode]=useState<'add'|'repay'>('add');
  const [loanAmount,setLoanAmount]=useState('');
  const [loanMotive,setLoanMotive]=useState('');
  const [repaymentAccount,setRepaymentAccount]=useState(accounts[0]?.id||'');
  const [loanError,setLoanError]=useState('');
  const now=new Date();
  const currentPeriod=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  const [period,setPeriod]=useState(currentPeriod);
  const changePeriod=(value:string)=>{if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)||value<'0001-01')return;setPeriod(value);setSelected([]);setConfirmDelete(false);setQuery('')};
  const shiftPeriod=(offset:number)=>{const [year,month]=period.split('-').map(Number);const index=year*12+month-1+offset;if(index<12||index>119999)return;changePeriod(`${String(Math.floor(index/12)).padStart(4,'0')}-${String(index%12+1).padStart(2,'0')}`)};
  const periodLabel=new Intl.DateTimeFormat(settings.language==='en'?'en-US':'es-AR',{month:'long',year:'numeric'}).format(new Date(`${period}-01T12:00:00`));
  const transactions=historyTransactions.filter(item=>!item.deletedAt&&item.fecha.slice(0,7)===period).sort((a,b)=>b.fecha.localeCompare(a.fecha)||(b.createdAt||0)-(a.createdAt||0));
  const summary=transactions.reduce((totals,item)=>{
    const correction=item.categoriaDetalle==='Corrección de saldo'||/^Corrección de\s/i.test(item.motivo||'');
    if(correction)return totals;
    const value=item.monto*(item.moneda==='ARS'||!item.moneda?1:Number(item.cotizacion||1));
    if(item.categoria==='Ingreso'||item.categoria==='Ef+')totals.income+=value;
    if(item.categoria==='Gasto'||item.categoria==='Ef-'||item.categoria==='Gasto efectivo')totals.expense+=value;
    return totals;
  },{income:0,expense:0});
  const filtered=transactions.filter(item=>`${item.motivo} ${item.categoria} ${item.categoriaDetalle}`.toLowerCase().includes(query.toLowerCase()));
  const toggle=(id:string)=>setSelected(current=>current.includes(id)?current.filter(item=>item!==id):[...current,id]);
  const removeSelected=async()=>{for(const id of selected)await onDeleteTransaction(id);setSelected([]);setConfirmDelete(false)};
  const remaining=(loan:Loan)=>Math.max(0,Number(loan.monto||0)-(loan.pagos||[]).reduce((sum,payment)=>sum+Number(payment.monto||0),0));
  const loanGroups=[...loans.reduce((map,loan)=>{const key=loan.persona.trim().toLowerCase(),current=map.get(key)||{person:loan.persona,total:0,loans:[] as Loan[]};current.total+=remaining(loan);current.loans.push(loan);map.set(key,current);return map},new Map<string,{person:string;total:number;loans:Loan[]}>()).values()];
  const debtTotal=loanGroups.reduce((sum,group)=>sum+group.total,0);
  const selectedGroup=loanGroups.find(group=>group.person.toLowerCase()===loanDetailsPerson?.toLowerCase());
  const selectedDebt=loanGroups.find(group=>group.person.toLowerCase()===loanPerson?.toLowerCase())?.total||0;
  const openLoanAction=(person:string,mode:'add'|'repay')=>{setLoanIsNew(false);setLoanPerson(person);setLoanMode(mode);setLoanError('');setLoanAmount('');setLoanMotive('');setRepaymentAccount(accounts[0]?.id||'')};
  return <main className="mc-screen">
    <Topbar eyebrow="MOVIMIENTOS REALES" title="Actividad"/>
    <section className="mc-activity-period" aria-label="Período de actividad">
      <div className="mc-period-navigation">
        <button type="button" onClick={()=>shiftPeriod(-1)} disabled={period==='0001-01'} aria-label="Mes anterior"><ChevronLeft size={20}/></button>
        <label className="mc-period-picker"><input type="month" aria-label="Mes de actividad" min="0001-01" max="9999-12" value={period} onChange={event=>changePeriod(event.target.value)}/></label>
        <button type="button" onClick={()=>shiftPeriod(1)} disabled={period==='9999-12'} aria-label="Mes siguiente"><ChevronRight size={20}/></button>
        <button className="mc-period-today" type="button" aria-label="Mes actual" disabled={period===currentPeriod} onClick={()=>changePeriod(currentPeriod)}>Actual</button>
      </div>
      <p className="sr-only" aria-live="polite">{periodLabel} · {transactions.length} {transactions.length===1?'movimiento':'movimientos'}</p>
    </section>
    <label className="mc-search"><Search size={18}/><input value={query} onChange={event=>{setQuery(event.target.value);setSelected([])}} aria-label="Buscar movimientos del mes" placeholder="Buscar en este mes"/><SlidersHorizontal size={18}/></label>
    <div className="mc-stats">
      <article><small>Ingresos</small><strong className="positive">{settings.hideBalances?'••••':money(summary.income,settings.monedaBase)}</strong></article>
      <article><small>Gastos</small><strong>{settings.hideBalances?'••••':money(summary.expense,settings.monedaBase)}</strong></article>
    </div>
    <button type="button" className={`mc-activity-loan-bar ${loansOpen?'open':''}`} onClick={()=>{setLoansOpen(value=>!value);setLoanDetailsPerson(null)}} aria-expanded={loansOpen}>
      <span><HandCoins size={19}/></span><div><small>PRÉSTAMOS</small><strong>{settings.hideBalances?'••••':money(debtTotal,settings.monedaBase)}</strong></div><em>Total que te deben</em><ChevronRight size={18}/>
    </button>
    {loansOpen&&<section className="mc-section mc-activity-loans">
      <div className="mc-section-title"><div><h3>Personas que te deben</h3><small>Consultá el detalle o actualizá cada deuda.</small></div><button onClick={()=>{setLoanIsNew(true);setLoanPerson('');setLoanMode('add');setLoanError('');setLoanAmount('');setLoanMotive('')}}>Nuevo préstamo</button></div>
      {loanGroups.length?<div className="mc-loan-list">{loanGroups.map(group=><button key={group.person.toLowerCase()} onClick={()=>setLoanDetailsPerson(current=>current===group.person?null:group.person)}><span><strong>{group.person}</strong><small>{group.total<=0?'Pagado':`${group.loans.filter(loan=>remaining(loan)>0).length} deuda${group.loans.filter(loan=>remaining(loan)>0).length===1?'':'s'} pendiente${group.loans.filter(loan=>remaining(loan)>0).length===1?'':'s'}`}</small></span><b className={group.total<=0?'paid':''}>{settings.hideBalances?'••••':money(group.total,settings.monedaBase)}</b><ChevronRight size={15}/></button>)}</div>:<div className="mc-empty-state"><HandCoins size={19}/><span>Todavía no registraste préstamos.</span></div>}
      {selectedGroup&&<div className="mc-activity-loan-detail"><div className="mc-loan-details">{selectedGroup.loans.sort((a,b)=>a.fecha.localeCompare(b.fecha)).map(loan=>{const paid=(loan.pagos||[]).reduce((sum,payment)=>sum+Number(payment.monto||0),0),pending=remaining(loan);return <article key={loan.id}><div><time>{loan.fecha}</time><strong>{loan.motivo||'Sin detalle'}</strong></div><dl><div><dt>Prestado</dt><dd>{settings.hideBalances?'••••':money(loan.monto,loan.moneda||settings.monedaBase)}</dd></div><div><dt>Devuelto</dt><dd className="paid">{settings.hideBalances?'••••':money(paid,loan.moneda||settings.monedaBase)}</dd></div><div><dt>Estado</dt><dd className={pending<=0?'paid':''}>{pending<=0?'Pagado':'Pendiente'}</dd></div></dl></article>})}</div><div className="mc-loan-detail-actions"><button type="button" onClick={()=>openLoanAction(selectedGroup.person,'add')}>Agregar deuda</button><button type="button" className="primary" disabled={selectedGroup.total<=0} onClick={()=>openLoanAction(selectedGroup.person,'repay')}>Registrar devolución</button></div></div>}
    </section>}
    <section className="mc-section">
      <div className="mc-section-title"><h3>{selected.length?`${selected.length} seleccionados`:'Movimientos del mes'}</h3><div className="mc-inline-actions"><button onClick={()=>setSelected(selected.length===filtered.length?[]:filtered.map(item=>item.id))}>{selected.length===filtered.length?'Cancelar':'Seleccionar todo'}</button>{selected.length>0&&<button className="danger" onClick={()=>setConfirmDelete(true)}><Trash2 size={15}/></button>}</div></div>
      {filtered.length?<div className="mc-movement-list">{filtered.map(transaction=>{const positive=['Ingreso','Ef+','Desinversion'].includes(transaction.categoria);const checked=selected.includes(transaction.id);return <article key={transaction.id} className={checked?'selected':''}><button className="mc-check" onClick={()=>toggle(transaction.id)} aria-label={`Seleccionar ${transaction.motivo||transaction.categoria}`}>{checked?<Check size={15}/>:null}</button><button className="mc-movement-main" onClick={()=>setEditing(transaction)}><span><strong>{transaction.motivo||transaction.categoria}</strong><small>{transaction.categoriaDetalle||transaction.categoria} · {transaction.fecha}</small></span><b className={positive?'positive':''}>{settings.hideBalances?'••••':`${positive?'+':'-'}${money(transaction.monto,transaction.moneda||settings.monedaBase)}`}</b></button></article>})}</div>:<div className="mc-empty-state">{query?'No encontramos movimientos con esa búsqueda en este mes.':`No hay movimientos registrados en ${periodLabel}.`}</div>}
    </section>
    {editing&&<div className="mc-sheet-backdrop" onClick={()=>setEditing(null)}><form className="mc-sheet" onClick={event=>event.stopPropagation()} onSubmit={async event=>{event.preventDefault();await onEditTransaction(editing);setEditing(null)}}><div className="mc-sheet-head"><h3>Editar movimiento</h3><button type="button" onClick={()=>setEditing(null)}><X size={19}/></button></div><label>Fecha<input type="date" value={editing.fecha} onChange={event=>setEditing({...editing,fecha:event.target.value})}/></label><label>Importe<input type="number" min="0.01" step="any" value={editing.monto} onChange={event=>setEditing({...editing,monto:Number(event.target.value)})}/></label><label>Detalle<input value={editing.motivo||''} onChange={event=>setEditing({...editing,motivo:event.target.value})}/></label><button className="mc-submit">Guardar cambios</button></form></div>}
    {confirmDelete&&<div className="mc-sheet-backdrop"><div className="mc-confirm"><span><Trash2 size={20}/></span><h3>Eliminar movimientos</h3><p>Los movimientos seleccionados irán a la papelera y podrán recuperarse durante 30 días.</p><button className="mc-submit" onClick={removeSelected}>Eliminar {selected.length}</button><button className="mc-detail" onClick={()=>setConfirmDelete(false)}>Cancelar</button></div></div>}
    {loanPerson!==null&&<div className="mc-sheet-backdrop" onClick={()=>setLoanPerson(null)}><form className="mc-sheet" onClick={event=>event.stopPropagation()} onSubmit={async event=>{event.preventDefault();setLoanError('');try{const value=Number(loanAmount.replace(',','.'));if(!loanPerson.trim()){setLoanError('Ingresá el nombre de la persona.');return}if(!Number.isFinite(value)||value<=0){setLoanError('Ingresá un monto mayor que cero.');return}if(loanMode==='add')await onAddLoan({persona:loanPerson.trim(),monto:value,motivo:loanMotive.trim(),cuentaId:repaymentAccount});else await onRepayPerson(loanPerson,value,repaymentAccount);setLoanPerson(null);setLoanIsNew(false);setLoanAmount('');setLoanMotive('')}catch(reason){setLoanError(reason instanceof Error?reason.message:'No se pudo actualizar la deuda.')}}}><div className="mc-sheet-head"><div><small>{loanIsNew?'PRÉSTAMOS':'DEUDA DE '+loanPerson.toUpperCase()}</small><h3>{loanIsNew?'Nuevo préstamo':'Gestionar préstamo'}</h3></div><button type="button" onClick={()=>setLoanPerson(null)}><X size={19}/></button></div>{!loanIsNew&&<div className="mc-loan-tabs"><button type="button" className={loanMode==='add'?'active':''} onClick={()=>setLoanMode('add')}>Agregar deuda</button><button type="button" className={loanMode==='repay'?'active':''} onClick={()=>setLoanMode('repay')}>Registrar pago</button></div>}{!loanIsNew&&<p className="mc-sheet-summary">Pendiente: {settings.hideBalances?'••••':money(selectedDebt,settings.monedaBase)}</p>}{loanIsNew&&<label>Persona<input autoFocus value={loanPerson} onChange={event=>setLoanPerson(event.target.value)} placeholder="Nombre de la persona"/></label>}<label>{loanMode==='add'?'Nueva deuda':'Monto devuelto'}<input autoFocus={!loanIsNew} inputMode="decimal" value={loanAmount} onChange={event=>setLoanAmount(event.target.value)} placeholder="0,00"/></label>{loanMode==='add'&&<label>Motivo opcional<input value={loanMotive} onChange={event=>setLoanMotive(event.target.value)} placeholder="Detalle de la deuda"/></label>}<label>{loanMode==='add'?'Cuenta de origen':'Cuenta donde recibiste el pago'}<select value={repaymentAccount} onChange={event=>setRepaymentAccount(event.target.value)}><option value="">Sin cuenta</option>{accounts.map(account=><option key={account.id} value={account.id}>{account.nombre}</option>)}</select></label>{loanError&&<p className="mc-form-error">{loanError}</p>}<button className="mc-submit">{loanMode==='add'?'Guardar préstamo':'Registrar devolución'}</button></form></div>}
  </main>;
}

function AddScreen({ accounts, settings, onAddTransaction, onAddLoan, initialType='Gasto' }: Pick<MobileConceptProps,'accounts'|'settings'|'onAddTransaction'|'onAddLoan'> & {initialType?:string}) {
  const [type, setType] = useState(initialType);
  const [amount, setAmount] = useState('0');
  const [accountId,setAccountId]=useState(accounts[0]?.id||'');
  const [destinationId,setDestinationId]=useState(accounts[1]?.id||'');
  const [detail,setDetail]=useState('');
  const [loanPerson,setLoanPerson]=useState('');
  const [date,setDate]=useState(()=>localDate());
  const [category,setCategory]=useState(settings.categorias[0]||'General');
  const [investmentPlatform,setInvestmentPlatform]=useState(settings.investmentPlatforms?.[0]||'');
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [saved,setSaved]=useState(false);
  useEffect(()=>{const platforms=settings.investmentPlatforms||[];if(platforms.length&&!platforms.includes(investmentPlatform))setInvestmentPlatform(platforms[0]);},[settings.investmentPlatforms,investmentPlatform]);
  const addDigit = (digit: string) => setAmount(current => digit===','?(current.includes(',')?current:`${current},`):(current === '0' ? digit : `${current}${digit}`));
  const amountFromClipboard=(raw:string)=>{const cleaned=raw.trim().replace(/[^\d,.]/g,'');if(!cleaned)return '0';const lastComma=cleaned.lastIndexOf(',');if(lastComma>=0){const integer=cleaned.slice(0,lastComma).replace(/\D/g,'')||'0',decimal=cleaned.slice(lastComma+1).replace(/\D/g,'').slice(0,2);return `${Number(integer)},${decimal}`}const dots=(cleaned.match(/\./g)||[]).length,lastDot=cleaned.lastIndexOf('.');if(dots===1&&lastDot>=0&&cleaned.length-lastDot-1<=2){const integer=cleaned.slice(0,lastDot).replace(/\D/g,'')||'0',decimal=cleaned.slice(lastDot+1).replace(/\D/g,'').slice(0,2);return `${Number(integer)},${decimal}`}const digits=cleaned.replace(/\D/g,'');return digits?String(Number(digits)):'0'};
  const formattedAmount=(()=>{const [integer,decimal]=amount.split(',');const grouped=(integer||'0').replace(/\B(?=(\d{3})+(?!\d))/g,'.');return decimal===undefined?grouped:`${grouped},${decimal}`})();
  const movementTypes=[{value:'Gasto',label:'Gasto'},{value:'Ingreso',label:'Ingreso'},{value:'Inversión',label:'Inversión'},{value:'Ef+',label:'Sumar efectivo'},{value:'Ef-',label:'Restar efectivo'},{value:'Transferencia',label:'Transferencia'},{value:'Préstamo',label:'Préstamo'}];
  const save=async()=>{const monto=Number(amount.replace(',','.'));if(!Number.isFinite(monto)||monto<=0){setError('Ingresá un importe mayor a cero.');return}if(type==='Transferencia'&&(!accountId||!destinationId||accountId===destinationId)){setError('Elegí cuentas distintas para transferir.');return}if(type==='Inversión'&&!investmentPlatform){setError('Agregá o elegí una cuenta de inversión desde Perfil.');return}if(type==='Préstamo'&&!loanPerson.trim()){setError('Ingresá el nombre de la persona.');return}setSaving(true);setError('');try{if(type==='Préstamo')await onAddLoan({persona:loanPerson.trim(),monto,motivo:detail.trim(),cuentaId:accountId,fecha:date});else {const cashMovement=type==='Ef+'||type==='Ef-';const isInvestment=type==='Inversión';await onAddTransaction({fecha:date,categoria:isInvestment?'Inversion':type as Transaction['categoria'],monto,moneda:settings.monedaBase,cotizacion:1,motivo:detail.trim()||(type==='Transferencia'?'Transferencia interna':type==='Ef+'?'Ingreso de efectivo':type==='Ef-'?'Retiro de efectivo':''),categoriaDetalle:type==='Transferencia'?'Transferencia interna':isInvestment?investmentPlatform:cashMovement?'Efectivo':category,...(isInvestment?{investmentPlatform}:{}),...(!cashMovement?{cuentaOrigen:accountId}:{}),...(type==='Transferencia'?{cuentaDestino:destinationId}:{})})}setAmount('0');setDetail('');setLoanPerson('');setSaved(true);window.setTimeout(()=>setSaved(false),2500)}catch(reason){setError(reason instanceof Error?reason.message:'No se pudo guardar el movimiento.')}finally{setSaving(false)}};
  return <main className="mc-screen mc-add-screen">
    <Topbar eyebrow="NUEVO MOVIMIENTO" title="Registrar"/>
    <div className="mc-segmented">{movementTypes.map(item => <button key={item.value} onClick={() => {setType(item.value);setError('')}} className={type === item.value ? 'active' : ''}>{item.label}</button>)}</div>
    <section className="mc-amount"><small>IMPORTE</small><div><span>{settings.monedaBase}</span><input aria-label="Importe del movimiento" inputMode="decimal" value={formattedAmount} onFocus={event=>event.currentTarget.select()} onChange={event=>{setAmount(amountFromClipboard(event.target.value));setError('')}} onPaste={event=>{event.preventDefault();setAmount(amountFromClipboard(event.clipboardData.getData('text')));setError('')}}/></div><p>Tocá el importe para escribir o pegar un monto</p></section>
    <div className="mc-fields">{type==='Ef+'||type==='Ef-'?<><div className="mc-cash-direction"><small>EFECTIVO</small><strong>{type==='Ef+'?'El importe se sumará al efectivo':'El importe se restará del efectivo'}</strong></div><label><small>CATEGORÍA</small><select value={category} onChange={event=>setCategory(event.target.value)}>{settings.categorias.map(item=><option key={item}>{item}</option>)}</select></label></>:<><label><small>{type==='Transferencia'||type==='Inversión'?'SALE DE':'CUENTA'}</small><select value={accountId} onChange={event=>setAccountId(event.target.value)}><option value="">Sin cuenta</option>{accounts.map(account=><option key={account.id} value={account.id}>{account.nombre}</option>)}</select></label>{type==='Transferencia'?<label><small>ENTRA A</small><select value={destinationId} onChange={event=>setDestinationId(event.target.value)}><option value="">Elegir</option>{accounts.filter(account=>account.id!==accountId).map(account=><option key={account.id} value={account.id}>{account.nombre}</option>)}</select></label>:type==='Préstamo'?<label><small>PERSONA</small><input value={loanPerson} onChange={event=>setLoanPerson(event.target.value)} placeholder="Nombre"/></label>:type==='Inversión'?<label><small>CUENTA DE INVERSIÓN</small><select value={investmentPlatform} onChange={event=>setInvestmentPlatform(event.target.value)}>{(settings.investmentPlatforms||[]).length?(settings.investmentPlatforms||[]).map(item=><option key={item}>{item}</option>):<option value="">Agregá una cuenta desde Perfil</option>}</select></label>:<label><small>CATEGORÍA</small><select value={category} onChange={event=>setCategory(event.target.value)}>{settings.categorias.map(item=><option key={item}>{item}</option>)}</select></label>}</>}</div>
    <label className="mc-date-field"><small>FECHA</small><input type="date" value={date} onChange={event=>setDate(event.target.value)}/></label>
    <div className="mc-keypad">
      {['1','2','3','4','5','6','7','8','9',',','0','⌫'].map(key => <button key={key} onClick={() => key === '⌫' ? setAmount(value => value.length > 1 ? value.slice(0,-1) : '0') : addDigit(key)}>{key}</button>)}
    </div>
    <input className="mc-detail" value={detail} onChange={event=>setDetail(event.target.value)} placeholder="Detalle opcional" maxLength={100}/>
    {error&&<p className="mc-form-error">{error}</p>}{saved&&<p className="mc-form-success"><Check size={15}/> {type==='Préstamo'?'Préstamo registrado':'Movimiento registrado'}</p>}<button className="mc-submit" disabled={saving} onClick={save}>{saving?'Guardando…':`Registrar ${type.toLowerCase()}`}</button>
  </main>;
}

function PlanScreen({ settings, summary, transactions, historyTransactions, onSaveSettings }: Pick<MobileConceptProps,'settings'|'summary'|'transactions'|'historyTransactions'|'onSaveSettings'>) {
  const budget=Object.values(settings.budgets||{}).reduce((sum,value)=>sum+value,0);
  const progress=budget?Math.min(100,(summary.expense/budget)*100):0;
  const [openForm,setOpenForm]=useState<'plan'|'goal'|'budget'|null>(null);
  const [planView,setPlanView]=useState<'overview'|'goals'|'budgets'>('overview');
  const [name,setName]=useState('');
  const [amount,setAmount]=useState('');
  const [date,setDate]=useState('');
  const [category,setCategory]=useState(settings.categorias[0]||'General');
  const [error,setError]=useState('');
  const plans=settings.financialPlans||[];
  const goals=settings.savingsGoals||[];
  const saved=historyTransactions.filter(item=>item.categoria==='Ahorro').reduce((sum,item)=>sum+item.monto*Number(item.cotizacion||1),0);
  const monthKey=(value:Date)=>`${value.getFullYear()}-${String(value.getMonth()+1).padStart(2,'0')}`;
  const now=new Date();
  const months=Array.from({length:6},(_,index)=>{const value=new Date(now.getFullYear(),now.getMonth()-5+index,1);return {key:monthKey(value),label:new Intl.DateTimeFormat(settings.language==='en'?'en-US':'es-AR',{month:'short'}).format(value).replace('.','')}});
  const deltas=new Map(months.map(item=>[item.key,0]));
  historyTransactions.forEach(item=>{const key=item.fecha.slice(0,7);if(!deltas.has(key))return;const value=item.monto*Number(item.cotizacion||1);const positive=item.categoria==='Ingreso'||item.categoria==='Ef+';const negative=item.categoria==='Gasto'||item.categoria==='Gasto efectivo'||item.categoria==='Ef-';if(positive)deltas.set(key,(deltas.get(key)||0)+value);if(negative)deltas.set(key,(deltas.get(key)||0)-value)});
  const totalDelta=[...deltas.values()].reduce((sum,value)=>sum+value,0);
  let running=summary.patrimonio-totalDelta;
  const trend=months.map(item=>{running+=deltas.get(item.key)||0;return {...item,value:running}});
  const values=trend.map(item=>item.value),min=Math.min(...values),max=Math.max(...values),span=Math.max(1,max-min);
  const points=trend.map((item,index)=>`${12+index*(276/(trend.length-1))},${102-((item.value-min)/span)*74}`).join(' ');
  const monthChange=summary.income-summary.expense;
  const nextPlan=[...plans].sort((a,b)=>a.fechaObjetivo.localeCompare(b.fechaObjetivo))[0];
  const nextPayment=[...(settings.paymentReminders||[])].filter(item=>item.estado==='Pendiente').sort((a,b)=>a.fecha.localeCompare(b.fecha))[0];
  const resetForm=()=>{setOpenForm(null);setName('');setAmount('');setDate('');setError('')};
  const validAmount=()=>{const value=Number(amount.replace(',','.'));if(!Number.isFinite(value)||value<=0){setError('Ingresá un importe mayor a cero.');return null}return value};
  const savePlan=async()=>{const value=validAmount();if(!name.trim()||value===null||!date){setError('Completá el nombre, el importe y la fecha.');return}await onSaveSettings({...settings,financialPlans:[...plans,{id:crypto.randomUUID(),nombre:name.trim(),objetivo:value,fechaObjetivo:date}]});resetForm()};
  const saveGoal=async()=>{const value=validAmount();if(!name.trim()||value===null){setError('Completá el nombre y el importe objetivo.');return}await onSaveSettings({...settings,savingsGoals:[...goals,{id:crypto.randomUUID(),nombre:name.trim(),objetivo:value}]});resetForm()};
  const saveBudget=async()=>{const value=validAmount();if(value===null)return;await onSaveSettings({...settings,budgets:{...(settings.budgets||{}),[category]:value}});resetForm()};
  return <main className="mc-screen">
    <Topbar eyebrow="ORGANIZÁ TU PRÓXIMO PASO" title="Plan"/>
    <nav className="mc-plan-tabs" aria-label="Secciones de planificación">{([['overview','Resumen'],['goals','Objetivos'],['budgets','Presupuestos']] as const).map(([id,label])=><button key={id} className={planView===id?'active':''} onClick={()=>setPlanView(id)}>{label}</button>)}</nav>
    {planView==='overview'&&<>
      <section className="mc-plan-hero">
        <div><small>PATRIMONIO ACTUAL</small><strong>{settings.hideBalances?'••••':money(trend.at(-1)?.value||0,settings.monedaBase)}</strong><span className={monthChange>=0?'positive':'negative'}>{settings.hideBalances?'Datos ocultos':`${monthChange>=0?'+':''}${money(monthChange,settings.monedaBase)} este mes`}</span></div>
        <svg viewBox="0 0 300 120" role="img" aria-label="Gráfico de evolución del patrimonio durante los últimos seis meses"><defs><linearGradient id="mcPlanFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".32"/><stop offset="1" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs><polygon points={`12,110 ${points} 288,110`} fill="url(#mcPlanFill)"/><polyline points={points} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>{trend.map((item,index)=><circle key={item.key} cx={12+index*(276/(trend.length-1))} cy={102-((item.value-min)/span)*74} r="3.5" fill="currentColor"/>)}</svg>
        <div className="mc-trend-labels">{trend.map(item=><span key={item.key}>{item.label}</span>)}</div>
      </section>
      <div className="mc-plan-kpis"><article><small>PRESUPUESTO DISPONIBLE</small><strong>{settings.hideBalances?'••••':budget?money(Math.max(0,budget-summary.expense),settings.monedaBase):'Sin definir'}</strong><span>{budget?`${progress.toFixed(0)}% utilizado`:'Creá tu primer límite'}</span></article><article><small>BALANCE DEL MES</small><strong className={monthChange>=0?'positive':'negative'}>{settings.hideBalances?'••••':money(monthChange,settings.monedaBase)}</strong><span>Ingresos menos gastos</span></article></div>
      <section className="mc-plan-focus"><div className="mc-section-title"><h3>En foco</h3><button onClick={()=>setOpenForm('plan')}><Plus size={15}/> Crear plan</button></div>{nextPlan?<article className="mc-plan-feature"><span><Target size={20}/></span><div><small>PRÓXIMO PLAN</small><strong>{nextPlan.nombre}</strong><p>{money(nextPlan.objetivo,settings.monedaBase)} · {new Intl.DateTimeFormat(settings.language==='en'?'en-US':'es-AR',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(`${nextPlan.fechaObjetivo}T12:00:00`))}</p></div><ChevronRight size={18}/></article>:<button className="mc-plan-empty" onClick={()=>setOpenForm('plan')}><span><Plus size={19}/></span><div><strong>Creá un plan con fecha</strong><small>Viaje, compra, proyecto o cualquier meta concreta.</small></div></button>}{nextPayment&&<article className="mc-plan-payment"><CalendarDays size={18}/><div><small>PRÓXIMO PAGO</small><strong>{nextPayment.nombre}</strong></div><b>{nextPayment.monto&&!settings.hideBalances?money(nextPayment.monto,nextPayment.moneda):nextPayment.fecha.slice(5).split('-').reverse().join('/')}</b></article>}</section>
    </>}
    {planView==='goals'&&<section className="mc-plan-content"><header><div><small>AHORRO ACUMULADO</small><strong>{settings.hideBalances?'••••':money(saved,settings.monedaBase)}</strong></div><button onClick={()=>setOpenForm('goal')}><Plus size={16}/> Nuevo objetivo</button></header><div className="mc-plan-list">{goals.length?goals.map(goal=>{const goalProgress=Math.min(100,saved/goal.objetivo*100);return <article key={goal.id}><div className="mc-plan-list-head"><span><Target size={18}/></span><div><strong>{goal.nombre}</strong><small>{settings.hideBalances?'Importes ocultos':`${money(saved,settings.monedaBase)} de ${money(goal.objetivo,settings.monedaBase)}`}</small></div><b>{goalProgress.toFixed(0)}%</b></div><i><em style={{width:`${goalProgress}%`}}/></i><button aria-label={`Eliminar objetivo ${goal.nombre}`} onClick={()=>void onSaveSettings({...settings,savingsGoals:goals.filter(item=>item.id!==goal.id)})}><Trash2 size={15}/>Eliminar objetivo</button></article>}):<div className="mc-plan-zero"><Target size={24}/><strong>Convertí una intención en objetivo</strong><p>Definí cuánto querés ahorrar y seguí el avance en un solo lugar.</p><button onClick={()=>setOpenForm('goal')}>Crear objetivo</button></div>}</div></section>}
    {planView==='budgets'&&<section className="mc-plan-content"><header><div><small>GASTADO ESTE MES</small><strong>{settings.hideBalances?'••••':money(summary.expense,settings.monedaBase)}</strong></div><button onClick={()=>setOpenForm('budget')}><Plus size={16}/> Nuevo límite</button></header><div className="mc-plan-list mc-budget-list">{Object.entries(settings.budgets||{}).filter(([,value])=>value>0).map(([item,value])=>{const spent=transactions.filter(transaction=>(transaction.categoriaDetalle||'General')===item&&(transaction.categoria==='Gasto'||transaction.categoria==='Gasto efectivo'||transaction.categoria==='Ef-')).reduce((sum,transaction)=>sum+transaction.monto*Number(transaction.cotizacion||1),0);const percent=Math.min(100,spent/value*100);return <article key={item}><div className="mc-plan-list-head"><span><CircleDollarSign size={18}/></span><div><strong>{item}</strong><small>{settings.hideBalances?'Importes ocultos':`${money(spent,settings.monedaBase)} de ${money(value,settings.monedaBase)}`}</small></div><b className={percent>=100?'negative':''}>{percent.toFixed(0)}%</b></div><i><em className={percent>=100?'danger':''} style={{width:`${percent}%`}}/></i><button aria-label={`Eliminar presupuesto ${item}`} onClick={()=>{const next={...(settings.budgets||{})};delete next[item];void onSaveSettings({...settings,budgets:next})}}><Trash2 size={15}/>Eliminar límite</button></article>})}{budget===0&&<div className="mc-plan-zero"><CircleDollarSign size={24}/><strong>Decidí antes de gastar</strong><p>Creá límites por categoría y revisá cuánto queda disponible.</p><button onClick={()=>setOpenForm('budget')}>Crear presupuesto</button></div>}</div></section>}
    {openForm&&<div className="mc-sheet-backdrop" onClick={resetForm}><form className="mc-sheet mc-plan-sheet" onClick={event=>event.stopPropagation()} onSubmit={event=>{event.preventDefault();void(openForm==='plan'?savePlan():openForm==='goal'?saveGoal():saveBudget())}}><div className="mc-sheet-head"><div><small>PLANIFICACIÓN</small><h3>{openForm==='plan'?'Crear plan':openForm==='goal'?'Nuevo objetivo':'Definir presupuesto'}</h3></div><button type="button" onClick={resetForm} aria-label="Cerrar"><X size={19}/></button></div>{openForm!=='budget'&&<label>Nombre<input autoFocus value={name} onChange={event=>setName(event.target.value)} placeholder={openForm==='plan'?'Ej: Viaje':'Ej: Fondo de emergencia'} maxLength={60}/></label>}{openForm==='budget'&&<label>Categoría<select value={category} onChange={event=>setCategory(event.target.value)}>{settings.categorias.map(item=><option key={item}>{item}</option>)}</select></label>}<label>Importe objetivo<input type="number" min="0.01" step="any" value={amount} onChange={event=>setAmount(event.target.value)} placeholder="0"/></label>{openForm==='plan'&&<label>Fecha objetivo<input type="date" min={new Date().toISOString().slice(0,10)} value={date} onChange={event=>setDate(event.target.value)}/></label>}{error&&<p className="mc-form-error">{error}</p>}<button className="mc-submit">Guardar</button></form></div>}
  </main>;
}

function ProfileScreen({ userName, userEmail, userPhotoURL, isAnonymousUser, settings, accounts, summary, onSaveSettings, onExport, onMigrateToAccount, onLogout, onAddAccount, onDeleteAccount, onCorrectBalance, onResetPassword, onResetData, onDeleteUserAccount, onOpenSupport }:Pick<MobileConceptProps,'userName'|'userEmail'|'userPhotoURL'|'isAnonymousUser'|'settings'|'accounts'|'summary'|'onSaveSettings'|'onExport'|'onMigrateToAccount'|'onLogout'|'onAddAccount'|'onDeleteAccount'|'onCorrectBalance'|'onResetPassword'|'onResetData'|'onDeleteUserAccount'|'onOpenSupport'>) {
  const [panel,setPanel]=useState<'account'|'accounts'|'correction'|'help'|'policies'|null>(null);
  const [showAccountForm,setShowAccountForm]=useState(false);
  const [accountDraft,setAccountDraft]=useState<{nombre:string;tipo:Account['tipo'];saldoInicial:string}>({nombre:'',tipo:'Banco',saldoInicial:''});
  const [deleteTarget,setDeleteTarget]=useState<Account|null>(null);
  const [newCategory,setNewCategory]=useState('');
  const [newPlatform,setNewPlatform]=useState('');
  const [riskAction,setRiskAction]=useState<'reset'|'delete'|null>(null);
  const [status,setStatus]=useState('');
  const [correctionKind,setCorrectionKind]=useState<'accounts'|'cash'|'patrimony'|'investment'>('accounts');
  const [correctionTarget,setCorrectionTarget]=useState(String(summary.accounts));
  const [correctionError,setCorrectionError]=useState('');
  const [correctionSaving,setCorrectionSaving]=useState(false);
  const androidBridge=typeof window!=='undefined'?window.GeFiAndroid:undefined;
  const [notificationAccess,setNotificationAccess]=useState(()=>androidBridge?.isNotificationAccessEnabled()||false);
  useEffect(()=>{const refresh=()=>setNotificationAccess(androidBridge?.isNotificationAccessEnabled()||false);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}},[androidBridge]);
  const addCategory=()=>{const value=newCategory.trim();if(!value||settings.categorias.some(item=>item.toLowerCase()===value.toLowerCase()))return;void onSaveSettings({...settings,categorias:[...settings.categorias,value]});setNewCategory('')};
  const addPlatform=()=>{const value=newPlatform.trim();const current=settings.investmentPlatforms||[];if(!value||current.some(item=>item.toLowerCase()===value.toLowerCase()))return;void onSaveSettings({...settings,investmentPlatforms:[...current,value]});setNewPlatform('')};
  const correctionValues={accounts:summary.accounts,cash:summary.cash,patrimony:summary.patrimonio,investment:summary.investment};
  const correctionLabels={accounts:'Dinero en cuenta',cash:'Dinero en efectivo',patrimony:'Patrimonio total',investment:'Inversiones'};
  const selectCorrection=(kind:'accounts'|'cash'|'patrimony'|'investment')=>{setCorrectionKind(kind);setCorrectionTarget(String(correctionValues[kind]));setCorrectionError('');setStatus('')};
  const applyCorrection=async()=>{const value=Number(correctionTarget.replace(',','.'));if(!Number.isFinite(value)||value<0){setCorrectionError('Ingresá un saldo válido, igual o mayor que cero.');return}if(Math.abs(value-correctionValues[correctionKind])<.01){setCorrectionError('El nuevo saldo es igual al actual.');return}setCorrectionSaving(true);setCorrectionError('');try{await onCorrectBalance(correctionKind,value);setStatus('Saldo corregido correctamente.');setCorrectionTarget(String(value))}catch(reason){setCorrectionError(reason instanceof Error?reason.message:'No se pudo corregir el saldo.')}finally{setCorrectionSaving(false)}};

  if(panel==='correction')return <main className="mc-screen mc-subpage">
    <header className="mc-subpage-head"><button onClick={()=>{setPanel(null);setCorrectionError('');setStatus('')}} aria-label="Volver"><ArrowLeft size={20}/></button><div><p>CONFIGURACIÓN</p><h1>Corrección de saldos</h1></div></header>
    <section className="mc-section mc-balance-correction"><div className="mc-correction-intro"><span className="mc-setting-icon"><SlidersHorizontal size={18}/></span><div><strong>Ajustá tus importes reales</strong><p>Elegí el saldo que querés corregir e ingresá el valor correcto. La diferencia quedará registrada como una corrección.</p></div></div><div className="mc-correction-options">{(['accounts','cash','investment','patrimony'] as const).map(kind=><button type="button" key={kind} className={correctionKind===kind?'active':''} onClick={()=>selectCorrection(kind)}><span>{correctionLabels[kind]}</span><strong>{settings.hideBalances?'••••':money(correctionValues[kind],settings.monedaBase)}</strong></button>)}</div><form className="mc-correction-form" onSubmit={event=>{event.preventDefault();void applyCorrection()}}><label><small>NUEVO SALDO</small><div><span>{settings.monedaBase}</span><input autoFocus inputMode="decimal" value={correctionTarget} onChange={event=>{setCorrectionTarget(event.target.value);setCorrectionError('');setStatus('')}} placeholder="0,00"/></div></label><div className="mc-correction-preview"><span>Saldo actual</span><strong>{settings.hideBalances?'••••':money(correctionValues[correctionKind],settings.monedaBase)}</strong></div>{correctionError&&<p className="mc-form-error">{correctionError}</p>}{status&&<p className="mc-status-message">{status}</p>}<button className="mc-submit" disabled={correctionSaving}>{correctionSaving?'Aplicando…':'Aplicar corrección'}</button></form></section>
  </main>;

  if(panel==='accounts')return <main className="mc-screen mc-subpage">
    <header className="mc-subpage-head"><button onClick={()=>setPanel(null)} aria-label="Volver"><ArrowLeft size={20}/></button><div><p>CONFIGURACIÓN</p><h1>Cuentas y organización</h1></div></header>
    <section className="mc-section"><div className="mc-section-title"><h3>Tus cuentas</h3><button onClick={()=>setShowAccountForm(value=>!value)}>{showAccountForm?'Cancelar':'Agregar'}</button></div>
      {showAccountForm&&<form className="mc-inline-form" onSubmit={async event=>{event.preventDefault();if(!accountDraft.nombre.trim())return;try{await onAddAccount({nombre:accountDraft.nombre.trim(),tipo:accountDraft.tipo,saldoInicial:Number(accountDraft.saldoInicial.replace(',','.'))||0})}catch(e){alert(e instanceof Error?e.message:'No se pudo crear la cuenta.');return}setAccountDraft({nombre:'',tipo:'Banco',saldoInicial:''});setShowAccountForm(false)}}><label>Nombre<input value={accountDraft.nombre} onChange={event=>setAccountDraft({...accountDraft,nombre:event.target.value})} placeholder="Ej. Cuenta principal" required/></label><div><label>Tipo<select value={accountDraft.tipo} onChange={event=>setAccountDraft({...accountDraft,tipo:event.target.value as Account['tipo']})}><option>Banco</option><option>Billetera</option><option>Efectivo</option></select></label><label>Saldo inicial (opcional)<input placeholder="0,00" inputMode="decimal" value={accountDraft.saldoInicial} onChange={event=>setAccountDraft({...accountDraft,saldoInicial:event.target.value})}/></label></div><button className="mc-submit">Guardar cuenta</button></form>}
      <div className="mc-config-list">{accounts.map(account=><article key={account.id}><span className="mc-setting-icon"><Landmark size={18}/></span><div><strong>{account.nombre}</strong><small>{account.tipo} · {account.moneda}</small></div><button onClick={()=>setDeleteTarget(account)} aria-label={`Eliminar ${account.nombre}`}><Trash2 size={17}/></button></article>)}</div>
    </section>
    <section className="mc-section"><div className="mc-section-title"><h3>Categorías</h3></div><div className="mc-tag-editor"><div>{settings.categorias.map(category=><span key={category}>{category}<button onClick={()=>void onSaveSettings({...settings,categorias:settings.categorias.filter(item=>item!==category)})}><X size={13}/></button></span>)}</div><form onSubmit={event=>{event.preventDefault();addCategory()}}><input value={newCategory} onChange={event=>setNewCategory(event.target.value)} placeholder="Nueva categoría"/><button>Agregar</button></form></div></section>
    <section className="mc-section"><div className="mc-section-title"><h3>Plataformas de inversión</h3></div><div className="mc-tag-editor"><div>{(settings.investmentPlatforms||[]).map(platform=><span key={platform}>{platform}<button onClick={()=>void onSaveSettings({...settings,investmentPlatforms:(settings.investmentPlatforms||[]).filter(item=>item!==platform)})}><X size={13}/></button></span>)}</div><form onSubmit={event=>{event.preventDefault();addPlatform()}}><input value={newPlatform} onChange={event=>setNewPlatform(event.target.value)} placeholder="Ej. Binance"/><button>Agregar</button></form></div></section>
    {deleteTarget&&<div className="mc-sheet-backdrop"><div className="mc-confirm"><span><Trash2 size={20}/></span><h3>Eliminar cuenta</h3><p>Se eliminará {deleteTarget.nombre}. Tus movimientos existentes no se borrarán.</p><button className="mc-submit" onClick={async()=>{await onDeleteAccount(deleteTarget.id);setDeleteTarget(null)}}>Eliminar cuenta</button><button className="mc-detail" onClick={()=>setDeleteTarget(null)}>Cancelar</button></div></div>}
  </main>;

  if(panel==='help')return <main className="mc-screen mc-subpage">
    <header className="mc-subpage-head"><button onClick={()=>setPanel(null)} aria-label="Volver"><ArrowLeft size={20}/></button><div><p>AYUDA</p><h1>Preguntas frecuentes</h1></div></header>
    <section className="mc-faq"><details><summary>¿Cómo registro un movimiento?</summary><p>Abrí Registrar, elegí el tipo, escribí el importe y seleccioná la cuenta. El detalle es opcional.</p></details><details><summary>¿Cómo transfiero dinero entre cuentas?</summary><p>Elegí Transferencia al registrar. El dinero cambia de cuenta sin contarse como gasto ni ingreso.</p></details><details><summary>¿Puedo corregir un movimiento?</summary><p>Sí. Entrá en Actividad, tocá el movimiento y editá su fecha, importe o detalle.</p></details><details><summary>¿Qué pasa con un movimiento eliminado?</summary><p>Permanece en la papelera durante 30 días para que puedas recuperarlo.</p></details><details><summary>¿GEFI funciona sin conexión?</summary><p>La app puede abrirse y registrar datos sin conexión. La sincronización se completa cuando vuelve internet.</p></details></section>
    <button type="button" className="mc-support-card" onClick={onOpenSupport}><span className="mc-setting-icon"><Mail size={18}/></span><div><strong>Contactar a soporte</strong><small>Respuesta directa a tu correo</small></div><ChevronRight size={18}/></button>
  </main>;

  if(panel==='policies')return <main className="mc-screen mc-subpage"><header className="mc-subpage-head"><button onClick={()=>setPanel(null)} aria-label="Volver"><ArrowLeft size={20}/></button><div><p>LEGAL</p><h1>Política de Privacidad de GeFi</h1><small>Última actualización: 30 de agosto de 2026</small></div></header><section className="mc-policy"><h2>1. Datos que guardamos</h2><p>GeFi guarda los movimientos financieros, cuentas, categorías, preferencias, accesos directos y la información básica de tu cuenta necesaria para identificarte y sincronizar tus datos.</p><h2>2. Para qué usamos los datos</h2><p>Usamos esos datos únicamente para mostrar tu resumen financiero, permitirte registrar movimientos, mantener tus preferencias y sincronizar la información entre los dispositivos donde iniciás sesión.</p><h2>3. Almacenamiento y seguridad</h2><p>La información se almacena mediante Firebase. GeFi no vende tus datos ni los comparte con fines publicitarios. Protegé tu cuenta y no compartas tus credenciales de acceso.</p><h2>4. Uso sin conexión</h2><p>Cuando no hay Internet, GeFi puede conservar cambios en el dispositivo. Al volver la conexión, intenta sincronizarlos con tu cuenta.</p><h2>5. Tus controles</h2><p>Podés editar o borrar movimientos desde la app, descargar un respaldo JSON e importar respaldos anteriores. La eliminación de información en tus dispositivos no siempre elimina automáticamente copias que ya estén en un respaldo que hayas descargado.</p><h2>6. Contacto y eliminación de cuenta</h2><p>Para consultas sobre privacidad, eliminación de datos o soporte, escribinos a <a href="mailto:gefisupport@gmail.com">gefisupport@gmail.com</a>.</p><h2>7. Cambios a esta política</h2><p>Podemos actualizar esta política cuando agreguemos funciones nuevas. La fecha de actualización se mostrará en esta misma sección.</p></section></main>;

  if(panel==='account')return <main className="mc-screen mc-subpage"><header className="mc-subpage-head"><button onClick={()=>setPanel(null)} aria-label="Volver"><ArrowLeft size={20}/></button><div><p>PERFIL</p><h1>Seguridad de la cuenta</h1></div></header><section className="mc-account-identity">{userPhotoURL?<img src={userPhotoURL} alt={`Foto de ${userName}`} referrerPolicy="no-referrer"/>:<div>{userName.trim().charAt(0).toUpperCase()}</div>}<strong>{userName}</strong><small>{userEmail}</small></section><section className="mc-settings-modern"><button onClick={async()=>{await onResetPassword();setStatus('Te enviamos un correo para cambiar tu contraseña.')}}><span className="mc-setting-icon"><KeyRound size={18}/></span><div><strong>Cambiar contraseña</strong><small>Recibí un enlace seguro en tu correo</small></div><ChevronRight size={18}/></button></section><h3 className="mc-settings-heading">Zona de riesgo</h3><section className="mc-danger-zone"><button onClick={()=>setRiskAction('reset')}><strong>Restablecer datos</strong><small>Borra movimientos y configuraciones, pero conserva la cuenta.</small></button><button onClick={()=>setRiskAction('delete')}><strong>Eliminar cuenta</strong><small>Borra permanentemente la cuenta y todos sus datos.</small></button></section>{status&&<p className="mc-status-message">{status}</p>}{riskAction&&<div className="mc-sheet-backdrop"><div className="mc-confirm"><span><Trash2 size={20}/></span><h3>{riskAction==='delete'?'Eliminar cuenta':'Restablecer datos'}</h3><p>{riskAction==='delete'?'No podrás recuperar la cuenta ni su información.':'Todos tus movimientos y ajustes se eliminarán.'}</p><button className="mc-submit" onClick={async()=>{if(riskAction==='delete')await onDeleteUserAccount();else{await onResetData();setRiskAction(null);setStatus('Tus datos fueron restablecidos.')}}}>{riskAction==='delete'?'Eliminar definitivamente':'Restablecer todo'}</button><button className="mc-detail" onClick={()=>setRiskAction(null)}>Cancelar</button></div></div>}</main>;

  return <main className="mc-screen mc-profile-screen">
    <Topbar eyebrow="TU ESPACIO" title="Perfil"/>
<button type="button" className="mc-profile-card" onClick={()=>setPanel('account')}>{userPhotoURL?<img src={userPhotoURL} alt={`Foto de ${userName}`} referrerPolicy="no-referrer"/>:<div>{userName.trim().charAt(0).toUpperCase()}</div>}<span><strong>{userName}</strong><small>{userEmail||'Cuenta sincronizada con GEFI'}</small></span><ChevronRight size={19}/></button>
    <section className="mc-profile-group" aria-labelledby="mc-profile-finances">
      <h2 id="mc-profile-finances" className="mc-settings-heading">Mis finanzas</h2>
      <div className="mc-settings-modern ">
        <button onClick={()=>setPanel('accounts')}><span className="mc-setting-icon"><WalletCards size={18}/></span><div><strong>Cuentas y categorías</strong><small>{accounts.length} {accounts.length===1?'cuenta':'cuentas'} · Categorías y plataformas</small></div><ChevronRight size={18}/></button>
        <button onClick={()=>{selectCorrection('accounts');setPanel('correction')}}><span className="mc-setting-icon"><SlidersHorizontal size={18}/></span><div><strong>Corrección de saldos</strong><small>Ajustá cuenta, efectivo, inversiones o patrimonio</small></div><ChevronRight size={18}/></button>
        {androidBridge&&<button onClick={()=>androidBridge.openNotificationAccessSettings()}><span className="mc-setting-icon"><BellRing size={18}/></span><div><strong>Movimientos de Mercado Pago</strong><small>{notificationAccess?'Gastos, ingresos y rendimientos activados':'Activá el acceso a notificaciones'}</small></div><i className={notificationAccess?'on':''}><em/></i></button>}
      </div>
    </section>
    <section className="mc-profile-group" aria-labelledby="mc-profile-preferences">
      <h2 id="mc-profile-preferences" className="mc-settings-heading">Preferencias</h2>
      <div className="mc-settings-modern mc-settings-selects">
        <button type="button" role="switch" aria-checked={settings.darkMode} aria-label="Modo oscuro" onClick={()=>void onSaveSettings({...settings,darkMode:!settings.darkMode})}><span className="mc-setting-icon">{settings.darkMode?<Moon size={18}/>:<Sun size={18}/>}</span><div><strong>Modo oscuro</strong><small>Reduce el brillo de la interfaz</small></div><i aria-hidden="true" className={settings.darkMode?'on':''}><em/></i></button>
        <label><span className="mc-setting-icon"><Globe2 size={18}/></span><div><strong>Idioma</strong><small>Idioma de toda la aplicación</small></div><select value={settings.language||'es'} onChange={event=>void onSaveSettings({...settings,language:event.target.value as 'es'|'en'})}><option value="es">ES</option><option value="en">EN</option></select></label>
        <label><span className="mc-setting-icon"><CircleDollarSign size={18}/></span><div><strong>Moneda principal</strong><small>Usada en resúmenes y movimientos</small></div><select value={settings.monedaBase} onChange={event=>void onSaveSettings({...settings,monedaBase:event.target.value,monedas:[event.target.value,...settings.monedas.filter(item=>item!==event.target.value)]})}>{settings.monedas.map(item=><option key={item}>{item}</option>)}</select></label>
      </div>
    </section>
    <section className="mc-profile-group" aria-labelledby="mc-profile-data">
      <h2 id="mc-profile-data" className="mc-settings-heading">Respaldo de datos</h2>
      <div className="mc-settings-modern ">
        <button onClick={onExport}><span className="mc-setting-icon"><Download size={18}/></span><div><strong>Descargar respaldo</strong><small>Guardá una copia de tus datos</small></div><ChevronRight size={18}/></button>
      </div>
    </section>
    <section className="mc-profile-group" aria-labelledby="mc-profile-sync"><h2 id="mc-profile-sync" className="mc-settings-heading">Sincronizar con la web</h2><div className="mc-settings-modern"><button onClick={()=>{if(confirm('Vamos a conservar una copia en este celular y luego te vamos a pedir que ingreses con la cuenta de la web. Los datos que ya existan allí no se borrarán. ¿Continuar?'))void onMigrateToAccount()}}><span className="mc-setting-icon"><Cloud size={18}/></span><div><strong>{isAnonymousUser?'Pasar mis datos a mi cuenta':'Copiar estos datos a otra cuenta'}</strong><small>Copiá este historial a la cuenta que usás en la web</small></div><ChevronRight size={18}/></button></div></section>
    <section className="mc-profile-group" aria-labelledby="mc-profile-help">
      <h2 id="mc-profile-help" className="mc-settings-heading">Ayuda y privacidad</h2>
      <div className="mc-settings-modern ">
        <button type="button" onClick={onOpenSupport}><span className="mc-setting-icon"><Mail size={18}/></span><div><strong>Contactar a soporte</strong><small>Respuesta directa a tu correo</small></div><ChevronRight size={18}/></button><button onClick={()=>setPanel('help')}><span className="mc-setting-icon"><CircleHelp size={18}/></span><div><strong>Preguntas frecuentes</strong><small>Consultá las funciones de GEFI</small></div><ChevronRight size={18}/></button><button onClick={()=>setPanel('policies')}><span className="mc-setting-icon"><FileText size={18}/></span><div><strong>Privacidad y seguridad</strong><small>Privacidad, datos y seguridad</small></div><ChevronRight size={18}/></button>
      </div>
    </section>
    <footer className="mc-profile-session"><button type="button" className="mc-logout" onClick={onLogout}><LogOut size={18}/>Cerrar sesión</button><p>GeFi · Tu gestor financiero</p></footer>
  </main>;
}

export default function MobileConcept(props: MobileConceptProps) {
  const [screen, setScreen] = useState<Screen>('home');
  const screenRef=useRef<Screen>('home');
  useEffect(()=>{screenRef.current=screen},[screen]);
  useEffect(()=>{
    const base={...(history.state||{}),gefiMobileBase:true};
    history.replaceState(base,'');
    history.pushState({...base,gefiMobileScreen:'home'},'');
    const onPopState=()=>{if(screenRef.current!=='home'){screenRef.current='home';setScreen('home');window.scrollTo({top:0,behavior:'auto'})}};
    window.addEventListener('popstate',onPopState);
    return()=>window.removeEventListener('popstate',onPopState);
  },[]);
  const navigate = (next: Screen) => { screenRef.current=next;setScreen(next);if(next!=='home')history.replaceState({...history.state,gefiMobileScreen:next},'');window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const tabs = [
    ['home', Home, 'Inicio'], ['activity', CircleDollarSign, 'Actividad'],
    ['add', Plus, 'Agregar'], ['plan', CalendarDays, 'Plan'], ['profile', UserRound, 'Perfil'],
  ] as const;
  return <div className="mobile-concept">
    {screen === 'home' && <HomeScreen navigate={navigate} {...props}/>}
    {screen === 'activity' && <ActivityScreen {...props}/>}
    {screen === 'add' && <AddScreen {...props}/>}
    {screen === 'transfer' && <AddScreen {...props} initialType="Transferencia"/>}
    {screen === 'loan' && <AddScreen {...props} initialType="Préstamo"/>}
    {screen === 'plan' && <PlanScreen {...props}/>}
    {screen === 'profile' && <ProfileScreen {...props}/>}
    <nav className="mc-nav" aria-label="Navegación principal">{tabs.map(([id, Icon, label]) => <button key={id} onClick={() => navigate(id)} className={`${screen === id ? 'active' : ''} ${id === 'add' ? 'add' : ''}`}><Icon size={20}/><span>{label}</span></button>)}</nav>
  </div>;
}
