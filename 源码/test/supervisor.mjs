import {randomUUID} from 'node:crypto'
import {LlmAdapter,createUserMessage} from '@deepseek-ai/dsh-llm'
import assert from 'node:assert/strict'
import {readPlan,readFixed} from 'dsh-workmodes'
export async function inspect(ctx){
 const trace=[],counts={},adapter='trial-'+randomUUID()
 let main,workers=0
 const args=name=>({name,goal:'核对记录',description:name,scope:'只读',deliverable:'结果',acceptance:'复算'})
 ctx.llm.registerAdapter([adapter],new class extends LlmAdapter{
  async resolveModel(provider,id){return {provider,id,name:id,reasoning:{efforts:['low','high','off'].map(id=>({id,name:id}))}}}
  async *stream(o){
   const s=JSON.stringify(o.messages),role=[...s.matchAll(/你的身份是(总经理|部门负责人|工作组|监工)/g)].at(-1)?.[1]
   const k=counts[role]=(counts[role]||0)+1
   const call=(name,args)=>({type:'tool-call-delta',index:0,name,id:randomUUID(),argumentsDelta:JSON.stringify(args)})
   let next
   if(role==='总经理'&&k===1)next=call('subagent',args('dept'))
   if(role==='部门负责人'&&k===1)next=call('assign_workgroups',{jobs:['fast','slow'].map(name=>({...args(name),writes:[]}))})
   if(role==='工作组'&&++workers%2===0)await new Promise(r=>setTimeout(r,2500))
   if(role==='监工'&&k%2===1)next=call('review_team',{advice:'检查交付边界',escalate:true})
   if(role==='部门负责人'&&k===2&&s.includes('监工建议 ·'))next=call('wait_staff',{})
   if(role==='总经理'&&k===2)next=call('request_staff',{extra:2,reason:'独立任务，旧组均忙'})
   if(role==='总经理'&&k===3)next=call('wait_staff',{})
   if(role==='总经理'&&k===4)next=call('request_staff',{extra:1,reason:'第二次独立任务'})
   trace.push([role,k,o.reasoningEffort,next?.name||'return',s.includes('监工建议 ·'),s.includes('slow · completed'),s.includes('用户已批准'),s.includes('用户未批准')])
   if(next)yield next
   else yield {type:'text-delta',index:0,text:'核对完成'}
   yield {type:'finish',reason:{kind:next?'tool-calls':'stop'}}
  }
 })
 const preset='wm-company'
 main=(await ctx.agents.create({sessionId:randomUUID(),setup:async c=>{await ctx.agentPresets.mount(c,preset)},meta:{agentPreset:preset,cwd:process.cwd()},agentOptions:{provider:adapter,model:'deepseek-flash',reasoningEffort:'high'}})).agent
 const signal=AbortSignal.timeout(24000)
 const command=async arg=>(await ctx.commands.execute(main,'/workmode '+arg,[],signal)).result
 assert.equal((await command('plan 20 10 on')).kind,'success')
 assert.equal((await command('lock high low off')).kind,'success')
 const start=globalThis.setInterval
 // Accelerate only the monitor's periodic check, leaving DSH and agent clocks alone.
 globalThis.setInterval=(fn,ms,...args)=>ms===60000&&String(fn).includes('check().catch')?
   start(()=>{const now=Date.now;try{Date.now=()=>now()+400000;fn()}finally{Date.now=now}},160):start(fn,ms,...args)
 let votes=0,voting=false
 const timer=start(async()=>{
   if(voting)return
   const t=readPlan(main.session).ticket
   if(t){
     voting=true
     try{
       const result=await command('vote '+t.id+' '+(votes++?'0':'1 confirm'))
       console.log('VOTE',result.kind,readPlan(main.session).limit)
     }finally{voting=false}
   }
 },100)
 const deadline=setTimeout(()=>main.cancel(),19000)
 try{
   main.followup(createUserMessage({content:[{type:'text',text:'监工与审批测试'}],source:{kind:'user'}}))
   await main.whenIdle()
 }finally{globalThis.setInterval=start;clearInterval(timer);clearTimeout(deadline)}
 console.log('INSPECTION',JSON.stringify(trace))
 const rows=await ctx.subagents.listDescendants(main.id,signal)
 assert.equal(rows.filter(r=>r.name==='wm-watch'&&r.depth===1).length,1)
 assert.equal(readPlan(main.session).limit,21)
 assert.equal(readPlan(main.session).ticket,null)
 assert.deepEqual(readFixed(main.session),['high','low','off'])
 assert(trace.some(r=>r[0]==='监工'&&r[2]==='low'))
 assert(trace.some(r=>r[0]==='部门负责人'&&r[4]&&r[5]))
 assert(trace.some(r=>r[0]==='总经理'&&r[6]&&r[7]))
 console.log('PASS active supervisor + resume + explicit grant/deny')
}
