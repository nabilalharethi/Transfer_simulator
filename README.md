# TransitMind

**[TransitMind demo on GitHub Actions](https://github.com/nabilalharethi/Transfer_simulator/actions/workflows/checks.yml?query=branch%3Amain)** · [Open the simulator locally](#start-with-the-campus-trip) · [Stockholm example](#try-the-slussen-transfer)

**Should Line 4 wait for people arriving on Line 3?** Explore 36 historical bus connections in Växjö, Sweden. A graph neural network forecasts departure delays. A separate simulator compares seven possible holds and shows what each would cost the people on both buses.

The **Live board** adds Stockholm and stop search across Sweden. The **Model report** compares four hold strategies on 2,096 eligible connections. The graph model covers Växjö only.

![Earlier fixed-calibration example for Lines 3 and 4 in Växjö](assets/route.png)

*This image shows the original fixed calibration. The current simulator uses the previous three days of forecast errors.*

Built by Nabil Al-Harethi · Applied AI, information visualization and human–computer interaction.

## Try the Slussen transfer

Open **Live board** in the demo. Bus 402 was expected at bay B at 01:04:03 and bus 96 was expected to leave bay G at 01:06:11. The two estimates leave 128 seconds to change buses. Increase **Walking time** from 2 minutes to 2 minutes 30 seconds. The margin changes from 8 seconds spare to 22 seconds late. Choose **Try a 30 s hold** to see how the departure would change. Walking times and holds are assumptions.

The saved example uses two selected estimates for Slussen T-bana from [Trafiklab.se](https://www.trafiklab.se/api/our-apis/trafiklab-realtime-apis/) on 30 December 2026, converted to timestamps under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Open **Change station or data source** to try ten additional departures from SL.

The timeline takes a cue from the subway map chapter of *Beautiful Visualization* (O’Reilly). It keeps the connection easy to follow by giving each event its own row and using horizontal distance for elapsed time. The same layout appears in the simulator under **Why this forecast?**. The report ranks all 12 corridors by the difference in estimated passenger-minutes. Select a row to compare the four policies.

## GitHub Actions demo

The [demo workflow](.github/workflows/checks.yml) tests the JavaScript, Python API and browser interactions. On a successful main build, open the run and download **TransitMind** from **Artifacts**. Extract the archive and open `TransitMind.html`. The two saved Stockholm boards, Växjö replays and backtest work without a server.

To publish the static site, select **GitHub Actions** in **Settings → Pages → Build and deployment**, then run **TransitMind demo** on `main`. Once Pages is enabled, successful pushes to `main` deploy only `dist/`. The deployment link on the run opens the app. Add `#live` to open Slussen directly. No API credentials are used by the build.

## Start with the campus trip

Open [dist/index.html](dist/index.html) for the offline simulator, model report and saved Stockholm example. For live data, use Python 3.12 in a virtual environment at the project root.

```sh
python -m pip install -r requirements-api.txt
python -m uvicorn api:app --host 127.0.0.1 --port 8000
```

Open [TransitMind](http://127.0.0.1:8000/) in your browser.

1. The first example is 4 November 2026. Line 3 was scheduled to leave Linnéuniversitetet at 11:30. It left 203 seconds late. Press Play to simulate its route to Växjö station.
2. Select **Apply 2 min 30 s hold**. Line 4 would leave at 11:47:30 instead of 11:45. The estimated chance of missing it falls from 71% to 14%, assuming a 90-second walk, eight transferring riders and 26 riders already on board.
3. Select **Check the record**. The feed recorded Line 3 departing the station at 11:47:09. If the walk begins then, the riders would reach Line 4 at 11:48:39. That is 69 seconds after the proposed departure. The archive cannot tell us whether any passengers actually missed a bus.
4. Adjust the incoming delay, walk time or passenger counts. Inspect the cost chart and stop-by-stop intervals. The historical comparison always uses the original feeder record.
5. **Why this forecast?** reruns the network starting on time, then adds the observed delay and your extra delay in that order. The three terms sum to the hub forecast before rounding. A separate one-hour shift tests sensitivity to time of day. These comparisons describe the fitted model and cannot establish causes.
6. In **Model report**, choose a line pair to compare the strategies. The report always uses the same passenger and walking assumptions, independent of the simulator sliders.

## Live connections across Sweden

- **Stockholm without a key.** In [Live board](http://127.0.0.1:8000/#live), open **Change station or data source** and select **Slussen live · Stockholm**. The server requests SL departures for site 9192. Alternatively, leave **Stockholm · SL** selected, search for Odenplan or another SL stop, select a match and choose **Load times**. Choose two services, then vary walking and hold times. SL supplies departures only, so the first service's departure is the proxy for when walking starts. The saved 30 December 2026 board uses ten archived predictions from this stop. It remains clearly labelled offline.
- **Other Swedish stops.** Set `TRAFIKLAB_API_KEY` in the server environment before starting Uvicorn, using a [Trafiklab Realtime key](https://www.trafiklab.se/api/our-apis/trafiklab-realtime-apis/). Choose **Sweden · Trafiklab**. Search for Växjö, Göteborg or another stop, select a stop group and choose **Load times**. Compare an arrival and a departure. Availability of operator estimates varies. A group can include multiple platforms.
- **Reading the board.** Refresh manually. The server caches times for 30 seconds, searches for an hour and limits outgoing calls to 20 per minute per process. The board flags data older than two minutes. Failed requests leave the displayed board unchanged. Check the operator for disruptions. The displayed margin is a time difference using operator estimates or scheduled times, the walk and any hypothetical hold. It is independent of the historical model.
- **Running locally.** Keep the key on the server. The static HTML and simple file servers support only the saved example. For a shared deployment add application-level access controls and quota management.

## Historical hold evaluation

[Backtest results](results/policy.json) include all 2,096 eligible schedule pairs across 12 corridors and 16 service days **before** the demo selects 36 examples. The [eligibility rules](pipeline/scenarios.py) require a recorded origin and hub, a compatible next service and sufficient scheduled decision time. They restrict time of day, headway, route and current delay. The reporting unit is a connection. Different connections can share trips.

| Strategy | Mean hold | Simulated misses | Passenger-minutes per connection |
| --- | ---: | ---: | ---: |
| Leave on time | 0 s | 29.9% | 42.9 |
| Wait 60 seconds | 60 s | 18.8% | 58.5 |
| Wait 120 seconds | 120 s | 11.1% | 80.5 |
| Lowest predicted cost | 19.5 s | 19.4% | 33.4 |

Each model decision uses the original feeder delay and known schedule. Scoring then uses the recorded hub departure plus 90 seconds of walking, eight transferring riders and 26 onboard. Each outbound bus is assumed to leave exactly on schedule plus the chosen hold. Costs use the formula below. The model cost less than leaving on time in nine corridors, tied in one and cost more in two (7 → 5 and 6 → 1). Line 1 → 8 contributed much of the overall difference. These simulated comparisons cannot establish actual passenger savings.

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

The trained model reduced mean absolute error by about 41% relative to carrying the current delay forward. The median predictions stay fixed. For the nominal 80% bands, the [original fixed calibration](results/metrics.json) covered 76.86% of departures with a mean width of 101.2 seconds. [Rolling calibration](results/calibration.json) covered **79.34%** with a mean width of 108.0 seconds. Both fall short of the target. Treat miss probabilities as approximate.

The original training run selected its checkpoint and estimated the fixed calibration on the same validation dates. Rolling evaluation starts with 23–25 October and updates after each completed service day. Thus earlier evaluation days can inform later intervals, while the current day and future dates cannot. The model weights stay frozen. This retrospective comparison assumes previous days' data are available. Confirm the results on a new period before applying the policy.

These scores reflect forecasts for eligible stop visits. Multiple visits can come from the same run or day. The test examples are correlated. There is no randomized policy trial, passenger-level accuracy score or causal evidence for savings. The 36 examples are intentionally selected from test dates to illustrate different levels of risk. They can overlap the evaluation sample. All eligible sampled forecasts count in the aggregate metrics.

## How it works

- **Inputs.** The 71-day public Kronoberg archive is filtered using the exact route IDs for Växjö lines 1–9. Other towns reuse line numbers. Times are seconds from local service midnight in Europe/Stockholm. Eight runs whose schedules move backward across the October clock change are excluded. The resulting 57,841 trips contain 1,365,232 scheduled visits, including 1,297,995 with recorded departure delays.
- **Examples.** For each origin, a seeded random number selects one horizon from 1 to 8. The example must remain within the trip and both endpoints must have recorded departures. Missing delays are never filled with zero. Future recorded times are reserved for evaluation. This retrospective setup does not model feed delivery latency.
- **Graph.** A directed edge joins consecutive named stops in the training schedule. The 145 nodes and 304 directed links form a static graph. Stop platforms are grouped by name. Each 12-dimensional learned embedding is concatenated with mean embeddings of incoming and outgoing neighbours. A linear layer and tanh produce the 16-dimensional representation exported for each stop.
- **Prediction.** Origin and target embeddings join 25 features including line, direction, current delay, clock cycles, weekend status, timing stops, horizon and scheduled travel time. A 64/48-unit neural network estimates the change in delay at the 10th, 50th and 90th percentiles. Positive spreads around the median prevent crossing. Training uses pinball loss and AdamW.
- **Uncertainty.** Standardize each delay residual by the predicted spread on its side of the median. For each horizon and date, estimate 101 empirical quantiles from the previous three service days. Interpolate to 501 values for simulation. If fewer than 100 observations are available, fall back to the original validation grid. The fixed grid remains available for comparisons. There is no formal coverage guarantee.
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

Open [the interactive API docs](http://127.0.0.1:8000/docs). GET /cases lists the scenarios. GET /metrics returns the original fixed evaluation. GET /evaluation returns rolling calibration and the policy backtest. GET /live/stops?provider=sl&q=oden searches Stockholm. GET /live/board?provider=sl&stop=9192 returns departures. GET /live/stops?q=Göteborg and GET /live/board?provider=trafiklab&stop=740000002 use the national key. POST /simulate accepts a JSON body such as

```json
{"case_id":0,"hold_s":120,"extra_delay_s":0,"walk_s":90,"transferring":8,"onboard":26}
```

The response includes a breakdown of the forecast, the forecast delay, the 80% interval, selected and lowest-cost options, all seven holds and risk of missing the second service. The tests compare the JavaScript engine with 300 exported PyTorch reference predictions and cross-check 108 API requests against JavaScript. They also test future-delay masking, invalid requests, monotone miss risk and replay time ordering.

## Reproduce the experiment

The repository includes the processed data. With the API dependencies installed, reproduce the new results in seconds by starting at the calibration command below. Rebuilding the neural network is optional and requires PyTorch. Browser tests use Google Chrome when available.

```sh
python -m pip install -r requirements.txt
python pipeline/train.py
python pipeline/calibrate.py
python pipeline/scenarios.py
node pipeline/backtest.cjs
node pipeline/select.cjs
node tests/check.cjs
python pipeline/standalone.py
```

The training step overwrites the exported model and reference scores. CPU kernels and library versions can cause small differences. For a full rebuild from the pinned input files, first run `python pipeline/fetch.py` and `python pipeline/build.py` with curl installed. The optional download comprises 284 Parquet files. The raw folder is ignored by Git.

The integer rows in [visits.npz](data/visits.npz) have eight columns. In order they are service-day index from 1 September, local trip index, line, direction, named stop index, scheduled departure seconds, delay seconds and timing-stop flag. Missing delay uses −99999. The [stop lookup](data/stops.json) stores name, longitude and latitude. Calendar dates follow the service day even after midnight.

To recreate the repository cover and the silent, captioned 22-second demonstration, install FFmpeg, run `npm install --no-save @napi-rs/canvas@0.1.100`, then run `node pipeline/film.cjs`. The film illustrates the fixed campus case and uses its original timestamps. Review the storyboard after changing the reference data.

## Data, attribution and research

- [SL Transport](https://www.trafiklab.se/api/other-apis/sl/transport/) via Trafiklab.se, [Slussen departures](https://transport.integration.sl.se/v1/sites/9192/departures). The example selects departure times and converts local timestamps to seconds.
- [Trafiklab Timetables](https://www.trafiklab.se/api/our-apis/trafiklab-realtime-apis/timetables/) and [Stop Lookup](https://www.trafiklab.se/api/our-apis/trafiklab-realtime-apis/stop-lookup/) from Trafiklab.se, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The adapter filters cancelled services and normalizes times.

- Traumenteize, [Kronoberg transit punctuality](https://huggingface.co/datasets/Traumenteize/kronoberg-transit-punctuality), [pinned revision](https://huggingface.co/datasets/Traumenteize/kronoberg-transit-punctuality/tree/737c35037b81e603e90ba4928e1cc18a25903900). CC0 source derived from Trafiklab data. This project filters, indexes and aggregates the stop records. The archive describes measurement limitations, including first-stop timing differences and coverage gaps.
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), obtained via [OpenFreeMap](https://openfreemap.org/) and © [OpenMapTiles](https://openmaptiles.org/). The separate simplified [map database](dist/map.js) is offered under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). It contains a local extract of roads, rail, water, land cover and buildings in metres east and south of 14.8° E, 56.88° N. Preserve attribution when sharing.
- DM Sans and DM Mono are included under the SIL Open Font License. See the [DM Sans notice](dist/fonts/OFL.txt) and [DM Mono notice](dist/fonts/dm-mono-OFL.txt).
- [Short-term bus travel time prediction for transfer synchronization with intelligent uncertainty handling](https://arxiv.org/abs/2104.06819) motivated the decision experiment. [Robust Real-Time Delay Predictions in a Network of High-Frequency Urban Buses](https://arxiv.org/abs/2106.13576) provides context on bus forecasting. TransitMind uses its own architecture, data split and evaluation.
