"""Generate dated transfer candidates. Use scheduled headways to the next service with the same destination."""
from fetch import ROOT,DATES
from pathlib import Path
import json,numpy as np,sys
def main():
    s=json.loads((ROOT/'data/stops.json').read_text(encoding='utf8'))
    r=np.load(ROOT/'data/visits.npz')['rows']
    stop={n:k for k,(n,*_) in enumerate(s)}
    ends=np.r_[np.where(np.diff(r[:,1]))[0],len(r)-1]
    tests=r[:,0]>=55
    # Incoming line and direction, outbound line and direction, station and lookahead.
    specs=[(3,1,4,1,'Växjö station',7),(5,0,7,0,'Stortorget',6),(4,0,1,1,'Växjö station',6),
           (7,1,5,1,'Stortorget',7),(1,1,8,0,'Vingavägen',5),(1,0,2,1,'Stortorget',6),
           (6,1,1,1,'Växjö station',6),(9,1,4,0,'Växjö station',5),(8,1,7,1,'Hovshaga C',5),
           (3,1,1,0,'Stortorget',6),(1,1,3,0,'Växjö station',6),(4,1,5,0,'Stortorget',6)]
    cases=[]
    for group,(a,da,b,db,place,h) in enumerate(specs):
        here=(r[:,4]==stop[place])&tests
        incoming=np.where(here&(r[:,2]==a)&(r[:,3]==da))[0]
        outgoing=np.where(here&(r[:,2]==b)&(r[:,3]==db))[0]
        for d in np.unique(r[incoming,0]):
            other=outgoing[r[outgoing,0]==d]
            other=other[np.argsort(r[other,5])]
            if len(other)<2:continue
            for i in incoming[r[incoming,0]==d]:
                first=i-h
                if r[first,1]!=r[i,1] or r[first,6]==-99999 or r[i,6]==-99999:continue
                if not (6*3600<r[first,5]<20*3600 and -40<r[first,6]<401):continue
                if a==3 and s[r[first,4]][0]!='Linnéuniversitetet':continue
                ix=np.searchsorted(r[other,5],r[i,5]+100)
                if ix+1>=len(other):continue
                j=other[ix];n=other[ix+1];last=ends[r[j,1]]
                if r[j,5]-r[i,5]>490 or last-j<4:continue
                if r[ends[r[n,1]],4]!=r[last,4] or not 540<=r[n,5]-r[j,5]<=3600:continue
                if r[first,5]+r[first,6]>r[j,5]-180:continue
                aa=r[first:i+1].copy();bb=r[j:min(last+1,j+9)].copy()
                aa[1:,6]=-99999;bb[:,6]=-99999
                cases.append(dict(group=group,date=DATES[d],a=aa.tolist(),b=bb.tolist(),dest=int(r[last,4]),next=int(r[n,5]),
                    recorded=int(r[i,6]),outRecorded=int(r[j,6])))
    net=[]
    for line in range(1,10):
        edge=(r[1:,1]==r[:-1,1])&(r[1:,2]==line)&(r[1:,0]<41)
        net.append(np.unique(np.sort(np.stack([r[:-1,4][edge],r[1:,4][edge]],1),1),axis=0).tolist())
    out=Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'raw'
    out.mkdir(exist_ok=True,parents=True)
    (out/'choices.json').write_text(json.dumps(dict(net=net,cases=cases),separators=(',',':')))
if __name__=='__main__':main()
