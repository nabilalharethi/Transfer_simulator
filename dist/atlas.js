(function(G){
const blue='#244ef2',red='#f25b35',ink='#101e32',green='#08795c';
const XY=G.NET.stops.map(([name,lon,lat])=>[(lon-14.8)*60800,(56.88-lat)*111200]);
function point(row){return XY[row[4]]}
const name=row=>G.NET.stops[row[4]][0];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
function fit(c,w,h){
 const xy=c.a.concat(c.b).map(point),xx=xy.map(d=>d[0]),yy=xy.map(d=>d[1]);
 const x=(Math.min(...xx)+Math.max(...xx))/2,y=(Math.min(...yy)+Math.max(...yy))/2;
 const k=Math.min((w-Math.min(w*.37,190))/(Math.max(...xx)-Math.min(...xx)+20),(h-164)/(Math.max(...yy)-Math.min(...yy)+20),.235);
 return {x,y,k};
}
function coord(v,w,h){return ([x,y])=>[w/2+(x-v.x)*v.k,h/2+8+(y-v.y)*v.k]}
function background(g,w,h,v,network=true){
 const p=coord(v,w,h);g.fillStyle='#efece5';g.fillRect(0,0,w,h);
 g.save();g.translate(w/2-v.x*v.k,h/2+8-v.y*v.k);g.scale(v.k,v.k);
 const path=l=>{g.moveTo(l[0],l[1]);for(let i=2;i<l.length;i+=2)g.lineTo(l[i],l[i+1])};
 for(const [key,col] of [['green','#d9e7ce'],['block','#e0ddd4'],['water','#a9d8e9']]){
   g.fillStyle=col;
   for(const poly of BASEMAP[key]){g.beginPath();for(let l of poly){path(l);g.closePath()}g.fill('evenodd')}
 }
 g.lineJoin='round';g.lineCap='round';
 for(const [key,c,width] of [['minor','#ffffff',1.45],['main','#dad7d0',6],['road','#fff',3.3],['main','#fffdf9',4.4],['rail','#b9bec3',2]]){
   g.beginPath();for(let l of BASEMAP[key])path(l);
   g.lineWidth=width*Math.min(2,Math.max(.7,v.k/.115))/v.k;
   g.strokeStyle=c;g.stroke();
 }
 if(network){
   g.beginPath();
   for(let edges of G.ROUTES.net)for(let [s,t] of edges){g.moveTo(...XY[s]);g.lineTo(...XY[t])}
   g.lineWidth=1.6/v.k;g.strokeStyle='#7e91af80';g.stroke();
   for(let [x,y] of XY){g.fillStyle='#95a3b4';g.beginPath();g.arc(x,y,2.1/v.k,0,Math.PI*2);g.fill()}
 }
 g.restore();
 let occupied=[];
 for(const [x,y,text] of [[-3744,-2600,'ÖJABY'],[-655,-3219,'HOVSHAGA'],[-582,-1500,'ARABY'],[-470,-480,'VÄSTER'],[-230,1180,'SÖDER'],[632,-1791,'HOV'],[1770,440,'ÖSTER'],[690,3625,'TELEBORG'],[-2150,-1420,'SAMARKAND'],[2400,1900,'TRUMMEN'],[655,1480,'VÄXJÖSJÖN'],[-1770,1980,'BÄCKASLÖV']]){
   const [u,t]=p([x,y]);if(u<42||u>w-42||t<35||t>h-50||occupied.some(z=>dist(z,[u,t])<105))continue;
   occupied.push([u,t]);g.font='bold 11px DM';g.textAlign='center';g.fillStyle=['TRUMMEN','VÄXJÖSJÖN'].includes(text)?'#51879f':'#808982';g.fillText(text.split('').join(' '),u,t);
 }
}
function rounded(g,x,y,w,h,r,c){g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
function circle(g,x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()}
function lines(g,c,w,h,v){
 const P=coord(v,w,h);
 for(let [rows,color] of [[c.a,blue],[c.b,red]]){
   let pts=rows.map(r=>P(point(r)));
   g.beginPath();pts.forEach(([x,y])=>g.lineTo(x,y));
   g.lineCap='round';g.lineJoin='round';g.strokeStyle='white';g.lineWidth=10;g.stroke();
   g.strokeStyle=color;g.lineWidth=6.2;g.stroke();
   for(let [x,y] of pts){circle(g,x,y,5.25,color);circle(g,x,y,2.7,'white')}
 }
 let [x,y]=P(point(c.b[0]));circle(g,x,y,19,'#17243a23');circle(g,x,y,11,'white');circle(g,x,y,8,ink);circle(g,x,y,4,'white');
}
function pin(g,x,y,color,line){
  g.save();g.translate(x,y);
  g.shadowColor='#17203250';g.shadowBlur=6;g.shadowOffsetY=3;
  rounded(g,-24,-15,48,30,9,'white');g.shadowColor='transparent';
  rounded(g,-22,-13,44,26,7,color);
  rounded(g,-16,-7,12,13,3,'white');rounded(g,-15,-5,10,6,1,color);
  circle(g,-13,4,1.3,color);circle(g,-7,4,1.3,color);rounded(g,-15,5,2,3,1,'white');rounded(g,-8,5,2,3,1,'white');
  g.font='bold 17px DM';g.textAlign='center';g.textBaseline='middle';g.fillStyle='white';g.fillText(line,9,1);
  g.restore();
}
function tag(g,x,y,text,fg,bg,w,h,top=false){
  g.save();g.font='bold 13px DM';let width=g.measureText(text).width+21;
  let left=Math.max(9,Math.min(w-9-width,x-width/2)),ty=top?y-53:y+22;
  if(ty<5)ty=y+20;if(ty>h-32)ty=y-54;
  if(x>=0&&y>=0&&x<w&&y<h){
    g.shadowColor='#1c25352b';g.shadowBlur=7;g.shadowOffsetY=2;rounded(g,left,ty,width,29,7,bg);
    g.shadowColor='transparent';g.fillStyle=fg;g.textAlign='left';g.textBaseline='middle';g.fillText(text,left+10,ty+15);
  }
  g.restore();
}
function timeline(c,z){
 let clock=z.actualStart-10;
 const a=c.a.map((r,i)=>clock=Math.max(clock+10,r[5]+z.forecast[i].m));
 clock=z.depart+z.chosen.hold-10;
 const b=c.b.map((r,i)=>clock=Math.max(clock+10,r[5]+z.b[i].now));
 return {a,b,start:a[0],end:Math.max(a.at(-1),b.at(-1))};
}
function animate(g,c,z,w,h,v,t,hover=null){
 let P=coord(v,w,h),a=P(point(c.a[0])),b=P(point(c.b.at(-1))),hub=P(point(c.b[0]));
 let times=timeline(c,z);
 function vehicle(rows,tm,time){
    let idx=tm.findIndex(x=>x>=time);
    if(idx===-1)return P(point(rows.at(-1)));
    if(!idx)return P(point(rows[0]));
    let f=(time-tm[idx-1])/(tm[idx]-tm[idx-1]);
    let p=P(point(rows[idx-1])),q=P(point(rows[idx]));
    return [p[0]+f*(q[0]-p[0]),p[1]+f*(q[1]-p[1])];
 }
 const va=vehicle(c.a,times.a,t),vb=vehicle(c.b,times.b,t);
 tag(g,...a,name(c.a[0]),ink,'white',w,h,a[1]<hub[1]||w<550&&a[1]>h-125);
 if(dist(b,a)>140&&dist(b,hub)>120)tag(g,...b,name(c.b.at(-1)),ink,'white',w,h,b[1]>h-105);
 if(t<times.a.at(-1)+1)pin(g,...va,blue,c.a[0][2]);
 if(t>=times.b[0]&&dist(vb,hub)>22)pin(g,...vb,red,c.b[0][2]);
 tag(g,...hub,name(c.b[0]),'white',ink,w,h,true);
 if(hover){
  const pt=P(point(hover));
  circle(g,...pt,7,ink);circle(g,...pt,4,'white');
  tag(g,...pt,name(hover),'white',ink,w,h,pt[1]>h/2);
 }
}
G.Atlas={XY,blue,red,ink,green,fit,coord,background,lines,animate,timeline,name,point};
})(globalThis);
