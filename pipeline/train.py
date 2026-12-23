"""Directed graph neural network for multi-horizon quantiles of departure delay."""
import json,csv,time
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from fetch import ROOT,DATES
torch.set_num_threads(3)
torch.manual_seed(31)

def graph(rows,n):
    same=(rows[1:,1]==rows[:-1,1])&(rows[1:,0]<41)
    edge=np.zeros((n,n),'float32')
    edge[rows[:-1,4][same],rows[1:,4][same]]=1
    norm=lambda a:a/np.maximum(a.sum(1,keepdims=True),1)
    return torch.tensor(norm(edge)),torch.tensor(norm(edge.T))

def features(rows,i,j):
    d,trip,line,way,stop,t,delay,timing=rows[i].T
    target=rows[j]
    h=j-i
    clock=t*np.pi/43200
    run=(target[:,5]-t)/60
    weekday=(d+1)%7
    z=[np.clip(delay,-600,1200)/300,np.maximum(delay,0).clip(0,240)/120,
       np.sin(clock),np.cos(clock),np.sin(2*clock),np.cos(2*clock),
       weekday>=5,weekday==6,way,timing,target[:,7],h/8,run/12,run/h-1,
       (rows[i+1,5]-t)/90,(target[:,5]-rows[j-1,5])/90]
    z.extend(line==k for k in range(1,10))
    return np.column_stack(z).astype('float32')

def examples(r):
    # Draw once per origin before testing label availability.
    h=np.random.default_rng(2026).integers(1,9,len(r))
    i=np.arange(len(r));j=np.minimum(i+h,len(r)-1)
    ok=(r[i,1]==r[j,1])&(j==i+h)&(r[i,6]!=-99999)&(r[j,6]!=-99999)
    return i[ok],j[ok]

class Transit(nn.Module):
    def __init__(self,n,forward,back):
        super().__init__()
        self.register_buffer('outgoing',forward);self.register_buffer('incoming',back)
        self.E=nn.Parameter(torch.randn(n,12)*.12)
        self.msg=nn.Linear(36,16)
        self.net=nn.Sequential(nn.Linear(57,64),nn.SiLU(),nn.Linear(64,48),nn.SiLU(),nn.Linear(48,3))
    def stops(self):
        return torch.tanh(self.msg(torch.cat([self.E,self.incoming@self.E,self.outgoing@self.E],1)))
    def forward(self,x,u,v):
        table=self.stops()
        z=self.net(torch.cat([x,table[u],table[v]],1))
        m=z[:,0];lo=F.softplus(z[:,1])+.04;hi=F.softplus(z[:,2])+.04
        return torch.stack([m-lo,m,m+hi],1)

def quantile_loss(q,y):
    err=y[:,None]-q
    return (err*torch.tensor([.1,.5,.9])-err.clamp_max(0)).mean()

def train(r,sites,i,j,epochs=15):
    X=torch.from_numpy(features(r,i,j));u=torch.LongTensor(r[i,4]);v=torch.LongTensor(r[j,4])
    y=torch.tensor((r[j,6]-r[i,6])/120,dtype=torch.float32)
    train=np.flatnonzero(r[i,0]<41);val=np.flatnonzero((r[i,0]>=41)&(r[i,0]<55))
    assert np.array_equal(train,np.arange(len(train)))
    model=Transit(len(sites),*graph(r,len(sites)))
    opt=torch.optim.AdamW(model.parameters(),lr=.004,weight_decay=.002)
    best=float('inf');epoch_best=0
    for epoch in range(epochs):
        start=time.time()
        if epoch in [9,13]:opt.param_groups[0]['lr']*=.4
        for ix in torch.randperm(len(train)).split(4096):
            ix=ix+int(train[0])
            opt.zero_grad(set_to_none=True)
            loss=quantile_loss(model(X[ix],u[ix],v[ix]),y[ix])
            loss.backward();opt.step()
        with torch.no_grad():
            ix=torch.tensor(val)
            pred=model(X[ix],u[ix],v[ix])
            loss=quantile_loss(pred,y[ix]).item()
            if loss<best:
                best=loss;state={k:t.clone() for k,t in model.state_dict().items()};epoch_best=epoch+1
            print(epoch+1,round(loss,5),round((pred[:,1]-y[ix]).abs().mean().item()*120,2),round(time.time()-start,1),flush=True)
    model.load_state_dict(state)
    with torch.no_grad():
        pred=torch.cat([model(X[idx],u[idx],v[idx]) for idx in torch.arange(len(i)).split(50000)]).numpy()*120+r[i,6,None]
    return model,pred,epoch_best

