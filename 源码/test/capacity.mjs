import {randomUUID} from 'node:crypto'
import {LlmAdapter,createUserMessage} from '@deepseek-ai/dsh-llm'
import {readPlan} from 'dsh-workmodes'
import assert from 'node:assert/strict'
export async function capacity(ctx){
 const provider='cap-'+randomUUID(),preset='wm-team'
 let agent,peak=0,round=0,workers=0
 ctx.llm.registerAdapter([provider],new class extends LlmAdapter{
  async resolveModel(provider,id){return {provider,id,name:id,reasoning:{efforts:['low','high'].map(id=>({id,name:id}))}}}
  async *stream(o){
   const call=(index,name,args)=>({type:'tool-call-delta',index,name,id:randomUUID(),argumentsDelta:JSON.stringify(args)})
   if(o.sessionId===agent.id&&++round<=2){
     if(round===1){
       for(let i=0;i<26;i++)yield call(i,'subagent',{name:'job'+i,description:'测试',goal:'核对','scope':'只读',deliverable:'数字',acceptance:'复算'})
     }else yield call(0,'send_message',{agent:'tm-job0',message:'复查'})
     yield {type:'finish',reason:{kind:'tool-calls'}}
     return
   }
   if(o.sessionId!==agent.id){
     workers++
     peak=Math.max(peak,ctx.subagents.capacityOf(agent).running)
     await new Promise(resolve=>setTimeout(resolve,240))
   }
   yield {type:'text-delta',index:0,text:'完成'}
   yield {type:'finish',reason:{kind:'stop'}}
  }
 })
 agent=(await ctx.agents.create({sessionId:randomUUID(),setup:async c=>{await ctx.agentPresets.mount(c,preset)},meta:{agentPreset:preset,cwd:process.cwd()},agentOptions:{provider,model:'deepseek-flash',reasoningEffort:'high'}})).agent
 const signal=AbortSignal.timeout(50000)
 const plan=async input=>(await ctx.commands.execute(agent,'/workmode plan '+input,[],signal)).result.kind
 assert.equal(await plan('25 12 on'),'error')
 assert.equal(readPlan(agent.session).limit,12)
 assert.equal(await plan('25 12 on confirm'),'success')
 assert.equal(readPlan(agent.session).limit,25)
 const timeout=setTimeout(()=>agent.cancel(),45000)
 try{
   agent.followup(createUserMessage({content:[{type:'text',text:'大编制与复用'}],source:{kind:'user'}}))
   await agent.whenIdle()
   await ctx.subagents.waitForTreeWork(agent)
 }finally{clearTimeout(timeout)}
 const rows=await ctx.subagents.listDescendants(agent.id,signal)
 console.log('CAPACITY',{peak,workers,people:rows.length})
 assert.equal(rows.length,25)
 assert.equal(workers,26)
 assert(peak<=8)
 assert.equal(await plan('5 8 off'),'success')
 console.log('PASS 25 seats, host cap, reuse and subsequent reduction to 5')
}
