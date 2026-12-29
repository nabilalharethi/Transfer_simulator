const {createCanvas,GlobalFonts}=require('@napi-rs/canvas');
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{once}=require('node:events');
for(const f of ['model','calibration','routes','map','engine','atlas'])require('../dist/'+f+'.js');
for(const w of ['400Regular','700Bold'])GlobalFonts.registerFromPath(path.join(__dirname,'../dist/fonts/DMSans_'+w+'.ttf'),'DM');
const W=1080,H=1350,canvas=createCanvas(W,H),g=canvas.getContext('2d'),duration=22,fps=24;
const {blue,ink,green}=Atlas,red='#dd4524',muted='#52627b',pale='#e2e8f0',white='#ffffff';
function box(x,y,w,h,r,c){g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
function text(s,x,y,size,color=ink,bold=true,align='left',max=970){
 g.fillStyle=color;g.textAlign=align;
 do{g.font=(bold?'bold ':'')+size--+'px DM'}while(g.measureText(s).width>max);
 g.fillText(s,x,y);
}
const c=ROUTES.cases[0],model=NET.metrics.overall;
const settings={riders:8,through:26,extra:0,walk:90,hold:120};
const z=Transit.simulation(c,settings),tm=Atlas.timeline(c,z);
const map=createCanvas(980,540),mg=map.getContext('2d'),q=1.55,w=980/q,h=540/q;
mg.scale(q,q);
const v=Atlas.fit(c,w,h);v.k*=1.24;
Atlas.background(mg,w,h,v,true);Atlas.lines(mg,c,w,h,v);
const progress=(t,start,len)=>Math.max(0,Math.min(1,(t-start)/len));
function base(t){
 box(0,0,W,H,0,'#f4f6fb');
 box(52,42,52,52,12,blue);box(62,55,32,6,3,white);box(75,55,6,25,3,white);box(72,73,12,12,6,white);
 text('TransitMind',120,84,42);text('Nabil Al-Harethi',1028,82,30,muted,false,'right');
 box(52,124,976,4,2,pale);box(52,124,976*t/duration,4,2,blue);
 text('Kronoberg transit punctuality, CC0   ·   Historical simulation',52,1281,25,muted,false);
 text('OpenFreeMap  ·  © OpenMapTiles  ·  © OpenStreetMap contributors  /  openstreetmap.org/copyright',52,1318,23,muted,false);
}
function geo(t){
 g.save();g.beginPath();g.roundRect(50,342,980,540,27);g.clip();
 g.drawImage(map,50,342);g.translate(50,342);g.scale(q,q);
 Atlas.animate(g,c,z,w,h,v,tm.start+progress(t,0,10.3)*(tm.end-tm.start));g.restore();
}
function scene(t){
 base(t);
 if(t<10.5){
   const held=t>4.5;
   text(held?'What if Line 4 waits?':'Should the bus wait?',52,233,77);
   text('Växjö station   /   4 November 2026   /   Line 3 to Line 4',52,296,36,muted,false);
   geo(t);
   let k=Math.round(progress(t,4.6,1.8)*4),hold=z.options[k],risk=Math.round(100*hold.miss);
   box(50,907,980,305,28,white);
   text('Estimated chance of missing Line 4',85,978,40);
   text(risk+'%',82,1117,122,risk>50?red:green);
   text(['No hold','30 seconds','1 minute','90 seconds','2 minutes'][k],990,1087,52,ink,true,'right');
   text(k?'added to the scheduled departure':'Line 4 leaves at 11:45',990,1135,31,muted,false,'right');
   box(90,1161,900,15,7,pale);box(90,1161,900*risk/100,15,7,risk>50?red:green);
 }else if(t<16.75){
   text('Would two minutes work?',52,233,76);text('Compare the plan with the recorded departure.',52,296,37,muted,false);
   box(52,360,976,535,28,white);
   let steps=[['11:47:00','Proposed Line 4 departure',red],['11:47:09','Recorded Line 3 departure',blue],['11:48:39','Ready after a 90-second walk',ink]];
   for(let i=0;i<steps.length;i++){
    let [tme,caption,col]=steps[i],y=474+165*i;
    g.save();g.globalAlpha=.16+.84*progress(t,10.5+i*.62,.28);
    text(tme,94,y,53,col);text(caption,390,y-3,36,ink,false,'left',597);g.restore();
    if(i<2)box(95,y+59,890,2,0,pale);
   }
   text('99 seconds too late.',52,1025,81,red);
   text('This uses departure as a proxy for arrival.',52,1114,40);
   text('We don’t know which riders actually transferred.',52,1178,36,muted,false);
 }else{
   text('How good is the forecast?',52,233,77);
   text('235,998 predictions across 16 held-out days',52,296,38,muted,false);
   box(52,356,976,602,28,white);text('Mean absolute error',94,451,45);
   const p=1-(1-progress(t,16.75,1.2))**3;
   [[model.persistent,'Keep the current delay','#718098'],[model.mae,'Graph neural network',blue]].forEach(([n,label,color],i)=>{
    let y=596+197*i;text(label,94,y,37,ink,false);text(n.toFixed(1)+' s',982,y,52,color,true,'right');
    box(95,y+40,888,42,15,pale);box(95,y+40,888*n/65*p,42,15,color);
   });
   text('What would you choose?',52,1089,65);
   text('Wait longer or leave on time?',52,1171,47,blue);
 }
}
async function run(){
 const p=spawn('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s','1080x1350','-r',String(fps),'-i','-','-an','-vcodec','libx264','-preset','veryfast','-threads','4','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',process.argv[2]||'TransitMind-LinkedIn.mp4'],{stdio:['pipe','ignore','inherit']});
 for(let i=0;i<duration*fps;i++){
    scene(i/fps);if(!p.stdin.write(Buffer.from(canvas.data())))await once(p.stdin,'drain')
 }
 p.stdin.end();const [status]=await once(p,'close');if(status)process.exitCode=status;
}
function cover(){
 const img=createCanvas(1600,660),ctx=img.getContext('2d');ctx.scale(1.6,1.6);
 const cv=Atlas.fit(c,590,412);
 Atlas.background(ctx,590,412,cv,true);Atlas.lines(ctx,c,590,412,cv);
 Atlas.animate(ctx,c,z,590,412,cv,z.actualStart+305);
 ctx.fillStyle='white';ctx.fillRect(0,393,590,20);
 function tx(s,x,y,size,color,weight='bold'){ctx.fillStyle=color;ctx.textAlign='left';ctx.font=weight+' '+size+'px DM';ctx.fillText(s,x,y)}
 tx('OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors · openstreetmap.org/copyright',11,407,11,ink,'normal');
 ctx.fillStyle=ink;ctx.fillRect(590,0,410,413);
 tx('TransitMind',620,62,34,'#fff');tx('Växjö station  /  Line 3 to Line 4',620,98,19,'#c7d2ef','normal');
 tx('Estimated risk of missing Line 4',620,168,21,'#fff');
 for(const [i,n,risk,color] of [[0,'No hold',z.baseline.miss,'#ff9779'],[1,'2 min hold',z.chosen.miss,'#89e9c7']]){
  const y=213+i*78;tx(n,620,y,18,'#dae5fb','normal');tx(Math.round(risk*100)+'%',904,y,24,color);
  ctx.fillStyle='#334261';ctx.fillRect(620,y+16,340,12);ctx.fillStyle=color;ctx.fillRect(620,y+16,340*risk,12);
 }
 tx('Historical simulation   /   4 November 2026',620,381,16,'#afbeda','normal');
 fs.writeFileSync(path.join(__dirname,'../assets/route.png'),img.toBuffer('image/png'));
}
cover();run();
