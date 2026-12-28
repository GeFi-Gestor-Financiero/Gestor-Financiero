import test from 'node:test'
import assert from 'node:assert/strict'
import {wealthSummary} from '../src/lib/ledger.ts'
import {changedFields, mergeTransactions} from '../src/lib/transactionSync.ts'

test('patrimonio suma las cuatro cifras visibles sin las reservas',()=>{
  assert.deepEqual(wealthSummary(100.54,.54,10.1,20.2,30.3),{accounts:100,patrimonio:160.6})
  assert.deepEqual(wealthSummary(5,10,0,3,4),{accounts:0,patrimonio:7})
})
test('web y móvil conservan cambios independientes incluso con ajustes abiertos',()=>{
  const initial={primaryAccountId:'1',darkMode:false,reservedFunds:[]}
  const web=changedFields(initial,{...initial,primaryAccountId:'2'})
  const mobile=changedFields(initial,{...initial,darkMode:true})
  for(const state of [{...initial,...web,...mobile},{...initial,...mobile,...web}]){
    assert.deepEqual(state,{primaryAccountId:'2',darkMode:true,reservedFunds:[]})
  }
})
test('los movimientos remotos llegan sin duplicar el pendiente local',()=>{
  const pending={id:'local-1',monto:100}
  const remote=[{id:'1',monto:100},{id:'2',monto:200}]
  assert.deepEqual(mergeTransactions(remote,[pending]),[pending,remote[1]])
  assert.deepEqual(mergeTransactions(remote,[]),remote)
})

test('una respuesta local incompleta conserva movimientos hasta recibir el estado del servidor',()=>{
  const pending={id:'local-1',monto:100}
  const cached={id:'2',monto:200}
  const current=[pending,cached]
  assert.deepEqual(mergeTransactions([],current,true),current)
  assert.deepEqual(mergeTransactions([{id:'1',monto:100}],current,true),current)
  assert.deepEqual(mergeTransactions([],current),[pending])
})
