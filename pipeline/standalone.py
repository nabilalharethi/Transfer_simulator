"""Pack the static demo into one offline HTML file."""
from pathlib import Path
import base64,re,sys
ROOT=Path(__file__).resolve().parents[1]
src=ROOT/'dist'
def uri(p):
    mime={'.ttf':'font/ttf','.woff':'font/woff','.svg':'image/svg+xml','.txt':'text/plain'}[p.suffix]
    return 'data:'+mime+';base64,'+base64.b64encode(p.read_bytes()).decode()
def read(p):return (src/p).read_text(encoding='utf-8')
def bundle(path):
    html=read('index.html')
    css=re.sub(r'url\((fonts/[^)]+)\)',lambda m:'url('+uri(src/m[1])+')',read('style.css'))
    html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
    scripts=re.findall(r'<script defer src="([^"]+)"></script>',html)
    assert scripts and len(scripts)==len(set(scripts))
    html=re.sub(r'<script defer src="([^"]+)"></script>','',html)
    code=''.join('<script>'+read(f)+'</script>' for f in scripts)
    notices='\n'.join(f.read_text(encoding='utf-8') for f in sorted((src/'fonts').glob('*.txt')))
    html=html.replace('</body>',code+'<script type="text/plain" id="licenses">'+notices+'</script></body>')
    assert html.count('</script>')==len(scripts)+1 and 'url(fonts/' not in html
    path.write_text(html,encoding='utf-8')
if __name__=='__main__':bundle(Path(sys.argv[1]) if len(sys.argv)>1 else ROOT/'TransitMind.html')
