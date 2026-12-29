const assert=require('node:assert/strict');
require('../dist/model.js');require('../dist/calibration.js');require('../dist/routes.js');require('../dist/engine.js');require('../dist/atlas.js');
const examples=require('./parity.json'),stats=NET.metrics;
assert.equal(stats.horizons.reduce((t,s)=>t+s.n,0),stats.overall.n);
assert.equal(stats.lines.reduce((t,s)=>t+s.n,0),stats.overall.n);
let worst=0;
for(let [s,r,l,h] of examples){
 let p=Transit.infer(s,undefined,false);
 worst=Math.max(worst,...[...r,l,h].map((v,i)=>Math.abs(v-[...p.raw,p.p10,p.p90][i])));
 const altered=s.map((r,i)=>i?[...r.slice(0,6),9000,r[7]]:r);
 assert.deepEqual(Transit.infer(altered,undefined,false),p);
 assert.equal(p.dist.length,501);
 assert(p.dist.every((x,i,a)=>i===0||x>=a[i-1]));
}
assert(worst<.002);
assert.equal(ROUTES.cases.length,36);
let settings={walk:90,through:26,riders:8,hold:120,extra:0};
const expected=[];
for(let c of ROUTES.cases){
  assert(c.a[0][0]>=55);assert.equal(c.a.at(-1)[4],c.b[0][4]);
  assert(c.next>c.b[0][5]+180);assert(c.a.slice(1).every(row=>row[6]===-99999));
  for(let extra of [0,30,300]){
    let z=Transit.simulation(c,{...settings,extra});
    assert(z.options.every((q,i,a)=>q.cost>=0&&q.cost>=z.optimal.cost&&q.miss<=1&&q.miss>=0&&(!i||q.miss<=a[i-1].miss)));
    assert(z.ready.every((t,i,a)=>!i||t>=a[i-1]));
    let t=Atlas.timeline(c,z);
    for(let times of [t.a,t.b])assert(times.every((v,i,a)=>!i||v>a[i-1]));
    const parts = Transit.explain(c,{...settings,extra},z);
    assert(Math.abs(parts.on_time_s+parts.observed_effect_s+parts.extra_effect_s-z.target.m)<1e-8);
    expected.push([z.target.m,z.target.p10,z.target.p90,z.optimal.hold,z.chosen.miss,z.chosen.cost,...Object.values(parts)]);
  }
}
if(process.argv.includes('--json'))console.log(JSON.stringify(expected));
else console.log('OK: 300 browser vs PyTorch predictions, max difference',worst.toFixed(6),'s. 36 scenarios, 108 stress tests, future delays masked.');
