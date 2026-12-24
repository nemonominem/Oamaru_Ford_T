export class Box3 { constructor(){ this.min={x:0,y:0,z:0}; this.max={x:0,y:0,z:0}; } copy(){return this;} applyMatrix4(){return this;} }
export class Matrix4 { multiplyMatrices(){return this;} }
export class Vector3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} }
export const MathUtils = { clamp:(v,a,b)=>Math.max(a,Math.min(b,v)), damp:(x,y,l,dt)=>x+(y-x)*(1-Math.exp(-l*dt)), lerp:(a,b,t)=>a+(b-a)*t };
export default {};
