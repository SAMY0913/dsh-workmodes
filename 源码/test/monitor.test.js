import test from 'node:test'
import assert from 'node:assert/strict'
import * as settings from '../index.js'
import {budget,startMember} from '../roster.js'
import * as roster from '../roster.js'
import {apply} from '../policy.js'
const plan={limit:20,parallel:10,watch:true}
test('可按对话调整人数，预留一个监工，不超宿主',()=>{
 const d={depth:1,id:'d',name:'co-d',activity:'running'}
 const b=budget([d],{limit:8,running:1},'company',2,'d',plan)
 assert.equal(b.limit,21)
 assert.equal(b.parallel,8)
 assert.equal(budget([d],{limit:12,running:1},'company',2,'d',{...plan,limit:5}).plan,3)
 assert.equal(budget([d,{name:'wm-watch',depth:1,id:'w'}],{limit:12,running:1},'company',2,'d',{...plan,limit:5}).plan,3)
})
test('超额要二次确认，命令成功才生效，运行中不可改设置',async()=>{
 let cmd
 const agent={id:'root',session:{header:{}},status:'idle'}
 apply({on(){},systemPrompt:{section(){}},commands:{register:c=>cmd=c.handler},tools:{guard(){},register(){}},
 subagents:{rootOf:()=>agent,capacityOf:()=>({running:0,limit:8}),listDescendants:async()=>[],resolveMaxDepth:()=>2}},{mode:'company'})
 const run=rawInput=>cmd({agent,rawInput,signal:AbortSignal.timeout(2000)})
 for(const arg of ['plan 4 8 on','plan 21 8 on','plan 26 8 on confirm','plan 5 22 on','vote fake 1'])assert.equal((await run(arg)).kind,'error')
 const arg='plan 25 10 on confirm'
 const res=await run(arg)
 assert.equal(res.kind,'success')
 const a=settings.foldPlan(settings.emptyPlan(),{type:'command/run',data:{commandId:'a',name:'workmode',args:arg}})
 const done=commandId=>({type:'command/done',data:{commandId,kind:'success',text:res.text}})
 assert.equal(settings.foldPlan(a,done('b')).limit,12)
 assert.equal(settings.foldPlan(a,done('a')).limit,25)
 agent.status='running'
 assert.equal((await run('plan 12 8 off')).kind,'error')
})
test('旧组释放位置也能唤醒排队的新组',async()=>{
 const root={id:'Q',session:{}},parent={id:'mgr'}
 const rows=[{id:'mgr',name:'co-a',depth:1,activity:'running'},{id:'r',parentId:'mgr',depth:2,activity:'running'}]
 const api={rootOf:()=>root,listDescendants:async()=>rows,capacityOf:()=>({running:rows.length,limit:2}),
 startActivation:async()=>({name:'next',result:Promise.resolve({})})}
 const signal=AbortSignal.timeout(1000)
 const ready=startMember({subagents:api},{parent,signal,name:'next'},'company',2)
 setTimeout(()=>{rows.pop();roster.wakeQueue?.(root.id)},15)
 assert.equal((await ready).name,'next')
})
test('部门首组优先，90 秒后允许借位',()=>{
 assert.equal(typeof roster.reserveFirst,'function')
 assert.equal(roster.reserveFirst(100,0,2,1),true)
 assert.equal(roster.reserveFirst(90100,0,2,1),false)
 assert.equal(roster.reserveFirst(100,0,0,1),false)
})
test('巡检区分排队和尾组，正常时不出报告',async()=>{
 const {diagnose}=await import('../supervision.js')
 const rows=[{name:'a',start:1000,done:2000},{name:'b',start:1000}]
 assert.equal(diagnose(rows,0,9000),'')
 assert.match(diagnose(rows,0,302000),/仅剩/)
 assert.match(diagnose([{name:'a'}],0,180000),/未开工/)
 assert.equal(diagnose([{name:'a',start:1,done:33}],0,380000),'')
})
test('监工建议能提前返回，工作组结果可继续收齐',async()=>{
 const {hold,alertParent,collect}=await import('../supervision.js')
 const agent={},job=Promise.withResolvers()
 const running=hold(agent,job.promise,t=>t)
 alertParent(agent,'检查工作量')
 assert.match(await running,/检查工作量/)
 job.resolve('交付完成')
 assert.match(await collect(agent),/交付完成/)
})
test('巡检未派单的部门及复用的下级，短任务不触发',async()=>{
 const {departmentIssue}=await import('../supervision.js')
 const team=[{id:'mgr',depth:1,name:'co-art',activity:'running'}]
 assert.equal(departmentIssue(team,'mgr',0,30000),'')
 assert.match(departmentIssue(team,'mgr',0,310000),/尚未建立/)
 team.push({id:'used',name:'reused',depth:2,parentId:'mgr',activity:'running'})
 assert.equal(departmentIssue(team,'mgr',0,620000),'')
 team.push({id:'other',name:'other',depth:2,parentId:'mgr',activity:'inactive'})
 assert.match(departmentIssue(team,'mgr',0,620000),/可复用/)
})
test('目录延迟时保护在途名额，完成后立即归还，历史仍可查',async()=>{
 const root={id:'delayed',session:{}},signal=AbortSignal.timeout(2000)
 const old=Array.from({length:11},(_,i)=>({id:'old-'+i,name:'tm-old-'+i,depth:1,activity:'inactive'}))
 let rows=old,starts=0
 const pending=Promise.withResolvers()
 const api={rootOf:()=>root,listDescendants:async()=>rows,capacityOf:()=>({limit:8,running:0}),
   startActivation:async()=>({childId:'added-'+(++starts),result:pending.promise})}
 const add=()=>startMember({subagents:api},{parent:root,signal,name:'tm-new'},'team',1)
 await add()
 rows=old.slice(0,5)
 assert.equal((await roster.getBudget({subagents:api},root,'team',1,signal)).people,2)
 pending.resolve({stopReason:'completed'})
 await pending.promise
 rows=[...old,{id:'added-1',name:'tm-new',depth:1,activity:'inactive'}]
 assert.equal((await roster.getBudget({subagents:api},root,'team',1,signal)).people,1)
 assert.equal((await roster.members({subagents:api},root,signal)).length,12)
})
test('阶段一结束后同部门可用原名重新建组，未结束的同名任务仍拒绝',async()=>{
 const root={id:'reuse',session:{}},parent={id:'manager'},signal=AbortSignal.timeout(2000)
 const rows=[{name:'co-a',id:'manager',depth:1,activity:'running'}]
 let step=0
 const api={rootOf:()=>root,listDescendants:async()=>rows,capacityOf:()=>({running:1,limit:8}),
   startActivation:async({name})=>{
     const row={name,id:'job'+(++step),parentId:'manager',depth:2,activity:'running'}
     rows.push(row)
     const result=Promise.withResolvers()
     return {name,childId:row.id,result:result.promise,finish(){row.activity='inactive';result.resolve({})}}
   }}
 const start=()=>startMember({subagents:api},{name:'rooms',parent,signal},'company',2)
 const first=await start()
 await assert.rejects(start(),/同名/)
 first.finish()
 const second=await start()
 assert.equal(second.name,'rooms-2')
 second.finish()
 assert.equal(rows.length,3)
})
test('排队占位，取消释放，唤醒旧成员不得超员',async()=>{
 const root={id:'queued',session:{}},ac=new AbortController(),signal=AbortSignal.timeout(2000)
 const rows=Array.from({length:12},(_,i)=>({id:'tm-'+i,name:'tm-'+i,parentId:'queued',depth:1,activity:i===11?'inactive':'running'}))
 const api={rootOf:()=>root,resolveName:async()=>rows[11].id,listDescendants:async()=>rows,capacityOf:()=>({running:11,limit:12})}
 const ctx={subagents:api}
 const pending=startMember(ctx,{name:'next',parent:root,signal:ac.signal},'team',1)
 await new Promise(r=>setTimeout(r,15))
 const status=()=>roster.getBudget(ctx,root,'team',1,signal)
 assert.equal((await status()).queued,1)
 await assert.rejects(roster.deliver(ctx,{agent:root,signal,arguments:{agent:'tm-11'}},async()=>true,'team'),/空闲名额/)
 ac.abort()
 await assert.rejects(pending,{name:'AbortError'})
 assert.equal((await status()).queued,0)
})
