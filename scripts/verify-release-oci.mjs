import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const [file,sha,version]=process.argv.slice(2);
if(!file||!/^[0-9a-f]{40}$/.test(sha)||!version)throw Error('Archive, revision and version required');
function read(name){for(const p of [name,'./'+name]){try{return execFileSync('tar',['-xOf',file,p],{maxBuffer:8*1024*1024,stdio:['ignore','pipe','ignore']});}catch{}}throw Error('Missing OCI metadata '+name);}
function blob(d){if(!/^sha256:[0-9a-f]{64}$/.test(d.digest))throw Error('Bad digest');const b=read('blobs/sha256/'+d.digest.slice(7));if(createHash('sha256').update(b).digest('hex')!==d.digest.slice(7))throw Error('Metadata checksum mismatch');return JSON.parse(b);}
const platforms=new Set();
function walk(d,depth=0){if(depth>4)throw Error('Nested index limit');const m=blob(d);if(m.manifests){for(const c of m.manifests)walk(c,depth+1);return;}const c=blob(m.config),p=c.os+'/'+c.architecture;if(!['linux/amd64','linux/arm64'].includes(p)||platforms.has(p))throw Error('Unexpected platform '+p);const l=c.config?.Labels;if(l?.['org.opencontainers.image.revision']!==sha||l?.['org.opencontainers.image.version']!==version)throw Error('Source/version mismatch');platforms.add(p);}
for(const d of JSON.parse(read('index.json')).manifests)walk(d);if(platforms.size!==2)throw Error('Missing platform');console.log([...platforms]);
