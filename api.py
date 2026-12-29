"""Local FastAPI adapter over the same frozen graph embeddings as the offline demo."""
from forecast import M, ROOT, read, predict
from fastapi.staticfiles import StaticFiles
from live import router
import numpy as np
from fastapi import FastAPI
from pydantic import BaseModel,ConfigDict,Field

CALIBRATION = read('calibration.js')
POLICY = read('policy.js')
CASES = read('routes.js')['cases']
app=FastAPI(title="TransitMind",version="2.0",description="Swedish station boards and historical Växjö bus experiments. All transfer outcomes are simulated.")

class Request(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True)
    case_id:int=Field(default=0,ge=0,lt=len(CASES))
    hold_s:int=Field(default=0,ge=0,le=180,multiple_of=30)
    extra_delay_s:int=Field(default=0,ge=0,le=300,multiple_of=30)
    walk_s:int=Field(default=90,ge=30,le=240,multiple_of=15)
    transferring:int=Field(default=8,ge=1,le=40)
    onboard:int=Field(default=26,ge=1,le=70)

@app.get('/evaluation')
def evaluation():
    return dict(rolling=CALIBRATION['stats'],window_days=CALIBRATION['window'],policy=POLICY)


def explain(rows,delay,median,margin,slack):
    base = predict(rows,0,CALIBRATION)[0]
    observed = predict(rows,rows[0][6],CALIBRATION)[0]
    offset = -3600 if rows[0][5] >= 3600 else 3600
    shifted = [[*r[:5],r[5]+offset,*r[6:]] for r in rows]
    return dict(on_time_s=base,observed_effect_s=observed-base,extra_effect_s=median-observed,
                time_shift_s=offset,shifted_forecast_s=predict(shifted,delay,CALIBRATION)[0],
                margin_s=float(margin),allowable_delay_s=slack)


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
    median,dist=predict(rows,delay,CALIBRATION)
    ready=np.maximum(rows[-1][5]+dist,rows[0][5]+delay)+q.walk_s
    depart=c['b'][0][5]
    plans=[]
    for h in range(0,181,30):
        miss=float(np.mean(ready>depart+h))
        cost=(q.onboard*h+q.transferring*((1-miss)*h+miss*(c['next']-depart)))/60
        plans.append(dict(hold_s=h,miss_risk=miss,passenger_minutes=cost))
    return dict(case_id=q.case_id,forecast_delay_s=median,interval80_s=[float(dist[50]),float(dist[450])],
                calibration='rolling',explanation=explain(rows,delay,median,depart+q.hold_s-ready[250],
                                                         depart+q.hold_s-rows[-1][5]-q.walk_s),
                selected=plans[q.hold_s//30],lowest_cost=min(plans,key=lambda p:p['passenger_minutes']),
                plans=plans,next_bus_miss_risk=float(np.mean(ready>c['next'])),
                assumptions="Scheduled outbound departure plus hold. Feeder departure proxies arrival. Penalty capped at next scheduled bus.")


app.include_router(router)
app.mount('/', StaticFiles(directory=ROOT / 'dist', html=True), name='simulator')
