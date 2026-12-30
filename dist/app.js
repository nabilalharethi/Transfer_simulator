'use strict';
const $=q=>document.querySelector(q),M=NET.metrics,{blue,red,ink,green,name:stopName}=Atlas;
const muted='#586780',light='#e8ecf1',clamp=Transit.clamp;
const pad=n=>String(n).padStart(2,'0'),pct=x=>Math.round(x*100)+'%',num=x=>x.toLocaleString('en-US');
const dur=s=>s===0?'0 min':(s<0?'−':'')+[(Math.abs(s)>=60?Math.floor(Math.abs(s)/60)+' min':''),Math.round(Math.abs(s)%60)?Math.round(Math.abs(s)%60)+' s':''].filter(Boolean).join(' ');
function clock(s,sec=true){let q=Math.round(s);return pad(Math.floor(q/3600)%24)+':'+pad(Math.floor(q/60)%60)+(sec?':'+pad(q%60):'')}
const date=c=>new Date(c.date+'T12:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short'});
const badge=(n,a=false)=>`<span class="line ${a?'alt':''}">${n}</span>`;
const icon=id=>`<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
const defaults={walk:90,riders:8,through:26,extra:0,hold:0};
let opt={...defaults},id=0,c=ROUTES.cases[0],z,view,v,base=null,drag=null,hover=null,network=true;
let tm,time,timer=0,rate=60,stamp=0;
function range(el){el.style.setProperty('--f',(el.value-el.min)*100/(el.max-el.min)+'%')}
function canvas(el){
 const w=el.clientWidth,h=el.clientHeight,d=Math.min(2,window.devicePixelRatio||1);
 el.width=Math.round(w*d);el.height=Math.round(h*d);
 const g=el.getContext('2d');g.scale(d,d);return {w,h,g};
}
function label(g,value,x,y,align='left',size=12,color=muted,bold=false){
 g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.font=(bold?'bold ':'')+size+'px DM';g.fillText(value,x,y);
}
function rect(g,x,y,w,h,fill,r=0){
 g.fillStyle=fill;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
}
function map(refit=false){
 if(view!=='sim')return;
 const el=$('#city'),{w,h,g}=canvas(el);
 if(refit||!v)v=Atlas.fit(c,w,h);
 base=document.createElement('canvas');base.width=el.width;base.height=el.height;
 const b=base.getContext('2d');b.scale(el.width/w,el.height/h);
 Atlas.background(b,w,h,v,network);Atlas.lines(b,c,w,h,v);
 animate();
}
function animate(){
 if(!base||view!=='sim')return;
 const el=$('#city'),w=el.clientWidth,h=el.clientHeight,g=el.getContext('2d');
 g.drawImage(base,0,0,w,h);Atlas.animate(g,c,z,w,h,v,time,hover);
 $('#clock').textContent=clock(time);$('#scrub').value=1000*(time-tm.start)/(tm.end-tm.start);range($('#scrub'));
 $('#scrub').setAttribute('aria-valuetext',clock(time));
}
function stop(){
 cancelAnimationFrame(timer);timer=0;$('#play').innerHTML=icon('play');$('#play').setAttribute('aria-label','Play simulation');
}
function frame(t){
 time=Math.min(tm.end,time+(t-stamp)/1000*rate);stamp=t;animate();
 if(time>=tm.end)stop();else timer=requestAnimationFrame(frame);
}
$('#play').onclick=()=>{
 if(timer){stop();return}
 if(time>=tm.end-.5)time=tm.start;
 stamp=performance.now();$('#play').innerHTML=icon('pause');$('#play').setAttribute('aria-label','Pause simulation');
 timer=requestAnimationFrame(frame);
};
$('#speed').onclick=()=>{rate=({30:60,60:120,120:30})[rate];$('#speed').textContent=rate+'×'};
$('#scrub').oninput=e=>{stop();time=tm.start+(tm.end-tm.start)*e.target.value/1000;animate()};
$('#layers').onclick=()=>{network=!network;$('#layers').setAttribute('aria-pressed',String(network));map()};
function zoom(f){v.k=clamp(v.k*f,.038,.65);map()}
$('#plus').onclick=()=>zoom(1.35);$('#minus').onclick=()=>zoom(1/1.35);$('#fit').onclick=()=>map(true);
const city=$('#city');
city.onpointerdown=e=>{
 city.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,a:v.x,b:v.y};hover=null;
};
city.onpointermove=e=>{
 if(drag){
   v.x=clamp(drag.a-(e.clientX-drag.x)/v.k,-4900,3700);
   v.y=clamp(drag.b-(e.clientY-drag.y)/v.k,-6400,4900);map();
 }else{
   const P=Atlas.coord(v,city.clientWidth,city.clientHeight);
   let candidate=c.a.concat(c.b).find(r=>{const [x,y]=P(Atlas.point(r));return Math.hypot(e.offsetX-x,e.offsetY-y)<11});
   if(candidate!==hover){hover=candidate;animate()}
 }
};
city.onpointerleave=()=>{hover=null;animate()};
city.onpointerup=city.onpointercancel=city.onlostpointercapture=()=>{drag=null};
function histogram(){
 const {w,h,g}=canvas($('#hist')),leave=z.depart+opt.hold;
 const start=Math.min(z.ready[3],z.depart)-50,end=Math.max(z.ready[497],z.depart+180)+50;
 const X=t=>8+(t-start)/(end-start)*(w-16),n=44;
 const bins=new Array(n).fill(0),late=new Array(n).fill(0);
 for(let t of z.ready){const i=clamp(Math.floor(n*(t-start)/(end-start)),0,n-1);bins[i]++;if(t>leave)late[i]++}
 const max=Math.max(...bins);let bar=(w-16)/n;
 bins.forEach((value,i)=>{
   const height=value/max*(h-57);
   const x=8+i*bar,width=Math.max(1,bar-1.6);if(!value)return;
   const before=width*(value-late[i])/value;
   if(before)rect(g,x,h-26-height,before,height,blue,1.5);
   if(late[i])rect(g,x+before,h-26-height,width-before,height,red,1.5);
 });
 const mark=X(leave);rect(g,mark-1,24,2,h-48,ink);
 const tx=clamp(mark,46,w-46);
 rect(g,tx-43,3,86,24,ink,6);label(g,clock(leave),tx,15,'center',13,'white',true);
 for(let k=0;k<3;k++){
   let t=start+(end-start)*k/2;label(g,clock(t,false),X(t),h-10,['left','center','right'][k]);
 }
 $('#hist').setAttribute('aria-label',`${pct(z.chosen.miss)} miss the modeled departure at ${clock(leave)}. The blue bars represent earlier passenger readiness.`);
}
function fan(){
 const {w,h,g}=canvas($('#fan')),f=z.forecast,n=f.length,l=54,r=w-17;
 const mn=Math.min(0,...f.map(v=>v.p10)),mx=Math.max(...f.map(v=>v.p90),60);
 const step=Math.ceil((mx-mn)/240)*60,bottom=Math.floor(mn/step)*step,top=Math.ceil(mx/step)*step;
 const X=i=>l+i*(r-l)/(n-1),Y=t=>16+(h-53)*(1-(t-bottom)/(top-bottom));
 for(let d=bottom;d<=top;d+=step){
  rect(g,l,Y(d),r-l,1,light);label(g,d/60+'m',l-9,Y(d),'right');
 }
 g.beginPath();f.forEach((p,i)=>g.lineTo(X(i),Y(p.p90)));
 for(let i=n-1;i>=0;i--)g.lineTo(X(i),Y(f[i].p10));
 g.closePath();g.fillStyle='#dbe5ff';g.fill();
 g.beginPath();f.forEach((p,i)=>g.lineTo(X(i),Y(p.m)));g.strokeStyle=blue;g.lineWidth=2.8;g.lineJoin='round';g.stroke();
 f.forEach((p,i)=>{g.fillStyle=blue;g.beginPath();g.arc(X(i),Y(p.m),4.3,0,Math.PI*2);g.fill();
 label(g,i===0?'Start':i===n-1?'Hub':'+'+i,X(i),h-14,'center',12)});
}
function detail(){
 const first=c.a[0],hub=c.a.at(-1),goal=c.b[0],m=z.target;
 $('#horizon').textContent=c.a.length-1+' stops';
 $('#routeinfo').textContent=`Line ${first[2]} leaves ${stopName(first)} ${timing(first[6]+opt.extra)}. At ${stopName(hub)} the forecast is ${timing(Math.round(m.m))}. Shading shows the estimated 80% interval.`;
 $('#fan').setAttribute('aria-label',$('#routeinfo').textContent);
 $('#stoptable').innerHTML=`<table><thead><tr><th>Stop</th><th>Schedule</th><th>Forecast</th><th>80% interval</th></tr></thead><tbody>${c.a.map((row,i)=>{
  let f=z.forecast[i],s=row[5];
  return `<tr><td>${stopName(row)}</td><td>${clock(s)}</td><td>${clock(s+f.m)}</td><td>${i?clock(s+f.p10)+' – '+clock(s+f.p90):'Input'}</td></tr>`;
 }).join('')}</tbody></table>`;
 $('#assumptions').textContent=`Expected passenger-minutes of delay for ${opt.riders} transferring and ${opt.through} onboard. The next matching bus is scheduled ${dur(z.next-z.depart)} later.`;
 const mx=Math.max(...z.options.map(q=>q.cost),1);
 $('#costs').innerHTML=z.options.map(q=>`<button class="cost ${q.hold===opt.hold?'selected':''}" data-value="${q.hold}" aria-pressed="${q.hold===opt.hold}"><span class="label">${q.hold?clock(q.hold).slice(3):'No hold'}</span><span class="track"><i style="width:${q.cost/mx*100}%"></i></span><span class="amt">${q.cost.toFixed(1)}</span></button>`).join('');
 const effect=Math.round(z.b.at(-1).effect);
 $('#spill').textContent=`${opt.hold?'At '+stopName(c.b.at(-1))+', Line '+c.b[0][2]+' has '+Math.abs(effect)+' s '+(effect<0?'less':'more')+' projected delay than with no hold.':'Select a hold to see its projected effect at '+stopName(c.b.at(-1))+'.'} The chart counts waiting at the transfer only.${z.stranded>.01?' Some simulated passengers also miss the next bus. Their cost is capped.':''}`;
 $('#auditnote').textContent=`Compare the recorded departures at ${stopName(hub)} with the proposed departure at ${clock(z.depart+opt.hold)}.`;
 const recorded=z.hub+c.recorded,available=recorded+opt.walk,margin=z.depart+opt.hold-available;
 const title=margin>=0?`In time with ${dur(margin)} to spare.`:`Too late by ${dur(-margin)}.`;
 $('#answer').innerHTML=`<strong class="${margin>=0?'good':'warn'}">${title}</strong><p>Line ${first[2]} recorded a departure at ${clock(recorded)}. Adding ${dur(opt.walk)} for the walk puts riders at the connection at ${clock(available)}. ${c.outRecorded===-99999?'The outgoing departure was unobserved.':`Line ${goal[2]} actually departed at ${clock(z.depart+c.outRecorded)}.`}</p><p class="caption">This check uses the original feeder record, even if you changed its delay. It compares a hypothetical hold with a departure-based proxy for rider readiness. Actual passenger transfers are unknown.</p>`;
}
function explanation(){
 const x=Transit.explain(c,opt,z);
 const signed=v=>(v>0?'+':'')+Math.round(v)+' s';
 const facts=[
   ['On-time start',timing(Math.round(x.on_time_s))],
   ['Recorded delay effect',signed(x.observed_effect_s)],
   ['Extra delay effect',signed(x.extra_effect_s)],
   ['Forecast at transfer',timing(Math.round(z.target.m))]
 ];
 $('#effects').innerHTML=facts.map(([key,val])=>`<div><small>${key}</small><strong>${val}</strong></div>`).join('');
 const median=Math.round(z.ready[250]);
 transferChart($('#forecastChart'),{
   start:median-opt.walk,walk:opt.walk,depart:z.depart,hold:opt.hold,clock,
   first:'Line '+c.a[0][2]+' · Walk starts',last:'Line '+c.b[0][2]+' · Departs'
 });
 $('#sensitivity').textContent=`Shift this same trip one hour ${x.time_shift_s<0?'earlier':'later'} and the model predicts ${timing(Math.round(x.shifted_forecast_s))} at the transfer. With the current schedule, hold and walk, the median simulated connection is ${dur(Math.round(Math.abs(x.margin_s)))} ${x.margin_s>=0?'inside the deadline':'too late'}.`;
}
function timing(s){return s===0?'on time':dur(Math.abs(s))+(s<0?' early':' late')}
function run(resetMap=false){
 stop();z=Transit.simulation(c,opt);tm=Atlas.timeline(c,z);time=tm.start;
 const {baseline,optimal,chosen}=z,miss=chosen.miss;
 const goal=c.b[0][2],first=c.a[0][2];
 $('#risk').textContent=pct(miss);$('#risk').style.color=miss>=.5?'#df481e':miss<=.2?green:ink;
 $('#versus').textContent=opt.hold?`versus ${pct(baseline.miss)} with no hold`:'with no hold';
 $('#question').textContent=`Estimated chance of missing Line ${goal} at ${stopName(c.b[0])}`;
 $('#holdlabel').textContent=`Hold Line ${goal} for`;$('#holdout').textContent=dur(opt.hold);
 $('#hold').value=opt.hold;range($('#hold'));
 $('#hold').setAttribute('aria-valuetext',dur(opt.hold));
 $('#reason').innerHTML=optimal.hold?`<strong>Lowest cost at ${dur(optimal.hold)}.</strong> Estimated risk falls to ${pct(optimal.miss)}, saving ${(baseline.cost-optimal.cost).toFixed(1)} passenger-minutes versus no hold.`:'<strong>Leaving on time costs least.</strong> Holding the bus would add more expected delay than it saves.';
 $('#apply').textContent=opt.hold===optimal.hold?(opt.hold?'Compare with no hold':'Test a 30 s hold'):optimal.hold?'Apply '+dur(optimal.hold)+' hold':'Leave on time';
 $('#key').innerHTML=`<span>${badge(first)} Feeder</span><span>${badge(goal,true)} Connection</span>`;
 $('#city').setAttribute('aria-label',`Line ${first} from ${stopName(c.a[0])} to ${stopName(c.b[0])}, connecting to Line ${goal} toward ${NET.stops[c.dest][0]}. The map shows the first ${c.b.length-1} onward stops.`);
 detail();explanation();histogram();fan();if(resetMap||!base)map(true);else animate();
}
$('#apply').onclick=()=>{opt.hold=z.optimal.hold===opt.hold?(opt.hold?0:30):z.optimal.hold;run()};
$('#hold').oninput=e=>{opt.hold=+e.target.value;run()};
$('#costs').onclick=e=>{const el=e.target.closest('button');if(el){opt.hold=+el.dataset.value;run();$('#costs .selected').focus({preventScroll:true})}};
$('#reveal').onclick=()=>{const el=$('#answer');el.hidden=!el.hidden;$('#reveal').textContent=el.hidden?'Check the record':'Hide record';$('#reveal').setAttribute('aria-expanded',String(!el.hidden))};
const fields=[['extra','Extra feeder delay',0,300,30],['walk','Transfer walk',30,240,15],['riders','Transferring passengers',1,40,1],['through','Passengers on board',1,70,1]];
$('#knobs').innerHTML=fields.map(([key,title,min,max,step])=>`<div class="row"><label for="${key}">${title}</label><output for="${key}" id="${key}Out"></output></div><input id="${key}" type="range" min="${min}" max="${max}" step="${step}">`).join('');
function field(key){
 const el=$('#'+key);el.value=opt[key];range(el);let str=['extra','walk'].includes(key)?dur(opt[key]):String(opt[key]);
 $('#'+key+'Out').textContent=str;el.setAttribute('aria-valuetext',str);
}
for(const [key] of fields)$('#'+key).oninput=e=>{opt[key]=+e.target.value;field(key);run()};
function choose(k){
 id=k;c=ROUTES.cases[id];opt={...defaults};hover=null;
 $('#date').value=k;
 for(let [key] of fields)field(key);
 if(!$('#answer').hidden)$('#reveal').click();
 run(true);
}
function list(group){
 const options=ROUTES.cases.map((d,i)=>[d,i]).filter(([d])=>d.group===group);
 $('#date').innerHTML=options.map(([d,i])=>`<option value="${i}">${date(d)} · ${clock(d.a[0][5],false)}</option>`).join('');
 choose(options[0][1]);
}
$('#journey').innerHTML=[...new Set(ROUTES.cases.map(d=>d.group))].map(k=>{
 const d=ROUTES.cases.find(t=>t.group===k);
 return `<option value="${k}">${d.a[0][2]} to ${d.b[0][2]} · ${stopName(d.b[0])}</option>`
}).join('');
$('#journey').onchange=e=>list(+e.target.value);
$('#date').onchange=e=>choose(+e.target.value);
$('#reset').onclick=()=>choose(id);
function bench(){
 const {w,h,g}=canvas($('#bench')),mx=120,dx=(w-39)/8,bw=Math.min(dx*.32,18);
 for(let i=0;i<=mx;i+=30){let y=h-30-i*(h-49)/mx;rect(g,35,y,w-35,1,light);label(g,i+'s',30,y,'right')}
 M.horizons.forEach((v,i)=>{
   let x=35+(i+.5)*dx;label(g,'+'+(i+1),x,h-12,'center');
   for(let [key,color,offset] of [['persistent',red,-bw-1],['mae',blue,1]]){
    const val=v[key]*(h-49)/mx;rect(g,x+offset,h-30-val,bw,val,color,3);
   }
 });
}
function corridors(){
 const change=g=>g.policies.on_time.cost-g.policies.model.cost;
 const groups=[...POLICY.groups].sort((a,b)=>change(b)-change(a));
 const max=Math.ceil(Math.max(...groups.map(g=>g.policies.on_time.cost),...groups.map(g=>g.policies.model.cost))/10)*10;
 const scale=v=>(100*v/max)+'%';
 $('#axis').textContent='0 to '+max+' min';
 for(const g of groups){
   const a=g.policies.on_time.cost,b=g.policies.model.cost;
   const button=document.createElement('button');
   button.dataset.group=g.group;
   const [route,station]=g.label.split(' · ');
   const delta=change(g);
   const detail=delta===0?'Same':Math.abs(delta).toFixed(1)+(delta>0?' fewer':' more');
   button.className=delta<0?'higher':'';
   button.innerHTML=`<span>${route}<em>${station}</em></span>
   <span class="corridor-track" aria-hidden="true"><i style="left:${scale(Math.min(a,b))};width:${scale(Math.abs(delta))}"></i>
   <b style="left:${scale(a)}"></b><b style="left:${scale(b)}"></b></span>
   <span>${detail}</span>`;
   button.setAttribute('aria-label',g.label+', '+g.n+' connections. Leave on time '+a.toFixed(1)+', model '+b.toFixed(1)+' passenger-minutes. '+detail);
   button.onclick=()=>{
     $('#policyGroup').value=g.group;
     updatePolicy();
     $('#policyGroup').focus({preventScroll:true});
     $('.evaluation').scrollIntoView({block:'start'});
   };
   $('#corridors').append(button);
 }
}
function updatePolicy(){
 const key=$('#policyGroup').value;
 for(const button of $('#corridors').children)button.setAttribute('aria-pressed',String(key===button.dataset.group));
 const block=key==='all'?POLICY.overall:POLICY.groups.find(item=>String(item.group)===key);
 const p=block.policies, delta=p.on_time.cost-p.model.cost;
 $('#policyResult').textContent=delta===0?`Both strategies cost ${p.model.cost.toFixed(1)} passenger-minutes per connection across ${num(block.n)} eligible connections.`:`Across ${num(block.n)} eligible connections, the model cost ${Math.abs(delta).toFixed(1)} ${delta>=0?'fewer':'more'} passenger-minutes per connection than leaving on time.`;
 const names={model:'Model',on_time:'Leave on time',fixed_60:'Wait 1 min',fixed_120:'Wait 2 min'};
 const mx=Math.max(...Object.values(p).map(v=>v.cost),1);
 $('#policies').innerHTML=Object.entries(p).map(([k,row])=>
   `<tr class="${k==='model'?'modelRow':''}"><td>${names[k]}</td><td>${row.hold.toFixed(1)} s</td><td>${(row.miss*100).toFixed(1)}%</td><td><span class="meter"><i style="width:${100*row.cost/mx}%"></i></span>${row.cost.toFixed(1)}</td></tr>`).join('');
}
function report(){
 const rolling=CALIBRATION.stats;
 const o={...M.overall,...rolling.overall};
 $('#report').innerHTML=`<div class="intro"><div><h1>Model report</h1><p>Växjö bus lines 1–9 · Forecasts evaluated from 26 October to 10 November 2026</p></div></div>
 <div class="four">${[['Model error',o.mae.toFixed(1)+' s','Mean absolute error'],['Current delay',o.persistent.toFixed(1)+' s','Persistence baseline'],['Band coverage',(100*o.coverage).toFixed(1)+'%','Target of 80%'],['Forecasts',num(o.n),'Across 16 test days']].map(([title,value,sub])=>`<div class="card"><small>${title}</small><strong>${value}</strong><p>${sub}</p></div>`).join('')}</div>
 <article class="card report evaluation">
 <div class="row"><h2>Should the bus wait?</h2><select id="policyGroup" aria-label="Backtest corridor"><option value="all">All 12 connections</option>${POLICY.groups.map(g=>`<option value="${g.group}">${g.label}</option>`).join('')}</select></div>
 <p id="policyResult" aria-live="polite"></p>
 <table><thead><tr><th>Strategy</th><th>Mean hold</th><th>Missed*</th><th>Passenger-min / connection</th></tr></thead><tbody id="policies"></tbody></table>
 <p class="caption">*Simulated from the recorded feeder departure, a 90-second walk, eight transferring riders and 26 onboard. The connector leaves on schedule plus the hold. These are estimated outcomes across eligible trips. No passenger transfers were observed.</p>
 </article>
 <article class="card report audit">
 <h2>Which connections benefit from waiting?</h2>
 <p>Estimated passenger-minutes per connection. Lower is better. Select a route to compare all four strategies above.</p>
 <div class="corridor-key"><span>Leave on time</span><span>Model</span><span id="axis"></span></div>
 <div id="corridors"></div></article>
 <div class="reportgrid"><article class="card report"><h2>Error by stops ahead</h2><p>The model reduced mean absolute error by ${(100*(1-o.mae/o.persistent)).toFixed(1)}% against carrying the latest delay forward. Assuming the schedule alone gave ${o.schedule.toFixed(1)} s.</p>
 <div class="legend"><span><i class="swatch orange"></i>Current delay</span><span><i class="swatch"></i>Graph model</span></div>
 <canvas id="bench" aria-label="Mean absolute error in seconds by horizons of one to eight stops. The graph model has lower error at each horizon." role="img"></canvas></article>
 <article class="card report"><h2>Results by bus line</h2><p>Lower error is better. Coverage is the share of observations inside the forecast band.</p><table><thead><tr><th>Line</th><th>Forecasts</th><th>Baseline</th><th>Model</th><th>Coverage</th></tr></thead><tbody>${M.lines.map((l,i)=>`<tr><td>${badge(i+1)}</td><td>${num(l.n)}</td><td>${l.persistent.toFixed(1)} s</td><td>${l.mae.toFixed(1)} s</td><td>${(rolling.lines[i].coverage*100).toFixed(1)}%</td></tr>`).join('')}</tbody></table></article></div>
 <div class="reportgrid"><article class="card report"><h2>Training and evaluation</h2><p>The archive covers ${num(M.visits)} scheduled visits across ${num(M.trips)} trips. ${num(M.observed)} departures have recorded delays. One forecast horizon from one to eight stops is sampled per origin. Unobserved endpoints are excluded.</p>
 <table><thead><tr><th>Service dates in 2026</th><th>Examples</th><th>Use</th></tr></thead><tbody>${['1 Sep – 11 Oct','12 Oct – 25 Oct','26 Oct – 10 Nov'].map((l,i)=>`<tr><td>${l}</td><td>${num(M.split[i])}</td><td>${['Training','Validation','Testing'][i]}</td></tr>`).join('')}</tbody></table>
 <h3>What the network learns</h3><p>Each of ${M.stops} named stops receives information from incoming and outgoing neighbours across ${M.edges} directed links. A neural network combines endpoint embeddings with timing, line and schedule features. It estimates the change in delay at three quantiles.</p></article>
 <article class="card report"><h2>How reliable are the intervals?</h2><p>Each day uses the previous ${CALIBRATION.window} days of errors at each horizon. The 80% bands cover more departures at the expense of wider intervals. Treat the displayed transfer risks as approximate.</p>
 <table><thead><tr><th>Calibration</th><th>Coverage</th><th>Mean width</th></tr></thead><tbody>${[M.overall,o].map((r,i)=>`<tr><td>${i?'Rolling':'Fixed'}</td><td>${(100*r.coverage).toFixed(1)}%</td><td>${r.width.toFixed(1)} s</td></tr>`).join('')}</tbody></table>
 <h3>Dependence</h3><p>Windows from the same route and day share conditions. Individual predictions are correlated. There is no independent passenger study.</p>
 <h3>Selection</h3><p>The 36 replays illustrate different risk levels on test dates. They can overlap the evaluation sample. The aggregate scores use every eligible sampled horizon.</p>
 <h3>Scope</h3><p>Observed departure delays are the only measured outcomes. The app cannot verify who caught a bus, how drivers respond to a hold or whether a real policy would improve service.</p></article></div>`;bench();
 corridors();$('#policyGroup').onchange=updatePolicy;updatePolicy();
}
function route(){
 stop();view=['#report','#live'].includes(location.hash)?location.hash.slice(1):'sim';
 for(let a of document.querySelectorAll('nav a')){a.removeAttribute('aria-current');if(a.hash==='#'+view)a.setAttribute('aria-current','page')}
 $('#live').hidden=view!=='live';$('#report').hidden=view!=='report';$('#sim').hidden=view!=='sim';
 if(view==='report')report();else if(view==='sim'){if(!z)list(0);else run(true)}
 window.scrollTo(0,0);
}
function redraw(){if(view==='report')bench();else if(view==='sim'){map(true);histogram();fan()}}
$('#about').onclick=()=>{stop();$('#method').showModal()};
$('.close').onclick=()=>$('#method').close();
addEventListener('hashchange',route);addEventListener('resize',redraw);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
new ResizeObserver(()=>{if(view==='sim'&&z)map(true)}).observe(city);
route();document.fonts.ready.then(redraw);
