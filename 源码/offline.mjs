import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
// Add one local link without asking pnpm to reinstall other desktop plugins.
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'
const source=path.dirname(fileURLToPath(import.meta.url))
const archive=path.resolve(source,'..','安装包','zod-3.25.76.tgz')
if(createHash('sha256').update(fs.readFileSync(archive)).digest('hex')!=='df616255d3a00283ff7e416458cccf3d286fc62514095abfa2177b6f3cc3eefa')throw Error('Zod archive checksum mismatch')
if(process.argv.includes('--deps-only')){
 const deps=path.join(source,'node_modules')
 if(fs.existsSync(path.join(deps,'zod')))throw Error('Local source dependencies already present')
 fs.mkdirSync(deps,{recursive:true})
 execFileSync('tar',['-xzf',archive,'-C',deps])
 process.exit(0)
}
const home=path.resolve(process.env.DSH_HOME||path.join(os.homedir(),'.dsh'))
const profile=path.join(home,'profiles','desktop')
const name='dsh-workmodes'
const dest=path.join(profile,'plugins',name)
const link=path.join(profile,'node_modules',name)
const manifest=path.join(profile,'package.json')
const read=file=>fs.readFileSync(file,'utf8')
const before=read(manifest),data=JSON.parse(before)
if(data.name!=='dsh-profile-desktop'||!Array.isArray(data.dsh.profile.bundles))throw Error('Unrecognized profile')
if(data.dependencies[name]||data.dsh.profile.bundles.includes(name)||fs.existsSync(dest)||fs.existsSync(link)){
  await import('./upgrade.mjs')
  process.exit(0)
}
const files=JSON.parse(read(path.join(source,'package.json'))).files
const changes=new Map()
for(const rel of ['pnpm-lock.yaml','node_modules/.pnpm/lock.yaml']){
 const file=path.join(profile,rel)
 if(!fs.existsSync(file))continue
 const old=read(file)
 if(old.includes('dsh-workmodes:')||!old.includes('    dependencies:'))throw Error('Unexpected lock format')
 const nl=old.includes('\r\n')?'\r\n':'\n'
 const updated=old.replace(/^    dependencies:\r?$/m,['    dependencies:','      dsh-workmodes:','        specifier: link:./plugins/dsh-workmodes','        version: link:plugins/dsh-workmodes'].join(nl)+(nl==='\r\n'?'\r':''))
 if(updated===old)throw Error('Missing importer')
 changes.set(file,[old,updated])
}
data.dependencies[name]='link:./plugins/dsh-workmodes'
data.dsh.profile.bundles.push(name)
changes.set(manifest,[before,JSON.stringify(data,null,2)+'\n'])
const backup=path.join(home,'workmodes-backups',new Date().toISOString().replace(/[:.]/g,'-'))
fs.mkdirSync(backup,{recursive:true})
for(const [file,[old]] of changes)fs.writeFileSync(path.join(backup,path.basename(file)),old,{flag:'wx'})
console.log('Backup',backup)
fs.mkdirSync(dest,{recursive:true})
for(const file of ['package.json',...files])fs.copyFileSync(path.join(source,file),path.join(dest,file),fs.constants.COPYFILE_EXCL)
const privateDeps=path.join(dest,'node_modules')
fs.mkdirSync(privateDeps,{recursive:true})
execFileSync('tar',['-xzf',archive,'-C',privateDeps])
fs.symlinkSync(dest,link,process.platform==='win32'?'junction':'dir')
const req=createRequire(manifest)
for(const entry of [name,name+'/policy'])await import(pathToFileURL(req.resolve(entry)))
for(const entry of [name+'/client',name+'/cordis.patch.yml'])req.resolve(entry)
const atomic=(file,content)=>{
 const tmp=file+'.workmodes-'+process.pid
 fs.writeFileSync(tmp,content,{flag:'wx'})
 fs.renameSync(tmp,file)
}
const written=[]
try {
 for(const [file,[old,updated]] of changes) {
   if(read(file)!==old)throw Error('Concurrent profile edit, stopped')
   atomic(file,updated)
   written.push(file)
 }
} catch(e){
 for(const file of written.reverse()){
   const [old,updated]=changes.get(file)
   if(read(file)===updated)atomic(file,old)
 }
 throw e
}
console.log('Installed',dest)
