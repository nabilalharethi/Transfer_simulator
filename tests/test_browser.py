"""Exercise the actual standalone app in Chrome where installed, including Ubuntu CI."""
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from pipeline.standalone import bundle

CHROME = shutil.which('google-chrome') or shutil.which('google-chrome-stable')
CHECK = """
<script>
const check=(condition, message)=>{if(!condition)throw Error(message)};
try {
  const get=id=>document.getElementById(id);
  const show=target=>{
    location.hash=target;
    window.dispatchEvent(new Event('hashchange'));
  };
  check(get('risk').textContent.endsWith('%'),'simulator');
  get('apply').click();
  check(+get('hold').value>0,'plan');
  check(get('effects').children.length===4,'explanation');
  check(get('forecastChart').querySelectorAll('svg').length===1,'median timeline');
  show('report');
  check(get('corridors').children.length===12,'corridors');
  get('corridors').firstChild.click();
  check(get('policyGroup').value==='4','ranked corridor');
  check(document.documentElement.scrollWidth<=window.innerWidth,'report overflow');
  check(get('policies').rows.length===4,'policies');
  get('policyGroup').value='0';
  get('policyGroup').dispatchEvent(new Event('change'));
  check(get('policyResult').textContent.includes('405'),'route selection');
  show('live');
  check(get('margin').textContent.includes('8 s to spare'),'Slussen estimate');
  check(get('optionsLive').children.length===7,'hold comparisons');
  get('walkLive').value='150';
  get('walkLive').dispatchEvent(new Event('input'));
  check(get('margin').textContent.includes('22 s too late'),'transfer margin');
  get('testHold').click();
  check(get('margin').textContent.includes('8 s to spare'),'hold');
  get('optionsLive').firstChild.click();
  check(+get('holdLive').value===0,'compare hold');
  get('showSL').click();
  check(get('departures').rows.length===10,'SL station board');
  get('outgoing').selectedIndex=0;
  get('outgoing').dispatchEvent(new Event('input'));
  check(get('comparisons').hidden,'same service');
  get('sample').click();
  check(get('setup').textContent.includes('API') && get('searchStation').hidden,'offline guidance');
  check(document.documentElement.scrollWidth<=window.innerWidth,'board overflow');
  show('sim');
  document.body.appendChild(document.createElement('output')).textContent='BROWSER_PASSED';
} catch(error) {
  document.body.textContent='BROWSER_ERROR '+String(error);
}
</script>
"""


class Browser(unittest.TestCase):
    @unittest.skipUnless(CHROME, 'Google Chrome is optional outside Ubuntu CI')
    def test_standalone(self):
        for width in (1366,390):
            with tempfile.TemporaryDirectory() as tmp:
                html = Path(tmp)/'demo.html'
                bundle(html)
                html.write_text(html.read_text().replace('</body>',CHECK+'</body>'))
                run = subprocess.run([CHROME,'--headless','--disable-gpu','--disable-dev-shm-usage',
                    '--no-first-run','--disable-background-networking','--user-data-dir='+tmp+'/profile',
                    '--window-size='+str(width)+',900','--dump-dom',html.as_uri()],
                    capture_output=True,text=True,timeout=45)
                tail = run.stdout[-240:] or run.stderr[-520:]
                self.assertIn('>BROWSER_PASSED',tail)
                print('Standalone browser checks passed at width',width)
