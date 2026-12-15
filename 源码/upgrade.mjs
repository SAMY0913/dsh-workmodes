import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {createHash} from 'node:crypto'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
const home=path.resolve(process.env.DSH_HOME||path.join(os.homedir(),'.dsh'))
const profile=path.join(home,'profiles','desktop')
const source=path.dirname(fileURLToPath(import.meta.url))
const dest=path.join(profile,'plugins','dsh-workmodes')
const manifest=path.join(profile,'package.json')
const read=f=>JSON.parse(fs.readFileSync(f,'utf8'))
const info=read(manifest)
const req=createRequire(manifest)
const file=f=>path.join(dest,f)
if(info.name!=='dsh-profile-desktop'||info.dependencies?.['dsh-workmodes']!=='link:./plugins/dsh-workmodes'||
 fs.realpathSync(dest)!==dest||fs.realpathSync(req.resolve('dsh-workmodes/package.json'))!==file('package.json'))throw Error('仅支持原版鲸队本地安装。')
const version=read(file('package.json')).version
if(version==='1.2.0'){console.log('已安装 1.2.0，未覆盖。');process.exit(0)}
if(!['1.0.0','1.1.0'].includes(version))throw Error('仅支持从 1.0.0 或 1.1.0 升级。')
const old={
 'client.js':'cc70c8cf4a1557ac57b47b571bd98582498adf91fb9d4fbcf671ceca9a110ee3',
 'cordis.patch.yml':'aa93a2504d90e73fe44756a341a86e81d8f11d834a62f54bb2da8d116d207b95',
 'DSH-LICENSE':'ebb4f09972aee8608be255debaf78451a68e95c290f55c240dec2ecfa16ea6be',
 'index.js':'cf641a794d4a9b067dc3e72f109354cfce063c9b3c1e0a4ed716472aa2ca1a94',
 'package.json':'007a01d3f37ba39753ea4db231e684d3f2bb2dbde70858bd6d118f2a800cabf3',
 'policy.js':'b8a24d088f5df096bcbfac572e8ff20da561ba09e0b2ebcde288e84cedc8ee6c',
 'README.md':'42bcb1161e4b70c41d75753b5393a260897dc6a278a7cdc0fbb85ddf8d8cd7a7'
}
if(version==='1.1.0')Object.assign(old,{
 'client.js':'9a86ff67391e15da7bde2a3bf1e47dfd9f4f959054a3f3e329d01bd6390d3015',
 'index.js':'927b78f0101d85f5c45abaf6be744905af4c6485daee0c57df6969e015acb227',
 'package.json':'b72474a5130f671c97977c18c0feb67e0f81018ec23b8b4757dae0770fa5130e',
 'policy.js':'9731963de02799c43c02a499c16321cb3ce42734d46da5116eae000a547c4152',
 'README.md':'91802f72a69829c2b118812e2799828d7013413912386e5ca84a20296bd4e3a2',
 'roster.js':'b335c575819f9f27c98a9f0142024df556085e5eaaade8c1bb6b594c1db6257f'
})
const hash=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex')
function unchanged(f){
 if(old[f]?(fs.lstatSync(file(f)).isSymbolicLink()||hash(file(f))!==old[f]):fs.existsSync(file(f)))throw Error('已有本地改动，停止覆盖 '+f)
}
for(const f of [...Object.keys(old),'roster.js'])unchanged(f)
const backup=path.join(home,'workmodes-backups','v'+version+'-'+Date.now())
fs.mkdirSync(backup,{recursive:true})
for(const f of Object.keys(old))fs.copyFileSync(file(f),path.join(backup,f),fs.constants.COPYFILE_EXCL)
const order=['roster.js','index.js','policy.js','client.js','README.md','package.json'].filter(f=>old[f]!==hash(path.join(source,f)))
const staged=new Map(),done=[]
try{
 for(const f of order){
  const tmp=file('.'+f+'.'+process.pid+'.stage')
  fs.copyFileSync(path.join(source,f),tmp,fs.constants.COPYFILE_EXCL)
  staged.set(f,tmp)
 }
 for(const [f,tmp] of staged){
   unchanged(f)
   fs.renameSync(tmp,file(f))
   done.push(f)
 }
 for(const entry of ['dsh-workmodes','dsh-workmodes/policy'])await import(pathToFileURL(req.resolve(entry)))
 for(const f of order)if(hash(file(f))!==hash(path.join(source,f)))throw Error('复制校验失败 '+f)
 console.log('鲸队已升级至 1.2.0。原版备份',backup)
}catch(error){
 for(const f of done.reverse())if(hash(file(f))===hash(path.join(source,f))){
   if(old[f])fs.copyFileSync(path.join(backup,f),file(f))
   else fs.renameSync(file(f),path.join(backup,'unused-'+f))
 }
 throw error
}finally{
 for(const tmp of staged.values())if(fs.existsSync(tmp))fs.unlinkSync(tmp)
}
