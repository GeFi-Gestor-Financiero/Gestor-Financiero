import test from 'node:test'
import assert from 'node:assert/strict'
import {startProbe,finishProbe} from '../support-worker/src/mp.js'
import worker from '../support-worker/src/index.js'

test('sin configuración la integración está desactivada',async()=>{
 assert.equal((await worker.fetch(new Request("https://example.org/mp/start"),{})).status,404)
})
for(const scope of ['read','read write',undefined])test('prueba de reportes con permisos '+scope,async()=>{
 const store=new Map()
 const env={MP_CLIENT_ID:'demo',MP_CLIENT_SECRET:'secret-demo',GEFI_SYNC:{put:(k,v)=>store.set(k,v),get:k=>store.get(k),delete:k=>store.delete(k)}}
 const url=new URL(await startProbe(env))
 assert.equal(url.searchParams.get('scope'),'read')
 assert.ok(!url.href.includes('secret-demo'))
 const params=new URLSearchParams({state:url.searchParams.get('state'),code:'code'})
 let requests=0
 const send=async(path,init)=>{
 requests++
 if(requests===1){
 const verifier=JSON.parse(init.body).code_verifier
 assert.equal(Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))).toString('base64url'),url.searchParams.get('code_challenge'))
 return Response.json({scope,access_token:'fake-token'})
 }
 assert.match(path,/settlement_report\/search/)
 return Response.json({results:[{file_name:'secret-file'}]})
 }
 const result=await finishProbe(params,env,send)
 assert.equal(result.status,scope==='read'?200:403)
 assert.equal(requests,scope==='read'?2:1)
 assert.doesNotMatch(await result.text(),/fake-token|secret-file/)
 assert.equal((await finishProbe(params,env,send)).status,400)
 assert.equal(store.size,0)
})
