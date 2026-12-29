'use strict';
(() => {
  const el = id => document.getElementById(id);
  const local = new Intl.DateTimeFormat('sv-SE',{
    timeZone:'Europe/Stockholm', hour:'2-digit',minute:'2-digit',second:'2-digit'
  });
  const clock = t => local.format(new Date(t*1000));
  const duration = s => Math.floor(s/60)+' min '+s%60+' s';
  let board, request, station, searchProvider;

  function status(){
    if(!board.fetched){
      el('boardstatus').textContent='Saved example · 30 Dec 2026 · Stockholm time';
      return;
    }
    const age = Math.max(0, Math.floor(Date.now()/1000)-board.fetched);
    const stale = age>120;
    el('boardstatus').textContent=(stale?'Out of date · Refresh to update':'Retrieved '+clock(board.fetched))+
      ' · '+(board.provider==='sl'?'SL':'Trafiklab')+' · Stockholm time';
    el('boardstatus').classList.toggle('warn',stale);
  }

  function adjust(){
    const a=board.incoming[+el('incoming').value], b=board.departures[+el('outgoing').value];
    const walk=+el('walkLive').value, hold=+el('holdLive').value;
    for(const key of ['walk','hold']){
      const input=el(key+'Live');
      el(key+'Text').textContent=duration(+input.value);
      input.style.setProperty('--f',100*input.value/input.max+'%');
    }
    const box=el('margin');
    if(!a || !b || a===b || (a.trip && a.trip===b.trip)){
      box.textContent='Select two different services.';
      return;
    }
    const margin=b.at+hold-a.at-walk;
    const result=document.createElement('strong');
    result.className=margin>=0?'good':'warn';
    result.textContent=duration(Math.abs(margin))+(margin>=0?' to spare':' too late');
    const detail=document.createElement('p');
    detail.textContent='Ready at '+clock(a.at+walk)+'. Connection at '+clock(b.at+hold)+'.'+
      (a.updated&&b.updated?'':' Includes scheduled times.')+
      (hold?' The hold is an experiment only.':'');
    box.replaceChildren(result,detail);
  }

  function draw(data, name){
    board=data;
    const proxy=board.provider==='sl';
    board.incoming=proxy?board.departures:board.arrivals;
    el('notice').textContent='';
    el('boardname').textContent=name;
    el('boardstatus').classList.remove('warn');
    el('refresh').hidden=!board.fetched;
    status();
    const tbody=el('departures');
    tbody.replaceChildren();
    for(const d of board.departures){
      const row=tbody.insertRow();
      const line=document.createElement('span');
      line.className='line';
      line.textContent=d.line;
      row.insertCell().append(line);
      for(const value of [d.place,d.platform||'–',clock(d.scheduled),d.updated?clock(d.at):'–']){
        row.insertCell().textContent=value;
      }
    }
    if(!board.departures.length){
      const cell=tbody.insertRow().insertCell();
      cell.colSpan=5;
      cell.textContent='No upcoming departures available.';
    }
    el('planner').hidden=!board.incoming.length||!board.departures.length;
    el('basis').textContent=el('planner').hidden?'Both services need available times.':
      proxy?'SL supplies departures. Use the first departure as a proxy for when you start walking.':
      'Compare an arrival and a departure at this stop group. Allow time between platforms.';
    el('inLabel').textContent=proxy?'Start walking at departure':'Incoming arrival';
    for(const [id,rows] of [['incoming',board.incoming],['outgoing',board.departures]]){
      const options=rows.map((d,i)=>new Option(clock(d.at)+' · '+d.line+' · '+d.place+
        (d.platform?' · '+d.platform:'')+(d.updated?'':' (schedule)'),String(i)));
      el(id).replaceChildren(...options);
    }
    if(!el('planner').hidden){
      const first=board.incoming[0];
      const next=board.departures.findIndex(d=>d.at>first.at && (!first.trip||d.trip!==first.trip));
      el('outgoing').selectedIndex=Math.max(0,next);
      adjust();
    }
    el('credit').replaceChildren();
    const link=document.createElement('a');
    link.href=proxy?'https://www.trafiklab.se/api/other-apis/sl/transport/':'https://www.trafiklab.se/api/our-apis/trafiklab-realtime-apis/';
    link.textContent=proxy?'SL Transport via Trafiklab.se':'Trafiklab.se';
    el('credit').append('Data from ',link,'. TransitMind filters services and calculates transfer margins.');
    if(!proxy){
      const license=document.createElement('a');
      license.href='https://creativecommons.org/licenses/by/4.0/';
      license.textContent='CC BY 4.0';
      el('credit').append(' ',license);
    }
  }

  function sample(){
    request?.abort();
    request=null;
    station=null;
    el('stationResults').hidden=true;
    draw({provider:'sl',departures:SLUSSEN,arrivals:[]},'Slussen · Stockholm');
  }

  async function get(path, done){
    request?.abort();
    const active=new AbortController();
    request=active;
    const help='Run the TransitMind API and open its home page to access live data.';
    if(location.protocol==='file:'){
      el('notice').textContent=help;
      return;
    }
    el('notice').textContent='Requesting station data…';
    const timer=setTimeout(()=>active.abort(),16000);
    try{
      const response=await fetch(path,{signal:active.signal,cache:'no-store'});
      const data=await response.json();
      if(active!==request || active.signal.aborted)return;
      if(!response.ok){
        el('notice').textContent=typeof data.detail==='string'?data.detail:'Check the stop name and try again.';
        return;
      }
      el('notice').textContent='';
      done(data);
    }catch{
      if(active===request)el('notice').textContent='Unable to refresh. The displayed board is unchanged. '+help;
    }finally{
      clearTimeout(timer);
    }
  }

  function load(provider,stop,name){
    get('/live/board?'+new URLSearchParams({provider,stop}),data=>{
      station=[provider,stop,name];
      draw(data,name);
    });
  }
  el('searchStation').onsubmit=e=>{
    e.preventDefault();
    el('stationResults').hidden=true;
    searchProvider=el('provider').value;
    get('/live/stops?'+new URLSearchParams({provider:searchProvider,q:el('station').value.trim()}),matches=>{
      if(!matches.length){
        el('notice').textContent='No matches. Try another station name.';
        return;
      }
      el('matches').replaceChildren(...matches.map(s=>new Option(s.name,s.id)));
      el('stationResults').hidden=false;
    });
  };
  el('provider').onchange=()=>{
    request?.abort();
    request=null;
    el('stationResults').hidden=true;
    el('notice').textContent='';
    el('station').placeholder=el('provider').value==='sl'?'Try Odenplan':'Try Växjö station';
  };
  el('openStop').onclick=()=>{
    const option=el('matches').selectedOptions[0];
    if(option)load(searchProvider,option.value,option.text);
  };
  el('slNow').onclick=()=>load('sl','9192','Slussen · Stockholm');
  el('refresh').onclick=()=>{if(station)load(...station)};
  el('sample').onclick=sample;
  for(const id of ['incoming','outgoing','holdLive','walkLive'])el(id).oninput=adjust;
  sample();
  setInterval(status,15000);
})();