def report(r,sites,i,j,model,pred,best):
    d=r[i,0];h=j-i;target=r[j,6];base=r[i,6]
    train=d<41;val=(d>=41)&(d<55);test=d>=55
    m=pred[:,1];low=m-pred[:,0];high=pred[:,2]-m
    z=(target-m)/np.where(target<m,low,high)
    grid={};p10=np.zeros(len(i));p90=p10.copy()
    for k in range(1,9):
        idx=(h==k)
        draws=np.quantile(z[idx&val],(np.arange(501)+.5)/501)
        grid[k]=draws.round(6).tolist()
        p10[idx]=m[idx]+draws[50]*low[idx]
        p90[idx]=m[idx]+draws[450]*high[idx]
    def metrics(ix):
        mean=lambda t:round(float(np.mean(t[ix])),4)
        return dict(n=int(ix.sum()),mae=mean(abs(m-target)),persistent=mean(abs(base-target)),
                    schedule=mean(abs(target)),coverage=mean((p10<=target)&(target<=p90)),width=mean(p90-p10))
    summary=dict(epochs=best,visits=len(r),observed=int(sum(r[:,6]!=-99999)),stops=len(sites),
                 edges=int(torch.count_nonzero(model.outgoing)),trips=int(r[-1,1])+1,
                 split=[int(xx.sum()) for xx in (train,val,test)],overall=metrics(test),
                 horizons=[metrics(test&(h==k)) for k in range(1,9)],
                 lines=[metrics(test&(r[i,2]==k)) for k in range(1,10)])
    print(summary['split'],summary['overall'])
    (ROOT/'results/metrics.json').write_text(json.dumps(summary,indent=2)+'\n')
    with open(ROOT/'results/daily.csv','w') as f:
        out=csv.DictWriter(f,fieldnames=['service_date',*summary['overall']],lineterminator='\n');out.writeheader()
        for k in range(55,len(DATES)):out.writerow(dict(service_date=DATES[k],**metrics(d==k)))
    vals=lambda t:t.detach().double().numpy().round(8).tolist()
    layers=[dict(w=vals(l.weight),b=vals(l.bias)) for l in model.net if isinstance(l,nn.Linear)]
    obj=dict(emb=vals(model.stops()),layers=layers,grid=grid,metrics=summary,stops=sites)
    (ROOT/'dist/model.js').write_text('globalThis.NET='+json.dumps(obj,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
    ids=np.random.default_rng(44).choice(np.flatnonzero(test),size=300,replace=False)
    checks=[]
    for q in ids:
        a=i[q];b=j[q]
        checks.append([r[a:b+1].tolist(),pred[q].round(5).tolist(),round(p10[q],4),round(p90[q],4)])
    (ROOT/'tests/parity.json').write_text(json.dumps(checks,separators=(',',':')))

if __name__=='__main__':
    r=np.load(ROOT/'data/visits.npz')['rows']
    sites=json.loads((ROOT/'data/stops.json').read_text(encoding='utf8'))
    i,j=examples(r)
    print(len(i),'samples',flush=True)
    model,pred,epoch=train(r,sites,i,j)
    report(r,sites,i,j,model,pred,epoch)
