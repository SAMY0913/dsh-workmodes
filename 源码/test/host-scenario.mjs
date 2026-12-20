import {randomUUID} from 'node:crypto'
import { LlmAdapter,createUserMessage } from '@deepseek-ai/dsh-llm'
import assert from 'node:assert/strict'
const trace=[]
const args={name:'dev',description:'开发部',goal:'复核 6×7',scope:'只读',deliverable:'整数',acceptance:'使用乘法复算'}
class Local extends LlmAdapter{
 async resolveModel(provider,id){return {provider,id,name:id,reasoning:{efforts:['low','high','max'].map(id=>({id,name:id}))}}}
 async *stream(o){
   const s=JSON.stringify(o.messages)
   const role=[...s.matchAll(/你的身份是(总经理|部门负责人|工作组|个人执行者|团队负责人|执行成员)/g)].at(-1)?.[1]
   const effort=o.reasoningEffort
   console.log('MODEL',role,effort)
   const call=['总经理','部门负责人','团队负责人'].includes(role)&&!trace.some(x=>x.role===role)
   trace.push({role,effort,received:s.includes('completed') && s.includes('完成 42')})
   if(call)yield {type:'tool-call-delta',index:0,name:role==='部门负责人'?'assign_workgroups':'subagent',id:randomUUID(),argumentsDelta:JSON.stringify(role==='部门负责人'?{jobs:[{...args,name:'calc',description:'复算组',writes:[]}],singleReason:'单项算式'}:args)}
   else yield {type:'text-delta',index:0,text:'完成 42'}
   yield {type:'finish',reason:{kind:call?'tool-calls':'stop'}}
 }
}
export async function run(ctx){
 ctx.llm.registerAdapter(['lab'],new Local())
 ctx.on('agent/error',({error})=>console.log('AGENT ERROR',error?.stack??error))
 const {agent}=await ctx.agents.create({sessionId:randomUUID(),setup:async c=>{await ctx.agentPresets.mount(c,'wm-company')},meta:{agentPreset:'wm-company',cwd:process.cwd()},agentOptions:{provider:'lab',model:'deepseek-flash',reasoningEffort:'max'}})
 const signal=AbortSignal.timeout(18000)
 const command=async line=>(await ctx.commands.execute(agent,'/workmode '+line,[],signal)).result
 console.log(await command('团队'),await command('公司'))
 assert.equal((await command('lock low high low')).kind,'success')
 assert.equal((await command('lock high high high')).kind,'error')
 assert.match((await command('')).text,/总经理 low/)
 agent.followup(createUserMessage({content:[{type:'text',text:'测试派单'}],source:{kind:'user'}}))
 for(let i=0;i<120;i++){await agent.whenIdle();await new Promise(r=>setTimeout(r,45));if(!ctx.subagents.capacityOf(agent).running && agent.status==='idle')break}
 console.log('ACTUAL',trace)
 console.log('TREE',await ctx.subagents.listDescendants(agent.id,signal))
 console.log('end',agent.model.current())
 assert.deepEqual(trace.map(x=>x.role),['总经理','部门负责人','工作组','部门负责人','总经理'])
 assert(trace[3].received && trace[4].received)
 for(const [mode,order] of [['team',['团队负责人','执行成员','团队负责人']],['solo',['个人执行者']]]){
   const start=trace.length
   assert.equal((await command(mode)).kind,'success')
   agent.followup(createUserMessage({content:[{type:'text',text:'新任务'}],source:{kind:'user'}}))
   await agent.whenIdle()
   assert.deepEqual(trace.slice(start).map(x=>x.role),order)
 }
 for(const {role,effort} of trace)assert.equal(effort,['部门负责人','执行成员'].includes(role)?'high':'low')
 const {agent:standard}=await ctx.agents.create({sessionId:randomUUID(),setup:async c=>{await ctx.agentPresets.mount(c,'standard')},meta:{agentPreset:'standard',cwd:process.cwd()},agentOptions:{provider:'lab',model:'deepseek-flash',reasoningEffort:'low'}})
 assert.equal(await ctx.commands.execute(standard,'/workmode company',[],signal),undefined)
 assert(standard.ctx.tools.getAll(standard).some(x=>x.name==='subagent_fork'))
 standard.followup(createUserMessage({content:[{type:'text',text:'baseline'}],source:{kind:'user'}}))
 await standard.whenIdle()
 assert.equal(trace.at(-1).role,undefined)
 assert.equal(trace.at(-1).effort,'low')
 assert.equal(ctx.agentPresets.defaultId,'standard')
 const {exercise}=await import('./stress.mjs')
 await exercise(ctx,4,[2,2,2,2],2)
 await exercise(ctx,3,[3,3,3])
 await exercise(ctx,4,[3,2,1,2])
 await (await import('./supervisor.mjs')).inspect(ctx)
 await (await import('./capacity.mjs')).capacity(ctx)
 console.log('INTEGRATION PASS: verified isolated standard preset, root and both child depths, effort, delivery, team and solo switches')
}
