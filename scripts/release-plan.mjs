import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const pkgPath='web/package.json', lockPath='web/package-lock.json', notesPath='web/src/about/11-release-notes.md';
export function parts(v){
  if(typeof v!=='string'||!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(v))throw Error('Expected numeric version');
  const p=v.split('.').map(Number);if(!p.every(Number.isSafeInteger))throw Error('Version out of range');return p;
}
export function compare(a,b){const x=parts(a),y=parts(b);for(let i=0;i<3;i++)if(x[i]!==y[i])return Math.sign(x[i]-y[i]);return 0;}
export function bump(v,k){const p=parts(v),i=['major','minor','patch'].indexOf(k);if(i<0)throw Error('Invalid bump');p[i]++;for(let j=i+1;j<3;j++)p[j]=0;const next=p.join('.');parts(next);return next;}
export function notesFor(notes,v){parts(v);const lines=notes.split(/\r?\n/),i=lines.findIndex(x=>x.startsWith('## '+v+' '));if(i<0)throw Error('Missing reviewed version notes');let j=lines.findIndex((x,k)=>k>i&&x.startsWith('## '));if(j<0)j=lines.length;const body=lines.slice(i,j).join('\n').trim();if(!body.split('\n').some(x=>x.startsWith('- ')))throw Error('Missing release notes bullets');return body+'\n';}
export function check(s){const v=s.pkg.version;parts(v);if(s.lock.version!==v||s.lock.packages[''].version!==v)throw Error('Manifest/lock version mismatch');notesFor(s.notes,v);return v;}
export function prepare(s,kind,date,title){
  const v=bump(check(s),kind);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!title.trim()||/[\r\n]/.test(title))throw Error('Date and single-line title required');
  const m=s.notes.match(/^## Unreleased[ \t]*\r?\n([\s\S]*?)(?=^## )/m);if(!m||!m[1].split('\n').some(x=>x.startsWith('- ')))throw Error('Add reviewed Unreleased bullets first');
  const n=structuredClone(s);n.pkg.version=v;n.lock.version=v;n.lock.packages[''].version=v;n.notes=n.notes.replace(m[0],'## Unreleased\n\n## '+v+' ('+date+'): '+title+'\n'+m[1]);check(n);return n;
}
export function gate({channel,dry,sha,current,version,expected,enabled,confirm}){
  if(!['preview','stable'].includes(channel)||!['true','false'].includes(dry))throw Error('Invalid channel or dry run');
  if(!/^[0-9a-f]{40}$/.test(sha)||sha!==current)throw Error('Exact current main SHA required');
  parts(version);if(version!==expected)throw Error('Version mismatch');
  if(dry==='false'&&(enabled!=='true'||confirm!=='publish '+channel+' '+version+' '+sha))throw Error('Explicit authorization and opt-in required');
  return dry==='false';
}
function main(){
  const [cmd,...args]=process.argv.slice(2);
  if(cmd==='compare'){console.log(compare(args[0],args[1]));return;}
  const s={pkg:JSON.parse(readFileSync(pkgPath)),lock:JSON.parse(readFileSync(lockPath)),notes:readFileSync(notesPath,'utf8')};
  if(cmd==='check'){console.log(check(s));return;}
  if(cmd==='notes'){process.stdout.write(notesFor(s.notes,check(s)));return;}
  if(cmd==='gate'){const e=process.env;console.log(gate({channel:e.CHANNEL,dry:e.DRY_RUN,sha:e.SOURCE_SHA,current:e.CURRENT_SHA,version:check(s),expected:e.EXPECTED_VERSION,enabled:e.ENABLED,confirm:e.CONFIRM}));return;}
  if(cmd!=='prepare'||args.length<3||args.length>4||args[3]&&args[3]!=='--write')throw Error('Usage: check | notes | compare A B | gate | prepare patch|minor|major YYYY-MM-DD "title" [--write]');
  const n=prepare(s,args[0],args[1],args[2]);console.log(JSON.stringify({from:s.pkg.version,to:n.pkg.version,write:args[3]==='--write'},null,2));
  if(args[3]==='--write'){writeFileSync(pkgPath,JSON.stringify(n.pkg,null,2)+'\n');writeFileSync(lockPath,JSON.stringify(n.lock,null,2)+'\n');writeFileSync(notesPath,n.notes);}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{main();}catch(e){console.error(e.message);process.exitCode=1;}}
