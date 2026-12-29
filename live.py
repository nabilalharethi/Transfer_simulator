"""Small, read-only adapters for SL Transport and Trafiklab Realtime."""
from collections import OrderedDict, deque
from datetime import datetime, timezone
import os
from threading import Lock
from time import monotonic
from typing import Literal
from urllib.parse import quote
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Query
import httpx

router = APIRouter(prefix='/live', tags=['Station boards'])
SWEDEN = ZoneInfo('Europe/Stockholm')
SL = 'https://transport.integration.sl.se/v1/sites/'
TL = 'https://realtime-api.trafiklab.se/v1/'
CACHE = OrderedDict()
REQUESTS = deque()
LOCK = Lock()


def seconds(stamp):
    """Provider timestamps without an offset are local Swedish wall times."""
    dt = datetime.fromisoformat(stamp)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=SWEDEN)
    return int(dt.timestamp())


def get_json(url, ttl=30):
    """Single process cache and bounded provider calls for a small local demo."""
    key = os.getenv('TRAFIKLAB_API_KEY', '').strip() if url.startswith(TL) else ''
    if url.startswith(TL) and not key:
        raise HTTPException(503, 'Set TRAFIKLAB_API_KEY on the API server for Swedish stop search and boards.')
    with LOCK:
        now = monotonic()
        if url in CACHE and CACHE[url][0] > now:
            return CACHE[url][1]
        while REQUESTS and now - REQUESTS[0] >= 60:
            REQUESTS.popleft()
        if len(REQUESTS) >= 20:
            raise HTTPException(429, 'Request limit reached. Try again in a minute.')
        REQUESTS.append(now)
    try:
        response = httpx.get(url, params={'key': key} if key else None, timeout=6)
        if response.status_code == 429:
            raise HTTPException(429, 'The transit provider is busy. Try again in a minute.')
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, list if url == SL.rstrip('/') else dict):
            raise ValueError()
    except (httpx.HTTPError, ValueError, ImportError):
        # Never pass provider URLs (including the key) back in exceptions.
        raise HTTPException(502, 'The transit provider did not return a usable response.') from None
    result = payload, int(datetime.now(timezone.utc).timestamp())
    with LOCK:
        CACHE[url] = (monotonic() + ttl, result)
        if len(CACHE) > 64:
            CACHE.popitem(last=False)
    return result


def events(payload, kind, sl=False):
    """Adapt both providers to a compact board. Exclude cancelled and unusable events."""
    if not isinstance(payload.get(kind), list):
        raise HTTPException(502, 'Unrecognized transit board.')
    rows = []
    for item in payload[kind]:
        try:
            trip = item.get('journey' if sl else 'trip') or {}
            states = [item.get('state'), trip.get('state')]
            if str(item.get('canceled')).lower() == 'true' or any('CANCEL' in str(s).upper() for s in states):
                continue
            route = item['line' if sl else 'route']
            scheduled = seconds(item['scheduled'])
            timed = item.get('state') == 'EXPECTED' if sl else item.get('is_realtime') is True
            stamp = item.get('expected' if sl else 'realtime')
            timed = bool(timed and stamp)
            at = seconds(stamp) if timed else scheduled
            if sl:
                place = item.get('destination') or item.get('direction')
                platform = item.get('stop_point')
                trip_id = trip.get('id')
            else:
                endpoint = 'origin' if kind == 'arrivals' else 'destination'
                place = (route.get(endpoint) or {}).get('name') or route.get('direction')
                platform = item.get('realtime_platform') or item.get('scheduled_platform')
                trip_id = trip.get('trip_id')
            rows.append(dict(line=str(route.get('designation') or route.get('name') or '–'),
                             mode=route.get('transport_mode') or '', place=place or '–',
                             platform=str((platform or {}).get('designation') or ''),
                             trip=str(trip_id or ''), scheduled=scheduled, at=at, updated=timed))
        except (ValueError, KeyError, TypeError, AttributeError, OverflowError):
            continue
    if payload[kind] and not rows and not any(
        isinstance(e, dict) and (e.get('canceled') or 'CANCEL' in str(e).upper()) for e in payload[kind]
    ):
        raise HTTPException(502, 'No usable times in the transit response.')
    return sorted(rows, key=lambda x: x['at'])


@router.get('/stops')
def stops(provider: Literal['sl','trafiklab'] = 'trafiklab',
          q: str = Query(min_length=2, max_length=70, pattern=r"^[\p{L}\p{N}][\p{L}\p{N} .()’'-]+$")):
    query = q.strip()
    if len(query) < 2:
        raise HTTPException(422, 'Enter at least two characters.')
    if provider == 'sl':
        sites, _ = get_json(SL.rstrip('/'), ttl=3600)
        term = query.casefold()
        matches = [dict(id=str(site['id']), name=site['name']) for site in sites
                   if isinstance(site, dict) and isinstance(site.get('name'), str)
                   and term in site['name'].casefold() and str(site.get('id', '')).isdigit()]
        matches.sort(key=lambda s: (not s['name'].casefold().startswith(term), len(s['name'])))
        return matches[:20]
    data, _ = get_json(TL + 'stops/name/' + quote(query, safe=''), ttl=3600)
    if not isinstance(data.get('stop_groups'), list):
        raise HTTPException(502, 'Unrecognized stop search response.')
    return [dict(id=str(s['id']), name=str(s['name'])) for s in data['stop_groups']
            if isinstance(s, dict) and s.get('name') and str(s.get('id', '')).isdigit()][:20]


@router.get('/board')
def board(provider: Literal['sl','trafiklab'], stop: str = Query(pattern=r'^[0-9]{1,10}$')):
    if provider == 'sl':
        data, timestamp = get_json(SL + stop + '/departures')
        departures = events(data, 'departures', sl=True)
        return dict(provider=provider, stop=stop, fetched=timestamp, departures=departures, arrivals=[])

    dep, t1 = get_json(TL + 'departures/' + stop)
    arr, t2 = get_json(TL + 'arrivals/' + stop)
    try:
        stamps = [seconds(p['timestamp']) for p in (dep, arr) if p.get('timestamp')]
    except (ValueError, TypeError, OverflowError):
        raise HTTPException(502, 'Invalid provider timestamp.') from None
    return dict(provider=provider, stop=stop, fetched=min(t1,t2,*stamps),
                departures=events(dep, 'departures'), arrivals=events(arr, 'arrivals'))
