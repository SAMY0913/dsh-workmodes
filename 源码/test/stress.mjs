import {randomUUID} from 'node:crypto'
import {LlmAdapter,createUserMessage} from '@deepseek-ai/dsh-llm'
import assert from 'node:assert/strict'
export async function exercise(ctx,count,sizes,passes=1){
  const adapter='lab-'+randomUUID(),sizeOf=new Map()
  const issued=new Set(),finished=[],errors=[]
  let agent,peak=0
  ctx.llm.registerAdapter([adapter],new class extends LlmAdapter{
    async resolveModel(provider,id){return {provider,id,name:id,reasoning:{efforts:['off','low','high','max'].map(id=>({id,name:id}))}}}
    async *stream(o){
      const s=JSON.stringify(o.messages)
      const role=[...s.matchAll(/你的身份是(总经理|部门负责人|工作组)/g)].at(-1)?.[1]
      const expected={'总经理':'high','部门负责人':'low','工作组':'off'}
      if(o.reasoningEffort!==expected[role])errors.push([role,o.reasoningEffort])
      peak=Math.max(peak,ctx.subagents.capacityOf(agent).running)
      if(role!=='工作组'&&!issued.has(o.sessionId)){
        issued.add(o.sessionId)
        const task=name=>({name,description:name,goal:'独立核对记录',scope:'只读',deliverable:'校验结果',acceptance:'复核 6×7=42'})
        const call=(index,name,args)=>({type:'tool-call-delta',index,name,id:randomUUID(),argumentsDelta:JSON.stringify(args)})
        if(role==='总经理'){
          sizeOf.set(o.sessionId,count)
          for(let i=0;i<count;i++)yield call(i,'subagent',task('dept'+i))
        }else{
          if(!JSON.stringify(o.tools??[]).includes('assign_workgroups'))errors.push(['tools',Object.keys(o.tools??{}).slice(0,4)])
          const n=sizes[(sizeOf.size-1)%count]
          sizeOf.set(o.sessionId,n)
          const jobs=Array.from({length:n},(_,i)=>({...task('crew'+i),writes:[]}))
          yield call(0,'assign_workgroups',{jobs,...(n===1?{singleReason:'单项核验'}:{})})
        }
        yield {type:'finish',reason:{kind:'tool-calls'}}
      }else{
        if(role==='工作组')await new Promise(r=>setTimeout(r,400))
        else if((s.match(/ · completed/g)||[]).length<sizeOf.get(o.sessionId))errors.push([role,s.slice(-540)])
        finished.push(role)
        yield {type:'text-delta',index:0,text:'已复核 42'}
        yield {type:'finish',reason:{kind:'stop'}}
      }
    }
  })
  const preset='wm-company'
  agent=(await ctx.agents.create({sessionId:randomUUID(),setup:async c=>{await ctx.agentPresets.mount(c,preset)},meta:{agentPreset:preset,cwd:process.cwd()},agentOptions:{provider:adapter,model:'deepseek-flash',reasoningEffort:'max'}})).agent
  const signal=AbortSignal.timeout(60000)
  assert.equal((await ctx.commands.execute(agent,'/workmode plan 12 8 off',[],signal)).result.kind,'success')
  const reply=await ctx.commands.execute(agent,'/workmode lock high low off',[],signal)
  assert.equal(reply.result.kind,'success')
  for(let phase=1;phase<=passes;phase++){
  issued.delete(agent.id)
  agent.followup(createUserMessage({content:[{type:'text',text:'三级并发验收'}],source:{kind:'user'}}))
  const timeout=setTimeout(()=>{agent.cancel();console.error('stress timeout')},55000)
  try{await agent.whenIdle()}finally{clearTimeout(timeout)}
  // Admission must be correct immediately, even before the host cache catches up.
  const staff=agent.ctx.tools.getAll(agent).find(t=>t.name==='staffing')
  assert.match(await staff.execute({},{agent,signal}),/在岗与排队 0\/12/)
  let rows=await ctx.subagents.listDescendants(agent.id,signal)
  for(let i=0;rows.length<12*phase&&i<20;i++){
    await new Promise(r=>setTimeout(r,100))
    rows=await ctx.subagents.listDescendants(agent.id,signal)
  }
  console.log('STRESS', {sizes,peak,people:rows.length+1,finished:finished.length,errors})
  assert.deepEqual(errors,[])
  assert.equal(rows.filter(r=>r.depth===1).length,count*phase)
  assert.equal(rows.filter(r=>r.depth===2).length,(12-count)*phase)
  assert.deepEqual(rows.filter(r=>r.depth===1).map(d=>rows.filter(r=>r.parentId===d.id).length).sort(),Array(phase).fill(sizes).flat().sort())
  assert(peak<=8 && peak>=2)
  assert.equal(finished.length,13*phase)
  if(phase===2)assert(rows.some(r=>r.name==='co-dept0-2'))
  console.log('PASS release, actual model efforts and rollup',phase)
  }
}
