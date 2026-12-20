import test from 'node:test'
import assert from 'node:assert/strict'
import {apply,guidance,assignment} from '../policy.js'

const job=(name,writes=[])=>({name,description:name,goal:'按合同实现',scope:'本组模块',deliverable:'自检记录',acceptance:'测试通过',writes})
const rooms=[job('shell',['src/shell.js']),job('wet',['src/kitchen.js','src/bath.js']),job('living',['src/living.js','src/bed.js','src/desk.js'])]
function lab(depth=1,mode='company',limit=8){
 const tools={},calls=[],root={id:crypto.randomUUID(),session:{header:{}}}
 const agent={id:'d1',session:{header:{delegationDepth:depth}},model:{current:()=>({provider:'lab',model:'flash'})}}
 const rows=[1,2,3,4].map(i=>({id:'d'+i,name:'co-d'+i,depth:1,activity:'running'}))
 const control=new AbortController()
 const opts={agent,signal:control.signal}
 let peak=0
 const running=()=>rows.filter(x=>x.activity==='running').length
 apply({on(){},systemPrompt:{section(){}},commands:{register(){}},tools:{guard(){},register:t=>tools[t.name]=t},
   subagents:{rootOf:()=>root,resolveMaxDepth:()=>2,listDescendants:async()=>rows.slice(),capacityOf:()=>({running:running(),limit}),
    startActivation:async spec=>{
     if(spec.name==='broken')throw Error('启动失败')
     calls.push(spec)
     const row={id:spec.name,name:spec.name,parentId:spec.parent.id,depth:2,activity:'running'}
     rows.push(row);peak=Math.max(peak,running())
     let end
     const result=new Promise(r=>end=()=>{row.activity='inactive';r({stopReason:'completed',output:[{type:'text',text:spec.name+' OK'}]})})
     setTimeout(end,15)
     return {name:spec.name,result,dispose:async()=>end()}
    }}
 },{mode})
 return {calls,rows,peak:()=>peak,control,staff:()=>tools.staffing.execute({},opts),
 single:j=>tools.subagent.execute(j,opts),batch:(jobs,extra={})=>tools.assign_workgroups.execute({jobs,...extra},opts)}
}
test('四部门看到可排组数、即时名额和建议规模',async()=>{
 const x=lab()
 assert.match(await x.staff(),/本批最多可提交 4 组.*均分参考 2 组.*即时估算 1 组/)
 assert.match(guidance('company',1),/assign_workgroups/)
 assert.match(guidance('company',0),/第四级/)
})
test('六个模块拆成三个同级工作组，可利用其他部门暂未使用的空位',async()=>{
 const x=lab()
 const result=await x.batch(rooms)
 assert.equal(x.peak(),7)
 assert.equal(x.calls.length,3)
 for(const [i,c] of x.calls.entries()){
  assert.equal(c.parent.id,'d1');assert.equal(c.agentOptions.reasoningEffort,'low')
  assert.match(c.prompt[0].text,/禁止继续派单/)
  for(const f of rooms[i].writes)assert(c.prompt[0].text.includes(f))
  assert(result.includes(c.name+' OK'))
 }
})
test('部门不能绕过批量分工，单组说明理由，末级不能建第四级',async()=>{
 const x=lab()
 const {writes,...plain}=rooms[0]
 await assert.rejects(x.single(plain),/assign_workgroups/)
 await assert.rejects(x.batch([rooms[0]]),/singleReason/)
 assert.match(await x.batch([rooms[0]],{singleReason:'只有一个接口要修复'}),/completed/)
 assert.match(assignment(plain,'company',1).prompt,/第四级/)
 await assert.rejects(lab(2).single(plain),/第四级/)
 for(const y of [lab(0),lab(2),lab(0,'team'),lab(1,'team'),lab(0,'solo')])await assert.rejects(y.batch(rooms),/部门负责人/)
})
test('避免把六份可独立交付的文件塞给一组，同一项跨文件改动可明确说明',async()=>{
 const x=lab()
 const big=[job('rooms',rooms.flatMap(j=>j.writes))]
 await assert.rejects(x.batch(big,{singleReason:'只能同时启动一组'}),/拆分/)
 assert.equal(x.calls.length,0)
 assert.match(await x.batch(big,{singleReason:'同步替换同一个生成器的输出，不能分别生成',atomicChange:true}),/completed/)
})
test('整批预检，重名、写入冲突、越界、非法档位和超额均不启动',async()=>{
 const x=lab()
 for(const bad of [[],[rooms[0],rooms[0]],[rooms[0],job('b',['SRC\\shell.js'])],[job('a',['src']),rooms[0]],
 [rooms[0],job('b',['../bad'])],[rooms[0],{...rooms[1],reasoning_effort:'max'}], [...rooms,job('d'),job('e')]]){
  await assert.rejects(x.batch(bad))
 }
 assert.equal(x.calls.length,0)
 x.rows.push(...Array.from({length:4},(_,i)=>({id:'w'+i,parentId:'d1',depth:2,activity:'running'})))
 await assert.rejects(x.batch(rooms),/名额/)
 assert.equal(x.calls.length,0)
})
test('仅剩一个并发位也能排多组，失败单列，取消停止后续启动',async()=>{
 const x=lab(1,'company',5)
 const result=await x.batch([job('first'),job('broken'),job('last')])
 assert.equal(x.peak(),5)
 assert.match(result,/first OK/);assert.match(result,/启动失败/);assert.match(result,/last OK/)
 const y=lab(1,'company',5)
 const active=y.batch(rooms)
 setTimeout(()=>y.control.abort(),2)
 await assert.rejects(active,{name:'AbortError'})
 assert.equal(y.calls.length,1)
})
test('监工介入后补派不能与运行中的原批次争写',async()=>{
 const x=lab()
 const first=x.batch(rooms)
 await assert.rejects(x.batch([job('helper',['src/shell.js'])],{singleReason:'协助'}),/进行中/)
 await first
})
test('三阶段接力复用同一批名额，监工与其他在职部门仍有保留',async()=>{
 const x=lab()
 for(let phase=1;phase<=3;phase++){
   const result=await x.batch(rooms.map(j=>({...j,name:j.name+phase})))
   assert.equal(result.match(/ · completed/g).length,3)
   assert.match(await x.staff(),/本批最多可提交 4 组/)
 }
 assert.equal(x.calls.length,9)
})
