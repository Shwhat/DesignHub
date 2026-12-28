import { execFileSync } from 'node:child_process';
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
const series=v=>parts(v).slice(0,2).join('.');
const sectionsOf=notes=>notes.replace(/\r\n/g,'\n').split(/^(?=## )/m);
const typed=section=>section.match(/^## (\d+\.\d+\.\d+) \(/)?.[1];
// A pull request adds "## Short title" at the top. Release builds add the number and date.
export function checkNotes(notes){
  const [,...sections]=sectionsOf(notes),first=sections.findIndex(typed);
  if(first<0||sections.slice(first).some(x=>!typed(x)))throw Error('Release notes sections without a number must stand above every section with one');
  if(sections.slice(0,first).some(x=>/^## \d/.test(x)))throw Error('Do not type a number in the release notes; the build adds it');
  const titles=sections.map(x=>x.split('\n')[0]);if(new Set(titles).size!==titles.length)throw Error('Two release notes sections have the same title');
  if(!sections[0].split('\n').some(x=>x.startsWith('- ')))throw Error('Missing release notes bullets');
}
// Everything released under the MAJOR.MINOR of v, from notes that numberNotes has completed.
export function notesFor(notes,v){const own=sectionsOf(notes).filter(x=>typed(x)&&series(typed(x))===series(v));if(!own.length)throw Error('Missing reviewed version notes');return own.join('').trim()+'\n';}
export function check(s){const v=s.pkg.version;if(parts(v)[2]!==0)throw Error('Commit MAJOR.MINOR.0; the last number is counted');if(s.lock.version!==v||s.lock.packages[''].version!==v)throw Error('Manifest/lock version mismatch');checkNotes(s.notes);return v;}
// The last number counts the merges on main since MAJOR.MINOR.0 was committed, so every merge has its own version.
const gitIn=cwd=>(...a)=>{
  const git=(...b)=>execFileSync('git',b,{cwd,encoding:'utf8',env:{...process.env,TZ:'UTC'}}).trim();
  if(git('rev-parse','--is-shallow-repository')==='true')throw Error('The version needs the full history. Check out with fetch-depth: 0.');
  return git(...a);
};
const stepLog=['log','--first-parent','-m','--format=%H','-G^ *"version":'];
export function counted(base,cwd=process.cwd()){
  const git=gitIn(cwd),start=git(...stepLog,'-1','--',pkgPath);
  if(!start)throw Error('The version is not committed yet');
  return series(base)+'.'+git('rev-list','--first-parent','--count',start+'..HEAD');
}
// Gives each new section the number and date of the merge that brought it, and adds a short one for merges without any.
// A merge that brought several gets one section, with each title as a smaller heading in it.
export function numberNotes(notes,cwd=process.cwd()){
  checkNotes(notes);
  const git=gitIn(cwd),[top,...sections]=sectionsOf(notes),first=sections.findIndex(typed),newest=typed(sections[first]);
  const steps=new Set(git(...stepLog,'--',pkgPath).split('\n')),updates=new Map(),brought=new Map();let waiting=[];
  for(const line of git('log','--first-parent','--date=format-local:%Y-%m-%d','--format=%H %cd').split('\n')){
    waiting.push(line.split(' '));const commit=waiting.at(-1)[0];if(!steps.has(commit))continue;
    const base=JSON.parse(git('show',commit+':'+pkgPath)).version;
    waiting.forEach(([c,date],k)=>{const v=series(base)+'.'+(waiting.length-1-k);if(compare(v,newest)>0)updates.set(c,{v,date});});
    waiting=[];if(compare(base,newest)<=0)break;
  }
  let out=top;
  for(const section of sections.slice(0,first)){
    const title=section.split('\n')[0].slice(3).trim(),pattern='^## '+title.replace(/[\][\\.*^$+?(){}|]/g,'\\$&')+'$';
    // The first merge that has the heading. The number in the file name may have been different then.
    const commit=git('log','--first-parent','-m','--format=%H','-E','-G'+pattern,'--',':(glob)'+notesPath.replace(/\d+-(?=[^/]*$)/,'*')).split('\n').filter(c=>updates.has(c)).at(-1);
    if(commit)brought.set(commit,[...(brought.get(commit)??[]),title+'\n'+section.slice(section.indexOf('\n')+1)]);else out+=section;
  }
  for(const [commit,{v,date}] of updates){
    const topics=brought.get(commit)??[];
    out+='## '+v+' ('+date+')'+(topics.length===1?': '+topics[0]:'\n\n'+(topics.map(x=>'### '+x).join('')||'- Behind the scenes only. Nothing changes for you.\n\n'));
  }
  return out+sections.slice(first).join('');
}
export function prepare(s,kind){
  if(!['minor','major'].includes(kind))throw Error('Choose minor or major; the last number is counted');
  const v=bump(check(s),kind);if(typed(sectionsOf(s.notes)[1]))throw Error('Add a release notes section for this step first');
  const n=structuredClone(s);n.pkg.version=v;n.lock.version=v;n.lock.packages[''].version=v;check(n);return n;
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
  if(cmd==='check'){console.log(counted(check(s)));return;}
  if(cmd==='number-notes'){check(s);writeFileSync(notesPath,numberNotes(s.notes));return;}
  if(cmd==='notes'){process.stdout.write(notesFor(numberNotes(s.notes),check(s)));return;}
  if(cmd==='gate'){const e=process.env;console.log(gate({channel:e.CHANNEL,dry:e.DRY_RUN,sha:e.SOURCE_SHA,current:e.CURRENT_SHA,version:counted(check(s)),expected:e.EXPECTED_VERSION,enabled:e.ENABLED,confirm:e.CONFIRM}));return;}
  if(cmd!=='prepare'||args.length>2||args[1]&&args[1]!=='--write')throw Error('Usage: check | notes | number-notes | compare A B | gate | prepare minor|major [--write]');
  const n=prepare(s,args[0]);console.log(JSON.stringify({from:s.pkg.version,to:n.pkg.version,write:args[1]==='--write'},null,2));
  if(args[1]==='--write'){writeFileSync(pkgPath,JSON.stringify(n.pkg,null,2)+'\n');writeFileSync(lockPath,JSON.stringify(n.lock,null,2)+'\n');}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{main();}catch(e){console.error(e.message);process.exitCode=1;}}
