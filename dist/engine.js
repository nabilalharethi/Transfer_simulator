(function(G){
'use strict';
const M=G.NET,clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
function infer(seq,delay=seq[0][6]){
 const h=seq.length-1,first=seq[0],last=seq[h];
 if(h<1||h>8||first[1]!==last[1]||delay===-99999)throw Error('Invalid origin or horizon');
 const [d,trip,line,way,stop,t,,timing]=first;
 const day=(d+1)%7,clock=t*Math.PI/43200,run=(last[5]-t)/60;
 let x=[clamp(delay,-600,1200)/300,clamp(delay,0,240)/120,
    Math.sin(clock),Math.cos(clock),Math.sin(clock*2),Math.cos(clock*2),
    +(day>=5),+(day===6),way,timing,last[7],h/8,run/12,run/h-1,
    (seq[1][5]-t)/90,(last[5]-seq[h-1][5])/90,
    ...Array.from({length:9},(_,i)=>+(line===i+1)),...M.emb[stop],...M.emb[last[4]]];
 for(let k=0;k<M.layers.length;k++){
   const L=M.layers[k];
   x=L.w.map((w,i)=>{
     let v=L.b[i];for(let j=0;j<w.length;j++)v+=w[j]*x[j];
     return k===M.layers.length-1?v:v/(1+Math.exp(-v));
   });
 }
 const soft=y=>120*(.04+Math.log1p(Math.exp(y)));
 const m=delay+120*x[0],lo=soft(x[1]),hi=soft(x[2]);
 const dist=M.grid[h].map(z=>m+z*(z<0?lo:hi));
 return {m,raw:[m-lo,m,m+hi],p10:dist[50],p90:dist[450],dist};
}
function simulation(c,opt){
 const {extra,walk,riders,through,hold}=opt;
 const start=c.a[0],hub=c.a.at(-1),actualStart=start[5]+start[6]+extra;
 const forecast=c.a.map((row,k)=>{
    if(!k)return {m:start[6]+extra,p10:start[6]+extra,p90:start[6]+extra};
    return infer(c.a.slice(0,k+1),start[6]+extra);
 });
 const target=forecast.at(-1);
 const ready=target.dist.map(s=>Math.max(hub[5]+s,actualStart)+walk);
 const depart=c.b[0][5],next=c.next;
 const stranded=ready.filter(t=>t>next).length/ready.length;
 function choice(seconds){
    const leave=depart+seconds;
    const miss=ready.filter(t=>t>leave).length/ready.length;
    const penalty=(through*seconds+riders*((1-miss)*seconds+miss*(next-depart)))/60;
    return {hold:seconds,miss,cost:penalty};
 }
 const options=Array.from({length:7},(_,i)=>choice(i*30));
 const optimal=options.reduce((a,b)=>a.cost<=b.cost?a:b);
 const chosen=choice(hold);
 const b=c.b.map((row,i)=>{
    const now=i?infer(c.b.slice(0,i+1),hold).m:hold;
    const baseline=i?infer(c.b.slice(0,i+1),0).m:0;
    return {now,baseline,effect:now-baseline};
 });
 return {forecast,b,ready,options,optimal,chosen,baseline:options[0],stranded,depart,next,actualStart,hub:hub[5],target};
}
G.Transit={infer,simulation,clamp};
})(globalThis);
