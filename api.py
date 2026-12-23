"""Local FastAPI adapter over the same frozen graph embeddings as the offline demo."""
from pathlib import Path
import math,json
import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel,ConfigDict,Field

HERE=Path(__file__).parent
def read(name):
    source=(HERE/'dist'/name).read_text(encoding="utf-8").strip()
    return json.loads(source.split('=',1)[1].removesuffix(';'))
M=read('model.js')
CASES=read('routes.js')['cases']
WEIGHTS=[(np.array(l['w']),np.array(l['b'])) for l in M['layers']]
app=FastAPI(title="TransitMind",version="1.0",description="Historical Växjö bus experiments. All transfer outcomes are simulated.")

class Request(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    case_id:int=Field(default=0,ge=0,lt=len(CASES))
    hold_s:int=Field(default=0,ge=0,le=180,multiple_of=30)
    extra_delay_s:int=Field(default=0,ge=0,le=300,multiple_of=30)
    walk_s:int=Field(default=90,ge=30,le=240,multiple_of=15)
    transferring:int=Field(default=8,ge=1,le=40)
    onboard:int=Field(default=26,ge=1,le=70)

def predict(rows,delay):
    h=len(rows)-1
    d,_,line,way,stop,t,_,timing=rows[0]
    target=rows[-1]
    theta=t*math.pi/43200
    run=(target[5]-t)/60
    day=(d+1)%7
    x=np.array([max(-600,min(delay,1200))/300,max(0,min(delay,240))/120,
        math.sin(theta),math.cos(theta),math.sin(2*theta),math.cos(2*theta),
        day>=5,day==6,way,timing,target[7],h/8,run/12,run/h-1,
        (rows[1][5]-t)/90,(target[5]-rows[-2][5])/90,
        *(line==k for k in range(1,10)),*M['emb'][stop],*M['emb'][target[4]]],float)
    for k,(w,b) in enumerate(WEIGHTS):
        x=w@x+b
        if k<len(WEIGHTS)-1:x=x/(1+np.exp(-x))
    m=delay+120*x[0]
    lo,hi=120*(.04+np.logaddexp(x[1:],0))
    z=np.array(M['grid'][str(h)])
    return float(m),m+z*np.where(z<0,lo,hi)

@app.get('/cases')
def cases():
    return [dict(case_id=i,date=c['date'],feeder=c['a'][0][2],connector=c['b'][0][2],
                 origin=M['stops'][c['a'][0][4]][0],hub=M['stops'][c['b'][0][4]][0],
                 destination=M['stops'][c['dest']][0]) for i,c in enumerate(CASES)]

@app.get('/metrics')
def metrics():
    return M['metrics']

@app.post('/simulate')
def simulate(q:Request):
    c=CASES[q.case_id];rows=c['a']
    delay=rows[0][6]+q.extra_delay_s
    median,dist=predict(rows,delay)
    ready=np.maximum(rows[-1][5]+dist,rows[0][5]+delay)+q.walk_s
    depart=c['b'][0][5]
    plans=[]
    for h in range(0,181,30):
        miss=float(np.mean(ready>depart+h))
        cost=(q.onboard*h+q.transferring*((1-miss)*h+miss*(c['next']-depart)))/60
        plans.append(dict(hold_s=h,miss_risk=miss,passenger_minutes=cost))
    return dict(case_id=q.case_id,forecast_delay_s=median,interval80_s=[float(dist[50]),float(dist[450])],
                selected=plans[q.hold_s//30],lowest_cost=min(plans,key=lambda p:p['passenger_minutes']),
                plans=plans,next_bus_miss_risk=float(np.mean(ready>c['next'])),
                assumptions="Scheduled outbound departure plus hold. Feeder departure proxies arrival. Penalty capped at next scheduled bus.")
