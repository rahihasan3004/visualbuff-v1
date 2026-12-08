// Checks that fw-sfx.mjs lands each cue on its time for every align mode. Run: node scripts/check-sfx.mjs
import { place, onsetIdx, peakIdx } from "../shared/framewright-tools/fw-sfx.mjs";
import assert from "node:assert";
const SR=48000, N=3*SR;
// synthetic click: 0.1 s silence then a decaying burst; peak at 0.15 s
const a=new Float32Array(0.5*SR*2); for(let i=0.1*SR;i<0.5*SR;i++){const e=i<0.15*SR?(i-0.1*SR)/(0.05*SR):Math.exp(-(i-0.15*SR)/2000);a[2*i]=a[2*i+1]=e*Math.sin(i);}
for (const [align,t] of [["onset",1],["peak",2],["end",2.5],["start",0.5]]) {
  const bus=new Float32Array(N*2); const at=place(bus,{t,file:"x",align,gain:-6},30,a);
  assert(Math.abs(at/SR-t)<0.002, `${align} landed ${at/SR}`);
  if(align==="onset"){ const o=onsetIdx(bus); assert(Math.abs(o/SR-t)<0.004,`onset measured ${o/SR}`);}
  if(align==="peak"){ const p=peakIdx(bus); assert(Math.abs(p/SR-t)<0.012,`peak measured ${p/SR}`);}
}
console.log("selftest ok");
