"""Run from the root with python -m unittest discover -s tests."""
import json,subprocess,unittest,asyncio
from httpx import ASGITransport,AsyncClient
from api import app,CASES
class Replay(unittest.IsolatedAsyncioTestCase):
    async def test_api(self):
        client=AsyncClient(transport=ASGITransport(app=app),base_url='http://test')
        self.addAsyncCleanup(client.aclose)
        self.assertEqual(len((await client.get('/cases')).json()),36)
        self.assertEqual((await client.get('/metrics')).json()['overall']['n'],235998)
        for invalid in [dict(case_id=-1),dict(hold_s=45),dict(hold_s=210),dict(walk_s=0),dict(transferring=0),dict(onboard='1'),dict(unknown=0)]:
            self.assertEqual((await client.post('/simulate',json=invalid)).status_code,422)
        oracle=iter(json.loads(await asyncio.to_thread(subprocess.check_output,['node','tests/check.cjs','--json'])))
        for k in range(len(CASES)):
            for extra in [0,30,300]:
                resp=await client.post('/simulate',json={'case_id':k,'hold_s':120,'extra_delay_s':extra})
                self.assertEqual(resp.status_code,200)
                z=resp.json()
                got=[z['forecast_delay_s'],*z['interval80_s'],z['lowest_cost']['hold_s'],z['selected']['miss_risk'],z['selected']['passenger_minutes'],*z['explanation'].values()]
                for a,b in zip(got,next(oracle),strict=True):self.assertAlmostEqual(a,b,places=7)
