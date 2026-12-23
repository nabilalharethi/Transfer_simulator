"""Public CC0 Kronoberg feed archive, pinned to a single revision."""
import datetime as dt, sys, subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
ROOT=Path(__file__).resolve().parents[1]
HF="https://huggingface.co/datasets/Traumenteize/kronoberg-transit-punctuality/resolve/737c35037b81e603e90ba4928e1cc18a25903900/data/"
DATES=[str(dt.date(2026,9,1)+dt.timedelta(days=i)) for i in range(71)]
def fetch(dest):
    dest.mkdir(exist_ok=True,parents=True)
    def get(pair):
        day,table=pair
        p=dest/f'{day}_{table}.parquet'
        if p.exists():return
        temp=p.with_suffix('.partial')
        url=HF+f'{table}/service_date={day}/part-0.parquet'
        subprocess.run(['curl','-fsSL','--max-time','90','--retry','2',url,'-o',str(temp)],check=True)
        with temp.open('rb') as f:
            assert f.read(4)==b'PAR1';f.seek(-4,2);assert f.read()==b'PAR1'
        temp.replace(p)
        print(p.name,p.stat().st_size,flush=True)
    pairs=[(d,t) for d in DATES for t in ['stop_events','routes','stops','trips']]
    with ThreadPoolExecutor(6) as pool:list(pool.map(get,pairs))
if __name__=='__main__':fetch(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'raw')
