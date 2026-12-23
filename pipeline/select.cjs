const fs=require('fs'),path=require('path');
require('../dist/model.js');require('../dist/engine.js');
const {net,cases}=JSON.parse(fs.readFileSync(path.join(process.argv[2]||'raw','choices.json'),'utf8'));
const chosen=[];
for(const group of [...new Set(cases.map(c=>c.group))]){
 const options=cases.filter(c=>c.group===group);
 const scores=options.map(c=>{
    const z=Transit.simulation(c,{walk:90,through:26,riders:8,hold:0,extra:0});
    const diff=Math.abs(z.baseline.miss-.72)+Math.abs(z.optimal.hold-90)/520+Math.abs(z.optimal.miss-.13)/2;
    const rank=diff+(c.outRecorded===-99999?1:0)+(c.a[0][6]<20?.15:0)+Math.abs(15-c.a[0][5]/3600)/80;
    return {c,rank,z};
 }).sort((a,b)=>a.rank-b.rank);
 const first=group===0?scores.find(q=>q.c.a[0][1]===52702):scores[0];
 const variants=[first];
 for(const target of [.1,.95]){
   const candidate=scores.filter(q=>!variants.some(v=>v.c.date===q.c.date)&&q.c.outRecorded!==-99999).sort((a,b)=>Math.abs(a.z.baseline.miss-target)-Math.abs(b.z.baseline.miss-target))[0];
   if(candidate)variants.push(candidate);
 }
 for(const v of variants)chosen.push(v.c);
 const {c,z}=first;
 console.log(group,c.a[0][2],c.b[0][2],NET.stops[c.a[0][4]][0],c.date,z.baseline.miss.toFixed(3),z.optimal.hold,z.optimal.miss.toFixed(3));
 if(!group)console.log(z.options)
}
fs.writeFileSync(path.join(__dirname,'../dist/routes.js'),'globalThis.ROUTES='+JSON.stringify({net,cases:chosen})+';\n');
