// Who wears what in the street, counted from the game's own tables. Run: node --experimental-transform-types --import ./hook.mjs census.mjs with GAME=<checkout of main>
import { readFileSync } from 'node:fs';
const R=(process.env.GAME ?? process.cwd())+'/src/sim/';
const { dressFor, STYLES } = await import(R+'people/outfits.ts');
const { generatedFor } = await import(R+'people/generatedBody.ts');
const src=readFileSync(R+'oamaruTraffic.ts','utf8'), ter=readFileSync(R+'terrain.ts','utf8');
const P=[]; const add=(style,v,x,z,where,g)=>P.push({...dressFor(style,v),v,x,z,where,g});
const from=src.indexOf('const conversationClusters');
const ct=src.slice(from,src.indexOf('conversationClusters.forEach',from));
ct.split(/\n    \{\n/).slice(1).forEach((b,ci)=>{
  const cx=+b.match(/cx: (-?[\d.]+)/)[1], cz=+b.match(/cz: (-?[\d.]+)/)[1];
  [...b.matchAll(/dx: (-?[\d.]+), dz: (-?[\d.]+), yaw: [^,]+, style: '(\w+)'/g)].forEach((m,mi)=>add(m[3],ci*7+mi,cx+ +m[1],cz+ +m[2],'group','g'+ci));
});
const wt=src.slice(src.indexOf('const sidewalkWalkRoutes'),src.indexOf('sidewalkWalkRoutes.forEach'));
[...wt.matchAll(/x1: (-?[\d.]+), z1: (-?[\d.]+), x2: (-?[\d.]+), z2: (-?[\d.]+), style: '(\w+)'/g)].forEach((m,i)=>add(m[5],i+2,(+m[1]+ +m[3])/2,(+m[2]+ +m[4])/2,'walker','w'+i));
const cs=['gentleman','lady','worker','lady','newsboy','farmer','schoolgirl'];
[...ter.matchAll(/\{ id: '([\w-]+)', x: (-?[\d.]+), z: (-?[\d.]+), yaw.*spectatorCount: (\d+)/g)].forEach((m,idx)=>{ for(let s=0;s<+m[4]+3;s++) add(s===0&&idx%3===0?'constable':cs[(idx+s)%7],idx*3+s,+m[2],+m[3],'barrier','b'+idx); });
add('constable',1,-96.2,-117,'post','p');add('worker',3,-112,-103,'post','p');add('farmer',1,31,-10,'post','p');add('lady',5,31,-10,'post','p');
add('gentleman',11,-14,30,'post','band');add('worker',12,-14,30,'post','band');add('schoolboy',13,-14,30,'post','band');add('constable',4,-48,-9.6,'post','p');add('gentleman',2,0,0,'post','p');
export { P, generatedFor };
export const child=p=>['newsboy','schoolboy','schoolgirl'].includes(p.style);
export const thames=p=>p.x<-90&&p.x>-120;
export const harbour=p=>Math.abs(p.z)<14&&p.x>-118;
if (process.argv[1].endsWith('census.mjs')) {
const A=P.filter(p=>!child(p)); console.log('all',P.length,'grown',A.length,'covered',A.filter(generatedFor).length,'children',P.length-A.length);
console.log('thames grown',A.filter(thames).length,'cov',A.filter(p=>thames(p)&&generatedFor(p)).length,'harbour',A.filter(harbour).length,A.filter(p=>harbour(p)&&generatedFor(p)).length);
const T={}; for(const p of A){const legs=p.legs; const k=[legs==='skirt'?'W':'M',p.top,p.apron?'apron':''].join(' '); (T[k]??={n:0,th:0,ha:0,cov:0,hats:{},styles:{},faces:{}}); const t=T[k]; t.n++; t.th+=thames(p); t.ha+=harbour(p); t.cov+=!!generatedFor(p); t.hats[p.hat]=(t.hats[p.hat]??0)+1; t.styles[p.style]=(t.styles[p.style]??0)+1; t.faces[p.face]=(t.faces[p.face]??0)+1;}
for(const [k,t] of Object.entries(T).sort((a,b)=>b[1].n-a[1].n)) console.log(k.padEnd(20),t.n,'Th',t.th,'Ha',t.ha,'now',t.cov,JSON.stringify(t.hats),JSON.stringify(t.styles),JSON.stringify(t.faces));
}
