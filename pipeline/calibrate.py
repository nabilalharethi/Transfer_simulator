"""Rolling, strictly prior-day recalibration of a frozen point predictor."""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from forecast import M, ROOT, forward
from pipeline.fetch import DATES

WINDOW = 3
FIRST_TEST = 55
KNOTS = (np.arange(0, 501, 5) + .5) / 501


def fit(days, horizons, residuals, day):
    prior = (days >= day - WINDOW) & (days < day)
    tables = []
    for h in range(1, 9):
        sample = residuals[prior & (horizons == h)]
        # Keep the frozen fallback for sparse strata.
        if len(sample) < 100:
            tables.append(M['grid'][str(h)][::5])
        else:
            tables.append(np.quantile(sample, KNOTS).round(6).tolist())
    return tables


def evaluate(rows):
    # Recreate train.py's sampling before filtering, including missing targets.
    horizon = np.random.default_rng(2026).integers(1, 9, len(rows))
    i = np.flatnonzero(rows[:, 0] >= FIRST_TEST - WINDOW)
    i = i[i + horizon[i] < len(rows)]
    j = i + horizon[i]
    ok = (rows[i, 1] == rows[j, 1]) & (rows[i, 6] != -99999) & (rows[j, 6] != -99999)
    i, j = i[ok], j[ok]
    days, h, target = rows[i, 0], j - i, rows[j, 6]
    chunks = [forward(rows, ix, ix + horizon[ix], rows[ix, 6])
              for ix in np.array_split(i, 20)]
    median, lo, hi = np.hstack(chunks)
    z = (target - median) / np.where(target < median, lo, hi)
    tables = {}
    left = np.full(len(i), np.nan)
    right = left.copy()
    for day in range(FIRST_TEST, len(DATES)):
        tables[str(day)] = fit(days, h, z, day)
        for k, knots in enumerate(tables[str(day)], 1):
            use = (days == day) & (h == k)
            for dst, value in [(left, knots[10]), (right, knots[90])]:
                dst[use] = median[use] + value * (lo[use] if value < 0 else hi[use])

    def summary(mask):
        covered = (left[mask] <= target[mask]) & (target[mask] <= right[mask])
        return dict(n=int(mask.sum()), coverage=round(float(covered.mean()), 6),
                    width=round(float((right[mask] - left[mask]).mean()), 4))

    test = days >= FIRST_TEST
    assert test.sum() == M['metrics']['overall']['n']
    assert np.isfinite(left[test]).all() and (right[test] >= left[test]).all()
    assert abs(np.abs(median[test]-target[test]).mean() - M['metrics']['overall']['mae']) < .001
    stats = dict(overall=summary(test),
                 horizons=[summary(test & (h == k)) for k in range(1, 9)],
                 lines=[summary(test & (rows[i, 2] == k)) for k in range(1, 10)],
                 daily=[dict(date=DATES[d], **summary(days == d)) for d in range(FIRST_TEST, len(DATES))])
    return dict(window=WINDOW, days=tables, stats=stats)


if __name__ == '__main__':
    data = evaluate(np.load(ROOT / 'data/visits.npz')['rows'])
    (ROOT / 'dist/calibration.js').write_text('globalThis.CALIBRATION=' +
        json.dumps(data, separators=(',', ':')) + ';\n')
    (ROOT / 'results/calibration.json').write_text(json.dumps(data['stats'], indent=2) + '\n')
    print('Original:', M['metrics']['overall'], 'Rolling:', data['stats']['overall'])
