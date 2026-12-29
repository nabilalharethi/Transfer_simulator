import os
import unittest
from unittest.mock import patch

from httpx import ASGITransport, AsyncClient, Response
import httpx

from api import app
from live import CACHE, REQUESTS, seconds


def call(**kwargs):
    return dict(scheduled='2026-12-30T00:42:00', expected='2026-12-30T00:43:25',
                state='EXPECTED', line={'designation':'3'}, destination='Hospital', **kwargs)


class Stations(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        CACHE.clear()
        REQUESTS.clear()
        self.client=AsyncClient(transport=ASGITransport(app=app),base_url='http://test')
        self.addAsyncCleanup(self.client.aclose)

    @patch.dict(os.environ, {'TRAFIKLAB_API_KEY':'national-only'})
    @patch('live.httpx.get')
    async def test_stockholm_search_without_key(self, get):
        get.return_value=Response(200,request=httpx.Request('GET','https://example.org'),
            json=[{'id':1079,'name':'Stockholm Odenplan'},{'id':9192,'name':'Slussen'}])
        response=await self.client.get('/live/stops?provider=sl&q=oden')
        self.assertEqual(response.json(),[{'id':'1079','name':'Stockholm Odenplan'}])
        get.assert_called_once_with('https://transport.integration.sl.se/v1/sites',params=None,timeout=6)

    def test_sweden_time(self):
        self.assertEqual(seconds('2026-06-02T00:00:00'),seconds('2026-06-01T22:00:00Z'))
        self.assertEqual(seconds('2026-12-30T00:00:00'),seconds('2026-12-29T23:00:00Z'))

    @patch('live.httpx.get')
    async def test_stockholm_and_cache(self, get):
        get.return_value=Response(200,request=httpx.Request('GET','https://example.org'),
            json={'departures':[call(),call(journey={'state':'CANCELLED'}),{'scheduled':None}]})
        url='/live/board?provider=sl&stop=9192'
        board=(await self.client.get(url)).json()
        self.assertEqual(len(board['departures']),1)
        event=board['departures'][0]
        self.assertEqual(event['at']-event['scheduled'],85)
        self.assertEqual((await self.client.get(url)).json(),board)
        get.assert_called_once()
        self.assertEqual(get.call_args.args[0],'https://transport.integration.sl.se/v1/sites/9192/departures')
        self.assertIsNone(get.call_args.kwargs['params'])

    @patch.dict(os.environ, {'TRAFIKLAB_API_KEY':'test-only'})
    @patch('live.httpx.get')
    async def test_national_search_and_board(self, get):
        row=dict(scheduled='2026-12-30T00:42:00',realtime='2026-12-30T00:44:00',
                 is_realtime=True,route={'designation':'X','origin':{'name':'Origin'},
                     'destination':{'name':'Destination'}},trip={'trip_id':'abc'})
        def reply(url,params,timeout):
            self.assertEqual(params,{'key':'test-only'})
            if 'stops/name' in url:
                data={'stop_groups':[dict(id='740000002',name='Göteborg C')]}
            elif 'arrivals' in url:
                data={'arrivals':[row,dict(row,canceled=True)]}
            else:
                data={'departures':[dict(row,is_realtime=False)]}
            return Response(200,request=httpx.Request('GET',url),json=data)
        get.side_effect=reply
        stops=(await self.client.get('/live/stops',params={'q':'Göteborg'})).json()
        self.assertEqual(stops[0]['name'],'Göteborg C')
        board=(await self.client.get('/live/board?provider=trafiklab&stop=740000002')).json()
        self.assertEqual(len(board['arrivals']),1)
        self.assertEqual(board['arrivals'][0]['place'],'Origin')
        self.assertEqual(board['departures'][0]['place'],'Destination')
        self.assertFalse(board['departures'][0]['updated'])
        self.assertEqual(board['arrivals'][0]['at']-board['departures'][0]['at'],120)

    @patch.dict(os.environ, {'TRAFIKLAB_API_KEY':''})
    @patch('live.httpx.get')
    async def test_unavailable(self,get):
        self.assertEqual((await self.client.get('/live/stops?q=Växjö')).status_code,503)
        self.assertEqual((await self.client.get('/live/board?provider=sl&stop=abc')).status_code,422)
        get.assert_not_called()
        get.side_effect=httpx.TimeoutException('provider URL and key')
        result=await self.client.get('/live/board?provider=sl&stop=9192')
        self.assertEqual(result.status_code,502)
        self.assertNotIn('URL and key',result.text)
        self.assertEqual((await self.client.get('/')).status_code,200)
        self.assertEqual((await self.client.get('/evaluation')).json()['policy']['overall']['n'],2096)
