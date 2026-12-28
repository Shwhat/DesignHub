import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {check,prepare,bump,compare,counted,gate,notesFor,numberNotes} from './release-plan.mjs';
const fixture=()=>({pkg:{version:'2.1.0'},lock:{version:'2.1.0',packages:{'':{version:'2.1.0'},'node_modules/external':{version:'1.0.0'}}},notes:'# Notes\n\n## Fix\n\n- Fix issue\n\n## 2.1.0 (2026-11-17): Prior\n\n- Old change\n'});
test('version preparation changes only the version',()=>{const s=fixture(),n=prepare(s,'minor');assert.equal(check(s),'2.1.0');assert.equal(check(n),'2.2.0');assert.throws(()=>prepare(s,'patch'));assert.equal(bump('2.1.0','minor'),'2.2.0');assert.equal(compare('2.1.1','2.1.0'),1);assert.deepEqual(n.lock.packages['node_modules/external'],s.lock.packages['node_modules/external']);assert.equal(n.notes,s.notes);assert.throws(()=>prepare({...s,notes:'# Notes\n\n## 2.1.0 (2026-11-17): Prior\n\n- Old change\n'},'minor'),/section/);});
test('published notes cover the updates of the same MAJOR.MINOR',()=>{const notes='# Notes\n\n## 2.2.1 (2026-12-17)\n\n- B\n\n## 2.2.0 (2026-12-16): A\n\n- A\n\n## 2.1.0 (2026-11-17): Prior\n\n- Old\n';assert.match(notesFor(notes,'2.2.0'),/- B[^]*- A/);assert.doesNotMatch(notesFor(notes,'2.2.0'),/Old/);});
test('a typed number or a misplaced section is refused',()=>{const s=fixture();assert.throws(()=>check({...s,notes:s.notes.replace('## Fix','## 2.1 (2026-12-01): Fix')}),/Do not type/);assert.throws(()=>check({...s,notes:s.notes+'\n## Late\n\n- Late\n'}),/above/);});
test('reject version drift',()=>{const s=fixture();s.lock.version='2.0.0';assert.throws(()=>check(s));});
test('a typed last number is refused',()=>{const s=fixture();s.pkg.version=s.lock.version=s.lock.packages[''].version='2.1.3';assert.throws(()=>check(s),/counted/);});
test('each merge counts once and a bigger step starts again',()=>{
  const dir=mkdtempSync(join(tmpdir(),'designhub-version-'));
  try{
    const git=(...a)=>execFileSync('git',['-c','user.name=t','-c','user.email=t@example.invalid','-c','commit.gpgsign=false',...a],{cwd:dir,stdio:'pipe'});
    const set=(v,name)=>{writeFileSync(join(dir,'web/package.json'),JSON.stringify({name,version:v},null,2)+'\n');git('add','-A');git('commit','-qm',v+name);};
    const merge=change=>{git('checkout','-qb','work');change();git('commit','-q','--allow-empty','-m','more');git('checkout','-q','main');git('merge','-q','--no-ff','-m','merge','work');git('branch','-qD','work');};
    mkdirSync(join(dir,'web'));git('init','-q','-b','main');set('2.1.0','x');assert.equal(counted('2.1.0',dir),'2.1.0');
    merge(()=>{});assert.equal(counted('2.1.0',dir),'2.1.1');
    merge(()=>set('2.1.0','y'));assert.equal(counted('2.1.0',dir),'2.1.2');
    merge(()=>set('2.2.0','y'));assert.equal(counted('2.2.0',dir),'2.2.0');
    git('clone','-q','--depth','1','file://'+dir,join(dir,'shallow'));assert.throws(()=>counted('2.2.0',join(dir,'shallow')),/full history/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('every merge has one release notes section',()=>{
  const dir=mkdtempSync(join(tmpdir(),'designhub-notes-'));
  try{
    const git=(...a)=>execFileSync('git',['-c','user.name=t','-c','user.email=t@example.invalid','-c','commit.gpgsign=false',...a],{cwd:dir,stdio:'pipe'});
    const file=join(dir,'web/src/about/11-release-notes.md'),read=()=>readFileSync(file,'utf8');
    const add=title=>writeFileSync(file,read().replace('\n## ',`\n## ${title}\n\n- New.\n\n## `));
    const version=v=>writeFileSync(join(dir,'web/package.json'),JSON.stringify({version:v},null,2)+'\n');
    const merge=change=>{git('checkout','-qb','work');change();git('add','-A');git('commit','-q','--allow-empty','-m','work');git('commit','-q','--allow-empty','-m','more');git('checkout','-q','main');git('merge','-q','--no-ff','-m','merge','work');git('branch','-qD','work');};
    mkdirSync(join(dir,'web/src/about'),{recursive:true});git('init','-q','-b','main');version('2.1.0');writeFileSync(file,'# Notes\n\n## 2.1.0 (2026-11-17): Start\n\n- First.\n');git('add','-A');git('commit','-qm','start');
    merge(()=>add('Search (faster)'));merge(()=>{});merge(()=>{add('Bigger step');version('2.2.0');});merge(()=>{add('Second topic');add('First topic');});add('Not merged');
    const result=numberNotes(read(),dir);
    assert.deepEqual([...result.matchAll(/^## (.+)$/gm)].map(m=>m[1].replace(/\(20\d\d-\d\d-\d\d\)/,'(date)')),['Not merged','2.2.1 (date)','2.2.0 (date): Bigger step','2.1.2 (date)','2.1.1 (date): Search (faster)','2.1.0 (date): Start']);
    assert.equal(result.split('- New.').length,6);assert.match(result,/\)\n\n### First topic\n\n- New\.\n\n### Second topic\n\n- New\.\n\n## 2\.2\.0/);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
test('explicit gate fails closed',()=>{const sha='a'.repeat(40),c={channel:'stable',dry:'true',sha,current:sha,version:'2.1.0',expected:'2.1.0',enabled:'',confirm:''};assert.equal(gate(c),false);assert.throws(()=>gate({...c,dry:'false'}));assert.throws(()=>gate({...c,dry:'false',enabled:'true'}));assert.equal(gate({...c,dry:'false',enabled:'true',confirm:'publish stable 2.1.0 '+sha}),true);assert.throws(()=>gate({...c,current:'b'.repeat(40)}));assert.throws(()=>gate({...c,expected:'2.2.0'}));});
test('routine CI cannot publish and release is manual and dry by default',()=>{const read=n=>readFileSync(new URL('../.github/workflows/'+n,import.meta.url),'utf8');assert.doesNotMatch(read('docker.yml'),/packages: write|push: true|docker\/login-action/);const w=read('release.yml');assert.match(w,/on:\s*\n  workflow_dispatch:/);assert.doesNotMatch(w,/^  (push|pull_request|schedule|release|workflow_call):/m);assert.match(w,/dry_run:\s*\n\s*type: boolean\s*\n\s*default: true/);assert.match(w,/publish:\s*\n\s*if: inputs\.dry_run == false/);});
