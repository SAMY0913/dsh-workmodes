import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {profile,depthOf,guidance,apply,assignment} from '../policy.js'
import {reduceMode} from '../index.js'
const job={name:'ops',description:'复算组',goal:'6×7',scope:'只读',deliverable:'数字',acceptance:'乘法验证'}
const sample=(mode,depth=0,limit=8,running=0)=>{
 const agent={id:'test',status:'idle',session:{header:{delegationDepth:depth}},options:{},model:{current:()=>({provider:'lab',model:'deepseek-flash'})}}
 const calls=[],events={},x={agent,events,calls,signal:new AbortController().signal}
 apply({
   on:(k,f)=>events[k]=f,systemPrompt:{section:s=>x.prompt=s},
   commands:{register:c=>x.command=c.handler},
   tools:{register:t=>{x[t.name]=t;x.tool=t},guard:f=>x.guard=f},
   subagents:{rootOf:()=>agent,listDescendants:async()=>Array.from({length:running},(_,i)=>({id:'dep'+i,activity:'running',depth:1,name:'co-'+i,hasChildren:false})),resolveMaxDepth:()=>2,capacityOf:()=>({running,limit}),
    startActivation:async req=>{calls.push(req);return {name:req.name,result:Promise.resolve({stopReason:'completed',output:[{type:'text',text:'42'}]})}}}
 },{mode})
 return x
}
test('三种层级固定档位，工作组深度按较大者判断',()=>{
 for(const [mode,efforts] of Object.entries({solo:['high'],team:['high','low'],company:['high','high','low']})){
  for(const [i,effort] of efforts.entries()){
    assert.equal(profile(mode,i).effort,effort)
    assert(guidance(mode,i).includes(profile(mode,i).role))
  }
  assert.throws(()=>profile(mode,efforts.length))
 }
 assert.equal(depthOf({options:{subagentDepth:0},session:{header:{delegationDepth:2}}}),2)
})
test('个人模式、团队成员和工作组不得再派单',async()=>{
 for(const [mode,d] of [['solo',0],['team',1],['company',2]]){
  const v=sample(mode,d)
  await assert.rejects(v.tool.execute(job,v),/禁止派单/)
  assert.equal(v.calls.length,0)
 }
})
test('派单必须包含完整的目标、范围、成果和验收，不能指定其他档位',()=>{
 for(const key of Object.keys(job))assert.throws(()=>assignment({...job,[key]:' '},'company',1))
 assert.throws(()=>assignment({...job,reasoning_effort:'max'},'company',1))
 assert.throws(()=>assignment({...job,name:'x/y'},'company',1))
})
test('派单结构和回传逐级匹配',async()=>{
 for(const [mode,d,e] of [['company',0,'high'],['company',1,'low'],['team',0,'low']]){
  const v=sample(mode,d)
  if(d===1)assert.match(await v.assign_workgroups.execute({jobs:[{...job,writes:[]}],singleReason:'只验一道算式'},v),/completed\n42/)
  else assert.equal((await v.tool.execute(job,v)).summary,'42')
  assert.equal(v.calls[0].agentOptions.reasoningEffort,e)
  assert.equal(v.calls[0].delivery,'caller')
  for(const k of ['goal','scope','deliverable','acceptance'])assert(v.calls[0].prompt[0].text.includes(job[k]))
 }
})
test('保留工作组名额，末级不占多余调度位',async()=>{
 const v=sample('company',0,4,2)
 await assert.rejects(v.tool.execute(job,v),/名额/)
 const worker=sample('company',1,4,0)
 await worker.assign_workgroups.execute({jobs:[{...job,writes:[]}],singleReason:'单项核对'},worker)
})
test('只允许空闲主代理切换，拒绝唤醒其他模式的旧代理',()=>{
 const v=sample('company')
 assert.equal(v.command({agent:v.agent,rawInput:'团队'}).kind,'success')
 assert.equal(v.command({agent:v.agent,rawInput:'__proto__'}).kind,'error')
 assert(v.guard({agent:v.agent,name:'send_message',arguments:{agent:'tm-dev'}}))
 assert.equal(v.guard({agent:v.agent,name:'send_message',arguments:{agent:'co-dev'}}),undefined)
 for(const x of [sample('team',1),sample('team',0,8,1)]){
  assert.equal(x.command({agent:x.agent,rawInput:'公司'}).kind,'error')
 }
 v.agent.status='running'
 assert.equal(v.command({agent:v.agent,rawInput:'公司'}).kind,'error')
})
test('模式仅跟随已成功的同一条命令，按会话回放',()=>{
 const original={mode:null,pending:null}
 const scheduled=reduceMode(original,{type:'command/run',data:{name:'workmode',commandId:'1'}})
 const done={type:'command/done',data:{commandId:'1',kind:'success',text:'工作模式 · 团队模式'}}
 assert.equal(reduceMode(original,done),original)
 assert.equal(reduceMode(scheduled,done).mode,'team')
 assert.equal(reduceMode(scheduled,{...done,data:{...done.data,kind:'error'}}).mode,null)
})
test('预设隔离，不覆盖宿主标准模式与全局设置',()=>{
 const y=fs.readFileSync(new URL('../cordis.patch.yml',import.meta.url),'utf8')
 assert.deepEqual([...y.matchAll(/^    - id: (.*)$/gm)].map(m=>m[1]),['workmodes-host','preset-wm-solo','preset-wm-team','preset-wm-company'])
 assert(!y.includes('selectedDefault:')&&!y.includes('maxDepth:')&&!y.includes('tool-subagent-fork'))
})
