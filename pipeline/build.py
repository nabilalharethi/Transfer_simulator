"""Reduce daily schedules to the nine Växjö routes. Keep missingness explicit."""
from pathlib import Path
import numpy as np,pandas as pd,sys,json
from fetch import ROOT,DATES
ROUTES={f"9011007000{i}00000":i for i in range(1,10)}
def daily(raw,day):
    def table(name,cols):
        return pd.read_parquet(raw/f"{day}_{name}.parquet",columns=cols)
    events=table('stop_events',['trip_id','route_id','stop_id','stop_sequence','scheduled_departure_utc','delay_s','is_timing_stop','status'])
    trips=table('trips',['trip_id','direction_id'])
    lines=table('routes',['route_id','route_short_name'])
    stops=table('stops',['stop_id','stop_name','stop_lat','stop_lon'])
    z=events.loc[events.route_id.isin(ROUTES)].copy()
    assert len(z)>1000 and all(ROUTES[i]==int(n) for i,n in lines.itertuples(index=False) if i in ROUTES)
    z=z.merge(trips,on='trip_id',validate='m:1').merge(stops,on='stop_id',validate='m:1').sort_values(['trip_id','stop_sequence'])
    assert z.stop_name.notna().all() and z.scheduled_departure_utc.notna().all()
    ts=z.scheduled_departure_utc.dt.tz_localize('UTC').dt.tz_convert('Europe/Stockholm').dt.tz_localize(None)
    z['clock']=(ts-pd.Timestamp(day)).dt.total_seconds().astype(int)
    z['delay']=z.delay_s.where(z.status=='observed',-99999).fillna(-99999).astype(int)
    backwards=z.loc[(z.trip_id==z.trip_id.shift())&(z.clock<z.clock.shift()),'trip_id'].unique()
    if len(backwards):print('Dropped',day,len(backwards),list(backwards[:2]),flush=True)
    return z[~z.trip_id.isin(backwards)]
def build(raw):
    rows=[];stops={};stations=[];offset=0
    for d,day in enumerate(DATES):
        z=daily(raw,day)
        for k,r in z.groupby('stop_name',sort=True):
            if k not in stops:
                stops[k]=len(stops)
                stations.append([k,round(float(r.stop_lon.mean()),6),round(float(r.stop_lat.mean()),6)])
        ids=pd.factorize(z.trip_id)[0]+offset
        rows.append(np.column_stack([np.full(len(z),d),ids,z.route_id.map(ROUTES),z.direction_id,z.stop_name.map(stops),z.clock,z.delay,z.is_timing_stop.astype(int)]).astype(np.int32))
        offset=int(ids.max())+1
        print(day,offset,len(z),flush=True)
    X=np.concatenate(rows)
    assert np.min(np.diff(X[:,5])[np.diff(X[:,1])==0])>=0
    np.savez_compressed(ROOT/'data/visits.npz',rows=X)
    (ROOT/'data/stops.json').write_text(json.dumps(stations,ensure_ascii=False),encoding='utf8')
    print(X.shape,len(stations),np.sum(X[:,6]!=-99999))
if __name__=='__main__':build(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'raw')
