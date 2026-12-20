import test from 'node:test'
import assert from 'node:assert/strict'
import {budget,startMember,beginDispatchStep} from '../roster.js'
import {foldSettings} from '../index.js'
const dept=(i,activity='running')=>({id:'d'+i,name:'co-d'+i,depth:1,activity})
const cap={limit:8,running:0}
test('休眠成员跨模式不占位，重新开工时按并发和编制计算',()=>{
 const roster=Array.from({length:12},(_,i)=>({depth:1,name:'tm-'+i,id:'x'+i,activity:'inactive'}))
 assert.equal(budget(roster,cap,'company',1,'lead').available,4)
 assert.equal(budget(roster,cap,'team',1,'lead').available,8)
 assert.equal(budget(roster.slice(0,11),cap,'company',1,'lead').available,4)
 assert.equal(budget(roster.slice(0,11),cap,'team',1,'lead').available,8)
 assert.equal(budget([],cap,'company',1,'lead').available,4)
 assert.equal(budget([],cap,'team',1,'lead').available,8)
})
test('每个部门都能启动首个工作组，先到的部门不能占满其余名额',()=>{
 const rows=[1,2,3,4].map(i=>dept(i))
 assert.equal(budget(rows,{...cap,running:4},'company',2,'d1').available,1)
 rows.push({id:'w',depth:2,parentId:'d1',activity:'running'})
 assert.equal(budget(rows,{...cap,running:5},'company',2,'d1').available,0)
 assert.equal(budget(rows,{...cap,running:5},'company',2,'d2').available,1)
 assert.throws(()=>budget([{kind:'diagnostic'}],cap,'team',1,'x'),/目录/)
})
function harness(id,limit=50){
 const parent={id},rows=[]
 beginDispatchStep(parent)
 let fail=false
 const ctx={subagents:{rootOf:()=>parent,listDescendants:async()=>rows.slice(),
   capacityOf:()=>({limit,running:rows.filter(r=>r.activity==='running').length}),
   startActivation:async({name})=>{
    await new Promise(r=>setTimeout(r,2))
    if(fail)throw Error('启动异常')
    const item={id:name,depth:1,name,activity:'running'}
    rows.push(item)
    let finish
    const result=new Promise(resolve=>{finish=()=>{item.activity='inactive';resolve({stopReason:'completed'})}})
    return {name,result,finish}
   }}}
 return {rows,fail:v=>{fail=v},start:(name,signal=new AbortController().signal)=>startMember(ctx,{parent,name,signal},'team',1)}
}
test('20 个请求争抢余量，最终只建 12 个下级，另一会话不受影响',async()=>{
 const a=harness('alpha'),b=harness('beta')
 const jobs=Array.from({length:20},(_,i)=>a.start('tm-'+i).then(child=>{setTimeout(child.finish,10);return child}))
 const [other,results]=await Promise.all([b.start('tm-only'),Promise.allSettled(jobs)])
 assert.equal(a.rows.length,12)
 assert.equal(results.filter(x=>x.status==='rejected').length,8)
 assert.equal(b.rows.length,1)
 for(const r of results)r.value?.finish()
 other.finish()
})
test('排队、取消和失败后释放，不把在途任务误当空位',async()=>{
 const h=harness('serial',1),ac=new AbortController()
 h.fail(true)
 await assert.rejects(h.start('tm-0'),/启动异常/)
 h.fail(false)
 const first=await h.start('tm-1')
 const waiting=h.start('tm-2',ac.signal)
 await new Promise(r=>setTimeout(r,8));ac.abort()
 await assert.rejects(waiting,{name:'AbortError'})
 const later=h.start('tm-3')
 await new Promise(r=>setTimeout(r,8))
 assert.equal(h.rows.length,1)
 first.finish()
 const last=await later
 last.finish()
 assert.deepEqual(h.rows.map(x=>x.id),['tm-1','tm-3'])
})
test('按命令记录恢复首次成功锁定，拒绝重复锁定和伪造回执',()=>{
 const run=id=>({type:'command/run',data:{name:'workmode',args:'lock high low off',commandId:id}})
 const done=(id,kind='success',text='high → low → off')=>({type:'command/done',data:{commandId:id,kind,text:'本对话档位已锁定 · '+text}})
 const empty={fixed:null,pending:[]}
 const failed=[done(0),run('a'),done('a','error'),run('b'),done('b','success','low → med → high')].reduce(foldSettings,empty)
 assert.deepEqual(failed,empty)
 const state=[run('a'),run('b'),done('b','error'),done('a'),run('c'),done('c','success','max → max → max')].reduce(foldSettings,empty)
 assert.deepEqual(state,{fixed:['high','low','off'],pending:[]})
})
