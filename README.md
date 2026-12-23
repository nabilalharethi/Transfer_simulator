# TransitMind

**Should Line 4 wait for people arriving on Line 3?** Explore 36 historical bus connections in Växjö, Sweden. A graph neural network forecasts departure delays. A separate simulator compares seven possible holds and shows what each would cost the people on both buses.

![A map of Växjö showing Lines 3 and 4 and their estimated transfer risk](assets/route.png)

Built by Nabil Al-Harethi · Applied AI, information visualization and human–computer interaction.

## Start with the campus trip

Open [dist/index.html](dist/index.html) in a browser. All inference, the map and replay controls work offline without API keys. For a local web server, run the following command at the project root and open [localhost:8080](http://localhost:8080).

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

1. The first example is 4 November 2026. Line 3 was scheduled to leave Linnéuniversitetet at 11:30. It left 203 seconds late. Press Play to simulate its route to Växjö station.
2. Select **Apply 2 min hold**. Line 4 would leave at 11:47 instead of 11:45. The estimated chance of missing it falls from 72% to 18%, assuming a 90-second walk, eight transferring riders and 26 riders already on board.
3. Select **Check the record**. The feed recorded Line 3 departing the station at 11:47:09. If the walk begins then, the riders would reach Line 4 at 11:48:39. That is 99 seconds after the proposed departure. The archive cannot tell us whether any passengers actually missed a bus.
4. Adjust the incoming delay, walk time or passenger counts. Inspect the cost chart and stop-by-stop intervals. The historical comparison always uses the original feeder record.
5. Open **Model report** to compare the forecasts with two baselines. Try a different line pair or one of three dates for each pair.

## Results

The model forecasts downstream **departure delay**, one to eight stops ahead. A chronological split prevents later observations from being used to fit earlier forecasts.

| Service dates in 2026 | Days | Examples | Use |
| --- | ---: | ---: | --- |
| 1 Sep to 11 Oct | 41 | 596,892 | Graph construction and training |
| 12 Oct to 25 Oct | 14 | 204,800 | Epoch selection and interval calibration |
| 26 Oct to 10 Nov | 16 | 235,998 | Final evaluation |

| Predictor | Mean absolute error |
| --- | ---: |
| Assume on-time departures | 148.9 s |
| Carry current delay forward | 59.8 s |
| Graph neural network | **35.3 s** |

The trained model reduced mean absolute error by about 41% relative to carrying the current delay forward. An 80% interval covered 76.9% of test departures with a mean width of about 101 seconds. Coverage fell short of target. Scenario probabilities should be treated as approximate. The [full metrics](results/metrics.json) include results by horizon and line. The [daily breakdown](results/daily.csv) covers the test period.

These scores reflect forecasts for eligible stop visits. Multiple visits can come from the same run or day. The test examples are correlated. There is no randomized policy trial, passenger-level accuracy score or causal evidence for savings. The 36 examples are intentionally selected from test dates to illustrate different levels of risk. They can overlap the evaluation sample. All eligible sampled forecasts count in the aggregate metrics.

## How it works

- **Inputs.** The 71-day public Kronoberg archive is filtered using the exact route IDs for Växjö lines 1–9. Other towns reuse line numbers. Times are seconds from local service midnight in Europe/Stockholm. Eight runs whose schedules move backward across the October clock change are excluded. The resulting 57,841 trips contain 1,365,232 scheduled visits, including 1,297,995 with recorded departure delays.
- **Examples.** For each origin, a seeded random number selects one horizon from 1 to 8. The example must remain within the trip and both endpoints must have recorded departures. Missing delays are never filled with zero. Future recorded times are reserved for evaluation. This retrospective setup does not model feed delivery latency.
- **Graph.** A directed edge joins consecutive named stops in the training schedule. The 145 nodes and 304 directed links form a static graph. Stop platforms are grouped by name. Each 12-dimensional learned embedding is concatenated with mean embeddings of incoming and outgoing neighbours. A linear layer and tanh produce the 16-dimensional representation exported for each stop.
- **Prediction.** Origin and target embeddings join 25 features including line, direction, current delay, clock cycles, weekend status, timing stops, horizon and scheduled travel time. A 64/48-unit neural network estimates the change in delay at the 10th, 50th and 90th percentiles. Positive spreads around the median prevent crossing. Training uses pinball loss and AdamW.
- **Uncertainty.** Divide validation residuals by the relevant lower or upper predicted spread. For each horizon, store 501 equally spaced empirical quantiles of these standardized residuals. The browser maps this grid onto the new forecast to estimate plausible departures. The model uses the same validation dates for calibration and checkpoint selection. It has no formal coverage guarantee.
- **Replay.** The first trip is fixed for the walkthrough. Other examples emphasize varied risks on distinct dates. The blue segment runs to the transfer. The orange segment shows up to eight onward stops. Lines connect stop coordinates directly. Icons interpolate between model predictions, with at least ten seconds per segment for animation. They are simulated positions.
- **Interventions.** A fixed hold at the connection changes the starting delay used to score downstream stops. Large disruptions and deliberate holds may differ from naturally occurring delays in the training data.

### Hold policy

The feed records departures. To approximate passenger readiness, the simulator adds an adjustable walk to each plausible feeder departure at the hub. It assumes the connecting bus departs at schedule plus the chosen hold. It compares holds of 0 through 180 seconds in 30-second increments. At equal costs it prefers the shorter hold.

For hold time h, estimated miss probability p, time H to the next matching service, transferring riders R and onboard riders B, expected passenger-minutes are

```text
(B × h + R × ((1 − p) × h + p × H)) / 60
```

H and h are seconds. The cost is capped at the next scheduled service, even if a rider might miss that bus too. The UI flags material risk of that case. Capacity, other downstream transfers, platform layout, policy compliance and recovery during the walk are outside this model. Use an operator trip planner for actual travel.

## Local API and tests

The offline UI runs without a server. An optional Python API uses the same frozen embeddings and weights. Python 3.12 and Node.js 22 or 24 are suitable. Run commands from the extracted project root in a virtual environment.

```sh
python -m pip install -r requirements-api.txt
node tests/check.cjs
python -m unittest discover -s tests
python -m uvicorn api:app --host 127.0.0.1 --port 8000
```

Open [the interactive API docs](http://127.0.0.1:8000/docs). GET /cases lists the scenarios. GET /metrics returns the evaluation. POST /simulate accepts a JSON body such as

```json
{"case_id":0,"hold_s":120,"extra_delay_s":0,"walk_s":90,"transferring":8,"onboard":26}
```

The response includes the forecast delay, the 80% interval, selected and lowest-cost options, all seven holds and risk of missing the second service. The tests compare the JavaScript engine with 300 exported PyTorch reference predictions and cross-check 108 API requests against JavaScript. They also test future-delay masking, invalid requests, monotone miss risk and replay time ordering.

## Reproduce the experiment

The ZIP includes the processed data. From the project root, run

```sh
python -m pip install -r requirements.txt
python pipeline/train.py
python pipeline/scenarios.py
node pipeline/select.cjs
node tests/check.cjs
python pipeline/standalone.py
```

The training step overwrites the exported model and reference scores. CPU kernels and library versions can cause small differences. For a full rebuild from the pinned input files, first run `python pipeline/fetch.py` and `python pipeline/build.py` with curl installed. The optional download comprises 284 Parquet files. The raw folder is ignored by Git.

The integer rows in [visits.npz](data/visits.npz) have eight columns. In order they are service-day index from 1 September, local trip index, line, direction, named stop index, scheduled departure seconds, delay seconds and timing-stop flag. Missing delay uses −99999. The [stop lookup](data/stops.json) stores name, longitude and latitude. Calendar dates follow the service day even after midnight.

To recreate the repository cover and the silent, captioned 22-second demonstration, install FFmpeg, run `npm install --no-save @napi-rs/canvas@0.1.100`, then run `node pipeline/film.cjs`. The film illustrates the fixed campus case and uses its original timestamps. Review the storyboard after changing the reference data.

## Data, attribution and research

- Traumenteize, [Kronoberg transit punctuality](https://huggingface.co/datasets/Traumenteize/kronoberg-transit-punctuality), [pinned revision](https://huggingface.co/datasets/Traumenteize/kronoberg-transit-punctuality/tree/737c35037b81e603e90ba4928e1cc18a25903900). CC0 source derived from Trafiklab data. This project filters, indexes and aggregates the stop records. The archive describes measurement limitations, including first-stop timing differences and coverage gaps.
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), obtained via [OpenFreeMap](https://openfreemap.org/) and © [OpenMapTiles](https://openmaptiles.org/). The separate simplified [map database](dist/map.js) is offered under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). It contains a local extract of roads, rail, water, land cover and buildings in metres east and south of 14.8° E, 56.88° N. Preserve attribution when sharing.
- DM Sans and DM Mono are included under the SIL Open Font License. See the [DM Sans notice](dist/fonts/OFL.txt) and [DM Mono notice](dist/fonts/dm-mono-OFL.txt).
- [Short-term bus travel time prediction for transfer synchronization with intelligent uncertainty handling](https://arxiv.org/abs/2104.06819) motivated the decision experiment. [Robust Real-Time Delay Predictions in a Network of High-Frequency Urban Buses](https://arxiv.org/abs/2106.13576) provides context on bus forecasting. TransitMind uses its own architecture, data split and evaluation.
