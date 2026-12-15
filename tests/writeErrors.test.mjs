import test from 'node:test'
import assert from 'node:assert/strict'
import {isDailyWriteLimit,writeMessage} from '../src/lib/writeErrors.ts'

test('la cuota diaria se distingue de un error de red y se omiten identificadores internos',()=>{
  const err=Object.assign(new Error('Quota exceeded for quota metric Free daily write units per project, project_number:123'),{code:'resource-exhausted'})
  assert.equal(isDailyWriteLimit(err),true)
  assert.match(writeMessage(err,'Error'),/límite diario/)
  assert.doesNotMatch(writeMessage(err,'Error'),/123/)
  assert.equal(isDailyWriteLimit({code:'unavailable'}),false)
  assert.equal(writeMessage({code:'permission-denied'},'Sin permiso'),'Sin permiso')
})
