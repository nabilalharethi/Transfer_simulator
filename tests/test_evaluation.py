"""Reproduce the two offline studies from the bundled data, without fitting the network."""
import json
import os
import subprocess
import sys
import tempfile
import unittest

import numpy as np

from forecast import ROOT, read, grid
from pipeline.calibrate import fit


class Evaluation(unittest.TestCase):
    def test_calendar_boundary(self):
        day = np.repeat(np.arange(51, 57), 1000)
        h = np.tile(np.arange(1, 9), len(day)//8)
        residual = np.arange(len(day), dtype=float)
        before = fit(day, h, residual, 55)
        residual[(day < 52) | (day >= 55)] = 1e6
        self.assertEqual(before, fit(day, h, residual, 55))
        self.assertLess(max(before[-1]), 4000)
        self.assertGreater(min(before[0]), 999)

    def test_rebuild_rolling_intervals(self):
        # Bound BLAS threads on machines with many logical cores.
        code = """from pipeline.calibrate import evaluate
from forecast import ROOT, read
import numpy as np
new = evaluate(np.load(ROOT/'data/visits.npz')['rows'])
old = read('calibration.js')
for day, knots in new['days'].items():
    np.testing.assert_allclose(knots, old['days'][day], atol=2e-6)
for field in ('coverage', 'width'):
    assert abs(new['stats']['overall'][field]-old['stats']['overall'][field]) < .0002
"""
        subprocess.run([sys.executable,'-c',code],check=True,cwd=ROOT,
                       env={**os.environ,'OPENBLAS_NUM_THREADS':'1','MKL_NUM_THREADS':'1'})
        cal = read('calibration.js')
        self.assertEqual(cal['stats'],json.loads((ROOT/'results/calibration.json').read_text()))
        self.assertEqual(len(cal['days']),16)
        for day in cal['days']:
            for h in range(1,9):
                z = grid(cal, day, h)
                self.assertEqual(len(z),501)
                self.assertTrue(np.all(np.diff(z)>=0))

    def test_all_eligible_connections(self):
        with tempfile.TemporaryDirectory() as path:
            subprocess.run([sys.executable,'pipeline/scenarios.py',path],cwd=ROOT,check=True)
            js = """const {backtest,score} = require('./pipeline/backtest.cjs');
const assert = require('node:assert/strict');
const {cases} = require(process.argv[1]);
const c=cases[0];
assert.equal(score(c).results.model.hold, score({...c,recorded:9999,outRecorded:9999}).results.model.hold);
const cutoff = c.b[0][5] - c.a.at(-1)[5] - 90;
assert.equal(score({...c,recorded:cutoff}).results.on_time.miss,0);
assert.equal(score({...c,recorded:cutoff+1}).results.on_time.miss,1);
console.log(JSON.stringify(backtest(cases)));
"""
            report = json.loads(subprocess.check_output(['node','-e',js,path+'/choices.json'],cwd=ROOT))
        self.assertEqual(report,read('policy.js'))
        self.assertEqual(report,json.loads((ROOT/'results/policy.json').read_text()))
        self.assertEqual(report['overall']['n'],2096)
        self.assertEqual(sum(r['n'] for r in report['groups']),2096)
