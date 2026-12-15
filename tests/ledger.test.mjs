import test from 'node:test'
import assert from 'node:assert/strict'
import { balances, flow } from '../src/lib/ledger.ts'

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
