import test from 'node:test'
import assert from 'node:assert/strict'
import { adjustmentPatch, previewAdjustment } from '../src/lib/accountAdjustment.ts'

const first = { id:'first', nombre:'Lemon', saldoInicial:200, balanceAdjustment:5 }
const second = { id:'second', nombre:'Mercado Pago', saldoInicial:400 }
const pending = { id:'adjustment-1', delta:10.25, name:'Lemon', targets:[first,second] }

test('una compensación local modifica las dos cuentas sin perder dinero',()=>{
  const visible = previewAdjustment([first,second],pending)
  assert.equal(visible[0].balanceAdjustment,15.25)
  assert.equal(visible[1].balanceAdjustment,-10.25)
  assert.equal(first.balanceAdjustment,5)
})
test('la confirmación del servidor y los conflictos evitan aplicar dos veces el ajuste',()=>{
  const confirmed = [first,second].map((account,index)=>({...account,...adjustmentPatch(pending,index)}))
  assert.equal(previewAdjustment(confirmed,pending),confirmed)
  const changed = [first,{...second,balanceAdjustment:40}]
  assert.equal(previewAdjustment(changed,pending),changed)
})
