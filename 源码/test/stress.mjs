import {randomUUID} from 'node:crypto'
import {LlmAdapter,createUserMessage} from '@deepseek-ai/dsh-llm'
import assert from 'node:assert/strict'
export async function exercise(ctx){
  const issued=new Set(),finished=[],errors=[]
  let agent,peak=0
  ctx.llm.registerAdapter(['lab-stress'],new class extends LlmAdapter{
    async resolveModel(provider,id){return {provider,id,name:id,reasoning:{efforts:['off','low','high','max'].map(id=>({id,name:id}))}}}
    async *stream(o){
      const s=JSON.stringify(o.messages)
      const role=[...s.matchAll(/你的身份是(总经理|部门负责人|工作组)/g)].at(-1)?.[1]
      const expected={'总经理':'high','部门负责人':'low','工作组':'off'}
      if(o.reasoningEffort!==expected[role])errors.push([role,o.reasoningEffort])
      peak=Math.max(peak,ctx.subagents.capacityOf(agent).running)
      if(role!=='工作组'&&!issued.has(o.sessionId)){
        issued.add(o.sessionId)
        for(let i=0;i<3;i++){
          const name=(role==='总经理'?'dept':'crew')+i
          yield {type:'tool-call-delta',index:i,name:'subagent',id:randomUUID(),argumentsDelta:JSON.stringify({
            name,description:name,goal:'独立核对记录',scope:'只读',deliverable:'校验结果',acceptance:'复核 6×7=42'
          })}
        }
        yield {type:'finish',reason:{kind:'tool-calls'}}
      }else{
        if(role==='工作组')await new Promise(r=>setTimeout(r,400))
        else if((s.match(/ · completed/g)||[]).length<3)errors.push([role,s.slice(-540)])
        finished.push(role)
        yield {type:'text-delta',index:0,text:'已复核 42'}
        yield {type:'finish',reason:{kind:'stop'}}
      }
    }
  })
  const preset='wm-company'
  agent=(await ctx.agents.create({sessionId:randomUUID(),setup:async c=>{await ctx.agentPresets.mount(c,preset)},meta:{agentPreset:preset,cwd:process.cwd()},agentOptions:{provider:'lab-stress',model:'deepseek-flash',reasoningEffort:'max'}})).agent
  const signal=AbortSignal.timeout(60000)
  const reply=await ctx.commands.execute(agent,'/workmode lock high low off',[],signal)
  assert.equal(reply.result.kind,'success')
  agent.followup(createUserMessage({content:[{type:'text',text:'三级并发验收'}],source:{kind:'user'}}))
  const timeout=setTimeout(()=>{agent.cancel();console.error('stress timeout')},55000)
  try{await agent.whenIdle()}finally{clearTimeout(timeout)}
  const rows=await ctx.subagents.listDescendants(agent.id,signal)
  console.log('STRESS', {peak,people:rows.length+1,finished:finished.length,errors})
  assert.deepEqual(errors,[])
  assert.equal(rows.filter(r=>r.depth===1).length,3)
  assert.equal(rows.filter(r=>r.depth===2).length,9)
  assert(peak<=8 && peak>=2)
  assert.equal(finished.length,13)
  const tool=agent.ctx.tools.getAll(agent).find(t=>t.name==='subagent')
  await assert.rejects(tool.execute({name:'extra',description:'超额',goal:'核验',scope:'只读',deliverable:'摘要',acceptance:'确认'}, {agent,signal}),/名额/)
  console.log('PASS limit, actual model efforts and rollup')
}
