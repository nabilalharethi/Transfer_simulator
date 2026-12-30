'use strict';
// Each event uses the same horizontal scale. Labels stay outside the plot,
// including for near misses, simultaneous departures and overnight transfers.
globalThis.transferChart = function(root, {start, walk, depart, hold, clock, first, last}) {
  const ready=start+walk, leave=depart+hold, margin=leave-ready;
  const min=Math.min(start,depart), max=Math.max(ready,leave);
  const x=t=>18+444*(t-min)/Math.max(1,max-min);
  const a=x(start), b=x(ready), c=x(leave), d=x(depart);
  const tint=margin>=0?'#64edc4':'#ff967e';
  const span=s=>[s>=60?Math.floor(s/60)+' min':'',s%60||!s?s%60+' s':''].filter(Boolean).join(' ');
  const verdict=margin===0?'Exactly on time':span(Math.abs(margin))+(margin>0?' to spare':' too late');
  root.innerHTML=`
    <div class="trip-title"><small>Transfer margin</small><strong></strong></div>
    <svg viewBox="0 0 480 216" class="trip-chart" aria-hidden="true">
      <g stroke="#324665" stroke-width="1">
        ${Array.from({length:7},(_,i)=>`<path d="M${18+74*i} 12V202"/>`).join('')}
        <path d="M18 32H462 M18 108H462 M18 184H462"/>
      </g>
      <path d="M${a} 32V108H${b}" stroke="#98b9ff" stroke-width="5" stroke-dasharray="3 10" fill="none"/>
      <path d="M${b} 108V146H${c}V184" stroke="${tint}" stroke-width="4" fill="none"/>
      <path d="M${d} 184H${c}" stroke="#ffc96b" stroke-width="6" fill="none"/>
      ${hold?`<circle cx="${d}" cy="184" r="6" fill="#172642" stroke="#ffc96b" stroke-width="3"/>`:''}
      <circle cx="${a}" cy="32" r="10" stroke="#98b9ff" stroke-width="5" fill="#172642"/>
      <circle cx="${b}" cy="108" r="10" stroke="${tint}" stroke-width="5" fill="#172642"/>
      <circle cx="${c}" cy="184" r="10" stroke="#ffc96b" stroke-width="5" fill="#172642"/>
    </svg>
    <div class="trip-scale" aria-hidden="true"><span>${clock(min)}</span><span>${clock(max)}</span></div>
    <div class="trip-rows"></div>`;
  const result=root.querySelector('strong');
  result.textContent=verdict;
  result.style.color=tint;
  const rows=root.querySelector('.trip-rows');
  for(const [name,time,color] of [[first,start,'#98b9ff'],['Ready after '+span(walk),ready,tint],[last+(hold?' (+'+span(hold)+')':''),leave,'#ffc96b']]){
    const row=document.createElement('div'), dot=document.createElement('i'), value=document.createElement('b');
    dot.style.backgroundColor=color;
    value.textContent=clock(time);
    row.append(dot, name, value);
    rows.append(row);
  }
  // Place visible labels directly beside their points, on the roomier side.
  const svg=root.querySelector('svg');
  // Keep the hold segment and its original departure marker visible.
  const leaveLabel = hold && c>=240 && c-d<114 ? d : c;
  for(const [point,y,label] of [[a,32,'Start'],[b,108,'Ready'],[leaveLabel,184,'Leaves']]){
    const node=document.createElementNS(svg.namespaceURI,'text');
    const left=label==='Leaves'?c>=240:point>=240;
    node.setAttribute('x',point+(left?-22:22));
    node.setAttribute('y',y+6);
    node.setAttribute('text-anchor',left?'end':'start');
    node.textContent=label;
    svg.append(node);
  }
};
