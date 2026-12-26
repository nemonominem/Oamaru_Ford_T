// Trial of 26 Dec, not game code: body, head and hat put together from different sources. Needs a copy of main with buildHat() added to figure.ts (see README.md).
import { readFileSync, writeFileSync } from 'node:fs';
const R=process.env.TRIAL+'/';
const { makeBody } = await import(R+'tools/assets/streetBodies/makeBody.ts');
const { fitted, BODY_PARTS } = await import(R+'src/sim/people/generatedBody.ts');
const { buildHat, buildFigure } = await import(R+'src/sim/people/figure.ts');
const { dressFor } = await import(R+'src/sim/people/outfits.ts');
const { BONE, BUILDS, jointsOf } = await import(R+'src/sim/people/builds.ts');
function src(file){const b=readFileSync(file);const n=b.readUInt32LE(12);const g=JSON.parse(b.subarray(20,20+n));const bin=b.subarray(28+n);const K={5126:Float32Array,5123:Uint16Array,5125:Uint32Array};
 const q=i=>{const a=g.accessors[i];const at=(g.bufferViews[a.bufferView].byteOffset??0)+(a.byteOffset??0);const k=K[a.componentType];const l=a.count*{SCALAR:1,VEC3:3}[a.type]*k.BYTES_PER_ELEMENT;return new k(new Uint8Array(bin.subarray(at,at+l)).buffer)};
 const p=g.meshes[0].primitives[0];return{positions:q(p.attributes.POSITION),colors:q(p.attributes.COLOR_0),indices:Uint32Array.from(q(p.indices))}}
const M={};for(const id of ['gentleman','worker','townswoman']){const k=`street-${id}-1914`;const s=JSON.parse(readFileSync(R+`tools/assets/specs/${k}.json`));M[id]=makeBody(src(R+s.source.path),s.streetBody);}
const P=n=>BODY_PARTS.indexOf(n);
// split a body: head = skin/hair/hat/band whose weight is mostly on head bone
const isHead=(m,i)=>{let w=0;for(let k=0;k<4;k++)if(m.skinIndices[i*4+k]===BONE.head)w+=m.skinWeights[i*4+k];return w>0.5&&[P('skin'),P('hair'),P('hat'),P('band'),P('asMade')].includes(m.parts[i])};
const isHat=(m,i)=>[P('hat'),P('band')].includes(m.parts[i]);
const pick=(m,f,keep)=>{const out=[];for(let t=0;t<m.indices.length;t+=3){const v=[...m.indices.subarray?m.indices.subarray(t,t+3):m.indices.slice(t,t+3)];if(keep(v))out.push(...v);}return{p:f.positions,n:f.normals,c:f.colors,idx:out}};
const all=[];
function person(bodyId,headId,dress,x,ownHat){
  const b=M[bodyId],h=M[headId];const g={gentleman:'street-gentleman-1914',worker:'street-worker-1914',townswoman:'street-townswoman-1914'};
  const fb=fitted(b,g[bodyId],dress),fh=fitted(h,g[headId],dress);
  const parts=[pick(b,fb,v=>!v.every(i=>isHead(b,i))),pick(h,fh,v=>v.every(i=>isHead(h,i))&&(ownHat||!v.every(i=>isHat(h,i))))];
  if(!ownHat&&dress.hat!=='none'){const t=buildHat(dress,0.003,0.002);parts.push({p:t.positions,n:t.normals,c:t.colors,idx:[...t.indices]});}
  let miss=0;
  for(const q of parts){const o=all.length;all.push({p:[...q.p].map((v,i)=>i%3===0?v+x:v),n:[...q.n],c:[...q.c],idx:q.idx});}
}
const man=(o)=>({...dressFor('gentleman',0),build:'man',prop:'none',...o});
const w=(o)=>({...dressFor('lady',1),build:'woman',prop:'none',...o});
let x=0;const S=0.95;
person('gentleman','gentleman',man({top:'sackCoat',hat:'bowler'}),S*x++,true);
person('gentleman','worker',man({cloth:'fawn',hat:'boater',hatCloth:'straw'}),S*x++);
person('gentleman','worker',man({cloth:'steel',hat:'homburg',hatCloth:'feltGrey'}),S*x++);
person('worker','gentleman',man({style:'worker',cloth:'umber',lower:'moleskin',trim:'shirtBlue',hat:'slouch',hatCloth:'felt'}),S*x++);
person('worker','worker',man({style:'worker',cloth:'olive',lower:'umber',trim:'shirtStripe',hat:'flatCap',hatCloth:'brown'}),S*x++);
person('townswoman','townswoman',w({hat:'wideStraw',hatCloth:'straw'}),S*x++);
person('townswoman','townswoman',w({cloth:'skirtPlum',hat:'toque',hatCloth:'skirtPlum'}),S*x++);
person('townswoman','townswoman',w({cloth:'skirtNavy',hat:'none'}),S*x++);
writeFileSync('scene.json',JSON.stringify(all));
