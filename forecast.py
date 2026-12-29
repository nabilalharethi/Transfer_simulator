"""Vectorized inference from the published browser weights. No training runtime needed."""
import json
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent


def read(name):
    source = (ROOT / 'dist' / name).read_text(encoding="utf-8").strip()
    return json.loads(source.split('=', 1)[1].removesuffix(';'))


M = read('model.js')
EMBEDDINGS = np.array(M['emb'])
WEIGHTS = [(np.array(layer['w']), np.array(layer['b'])) for layer in M['layers']]


def forward(rows, i, j, delay):
    """Return median, lower scale and upper scale. Only the origin delay is observed."""
    d, _, line, way, stop, t, _, timing = rows[i].T
    target = rows[j]
    h = j - i
    theta = t * np.pi / 43200
    run = (target[:, 5] - t) / 60
    day = (d + 1) % 7
    x = np.column_stack([
        delay.clip(-600, 1200) / 300, delay.clip(0, 240) / 120,
        np.sin(theta), np.cos(theta), np.sin(2 * theta), np.cos(2 * theta),
        day >= 5, day == 6, way, timing, target[:, 7], h / 8, run / 12,
        run / h - 1, (rows[i+1, 5] - t) / 90, (target[:, 5] - rows[j-1, 5]) / 90,
        *(line == k for k in range(1, 10)), EMBEDDINGS[stop], EMBEDDINGS[target[:, 4]]
    ])
    for k, (w, b) in enumerate(WEIGHTS):
        x = x @ w.T + b
        if k < len(WEIGHTS) - 1:
            x = x / (1 + np.exp(-x))
    lo, hi = 120 * (.04 + np.logaddexp(x[:, 1:], 0)).T
    return delay + 120 * x[:, 0], lo, hi


def grid(calibration, day, horizon):
    tables = calibration.get('days', {}).get(str(day))
    if tables is None:
        return np.array(M['grid'][str(horizon)])
    # Knots correspond to indices 0, 5, ..., 500 of the original probability grid.
    return np.interp(np.arange(501), np.arange(0, 501, 5), tables[horizon-1])


def predict(rows, delay, calibration):
    h = len(rows) - 1
    m, lo, hi = forward(np.asarray(rows), np.array([0]), np.array([h]), np.array([delay]))
    z = grid(calibration, rows[0][0], h)
    return float(m[0]), m[0] + z * np.where(z < 0, lo[0], hi[0])
