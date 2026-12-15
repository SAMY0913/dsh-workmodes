// Rebuild with the installed DSH standard preset as a reference for supported rows.
import fs from 'node:fs'
const source=fs.readFileSync(process.argv[2],'utf8').replaceAll('\r','')
const rows=source.split('        plugins:\n')[1].split(/(?=^          - id: )/m)
const keep=['agent-instructions','time-context','tool-bash','tool-pwsh','tool-fs','tool-fs-search','tool-jobs','skill-filesystem','tool-skill','command-goal','tool-goal','planning','compaction','tool-ask-user','tool-todo','tool-web','present','tool-document']
const selected=rows.filter(s=>keep.includes(s.trimStart().split('\n')[0].slice(6)))
if(selected.length!==keep.length)throw Error('Unexpected standard preset layout')
const shared=selected.join('').split('\n').filter(l=>!/^\s*#/.test(l)).join('\n').trimEnd()
let out='- insert:\n    - id: workmodes-host\n      name: dsh-workmodes\n'
for (const [i,[id,title,description]] of [
 ['solo','个人模式','独立完成任务并自检，不派出子代理。'],
 ['team','团队模式','负责人协调多个执行者，分工并行，统一验收。'],
 ['company','公司模式','总经理规划和审批，部门负责人拆解任务，工作组执行并自检。']
].entries()) out+=`    - id: preset-wm-${id}
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: wm-${id}
        name: ${title}
        description: ${description}
        order: ${21+i}
        plugins:
          - id: persona
            name: '@deepseek-ai/dsh-persona'
            config:
              prefix: 你是 DSH 工作助手。根据当前工作模式与层级履行职责，遵守用户权限和工作区约束。
${shared}
          - id: tool-subagent-control
            name: '@deepseek-ai/dsh-tool-subagent-control'
            config:
              interrupt: false
          - id: workmodes-policy
            name: dsh-workmodes/policy
            config:
              mode: ${id}
`
fs.writeFileSync(new URL('cordis.patch.yml',import.meta.url),out)
