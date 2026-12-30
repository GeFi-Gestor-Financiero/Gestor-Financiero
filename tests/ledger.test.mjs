import test from 'node:test'
import assert from 'node:assert/strict'
import { availableBalances, balances, flow, movementTone, originalAmount } from '../src/lib/ledger.ts'

const accounts = ['Banco', 'Billetera', 'Efectivo'].map(id => ({id, tipo:id, saldoInicial:1000}))
test('una transferencia redistribuye dinero sin generar gastos ni ingresos', () => {
  for(const from of accounts) for(const to of accounts){
    if(from===to) continue
    const transfer = {categoria:'Transferencia', monto:250, cuentaOrigen:from.id, cuentaDestino:to.id}
    const totals = balances(accounts,[transfer])
    assert.equal(totals.get(from.id),750)
    assert.equal(totals.get(to.id),1250)
    assert.equal([...totals.values()].reduce((a,b)=>a+b),3000)
    assert.equal(flow(transfer),0)
  }
})
test('los gastos consecutivos afectan solo a su cuenta y se excluyen los eliminados',()=>{
  const expense = {categoria:'Gasto',monto:100,cuentaOrigen:'Banco'}
  const totals=balances(accounts,[expense,expense,{...expense,deletedAt:1}])
  assert.equal(totals.get('Banco'),800)
  assert.equal(totals.get('Billetera'),1000)
  assert.equal(totals.get('Efectivo'),1000)
})

test('el importe original no se convierte en la lista y los íconos siguen el tipo',()=>{
 const t={moneda:'USD',monto:10.25,cotizacion:1200,categoria:'Gasto'}
 assert.match(originalAmount(t),/USD\s*10,25/)
 assert.equal(flow(t),-12300)
 for (const [categoria,color] of Object.entries({Ingreso:'green','Ef+':'green',Gasto:'red','Ef-':'red',Inversion:'investment',Desinversion:'investment',Transferencia:'neutral'}))assert.equal(movementTone({categoria}),color)
})

test('el disponible se reconcilia por separado para billeteras y efectivo',()=>{
 const records=[{id:'cash',tipo:'Efectivo',saldoInicial:0},{id:'mp',tipo:'Banco',saldoInicial:1000},{id:'other',tipo:'Banco',saldoInicial:80}]
 const rows=[{categoria:'Gasto',monto:45,cuentaOrigen:'cash'},{categoria:'Ingreso',monto:800,cuentaOrigen:'mp'}]
 const totals=availableBalances(records,rows,{accounts:500,cash:0})
 assert.equal(totals.byAccount.get('cash'),0)
 assert.equal(totals.byAccount.get('mp'),420)
 assert.equal(totals.byAccount.get('other'),80)
 records[2].balanceAdjustment=20
 assert.equal(availableBalances(records,rows,{accounts:520,cash:0}).byAccount.get('mp'),420)
 const moved=availableBalances(records,rows,{accounts:500,cash:0})
 assert.equal(moved.byAccount.get('mp'),400)
 assert.equal(moved.byAccount.get('other'),100)
})

test('una transferencia personal parcial y otra por el resto conservan el total y no generan flujo',()=>{
 const list=[{id:'origen',tipo:'Banco',saldoInicial:1250.5},{id:'destino',tipo:'Billetera',saldoInicial:0}]
 const rows=[]
 for(const monto of [100.25,1150.25]){
   const t={categoria:'Transferencia',categoriaDetalle:'Transacción personal',cuentaOrigen:'origen',cuentaDestino:'destino',monto,moneda:'ARS'}
   rows.push(t)
   assert.equal(flow(t),0)
   const {byAccount}=availableBalances(list,rows,{accounts:1250.5,cash:0})
   assert.equal(byAccount.get('origen')+byAccount.get('destino'),1250.5)
 }
 assert.equal(balances(list,rows).get('destino'),1250.5)
})

test('una cuenta nueva en cero conserva el saldo previo separado y admite ingresos',()=>{
 const a={id:'nueva',tipo:'Billetera',saldoInicial:0,priorUnassigned:150}
 const result=availableBalances([a],[],{accounts:150,cash:0})
 assert.equal(result.byAccount.get(a.id),0)
 assert.equal(result.unallocatedBank,150)
 const income={categoria:'Ingreso',cuentaOrigen:a.id,monto:20}
 assert.equal(availableBalances([a],[income],{accounts:170,cash:0}).byAccount.get(a.id),20)
})

test('PC y móvil asignan el saldo histórico igual aunque reciban las cuentas antiguas en orden distinto',()=>{
 const lemon={id:'a-lemon',nombre:'Lemon',tipo:'Billetera',saldoInicial:900}
 const mp={id:'b-mp',nombre:'Mercado Pago',tipo:'Billetera',saldoInicial:200}
 const summary={accounts:700,cash:0}
 const pc=availableBalances([lemon,mp],[],summary)
 const mobile=availableBalances([mp,lemon],[],summary)
 assert.equal(pc.byAccount.get(mp.id),200)
 assert.equal(mobile.byAccount.get(mp.id),200)
 assert.deepEqual([...mobile.byAccount],[...pc.byAccount])
})
