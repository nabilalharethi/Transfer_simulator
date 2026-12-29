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
  show('report');
  check(get('policies').rows.length===4,'policies');
  get('policyGroup').value='0';
  get('policyGroup').dispatchEvent(new Event('change'));
  check(get('policyResult').textContent.includes('405'),'route selection');
  show('live');
  check(get('departures').rows.length>1,'station board');
  check(get('margin').textContent.includes('too late'),'transfer margin');
  get('holdLive').value='180';
  get('holdLive').dispatchEvent(new Event('input'));
  check(get('margin').textContent.includes('to spare'),'hold');
  get('slNow').click();
  check(get('notice').textContent.includes('API'),'offline notice');
  check(document.documentElement.scrollWidth<=window.innerWidth,'board overflow');
  show('sim');
  document.body.textContent='BROWSER_PASSED';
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
