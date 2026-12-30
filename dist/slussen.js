// SL Transport, Slussen 9192, 30 December 2026. Selected departure times, converted to Unix seconds.
globalThis.SLUSSEN=[
  {
    "line": "3",
    "mode": "BUS",
    "place": "Södersjukhuset",
    "platform": "D",
    "scheduled": 1798587720,
    "at": 1798587805,
    "updated": true
  },
  {
    "line": "791",
    "mode": "BUS",
    "place": "Södertälje centrum",
    "platform": "D",
    "scheduled": 1798587768,
    "at": 1798587904,
    "updated": true
  },
  {
    "line": "18",
    "mode": "METRO",
    "place": "Farsta strand",
    "platform": "4",
    "scheduled": 1798588104,
    "at": 1798588104,
    "updated": true
  },
  {
    "line": "18",
    "mode": "METRO",
    "place": "Hässelby strand",
    "platform": "1",
    "scheduled": 1798588158,
    "at": 1798588158,
    "updated": true
  },
  {
    "line": "14",
    "mode": "METRO",
    "place": "Mörby Centrum",
    "platform": "2",
    "scheduled": 1798588158,
    "at": 1798588160,
    "updated": true
  },
  {
    "line": "14",
    "mode": "METRO",
    "place": "Fruängen",
    "platform": "3",
    "scheduled": 1798588182,
    "at": 1798588182,
    "updated": true
  },
  {
    "line": "195",
    "mode": "BUS",
    "place": "Stockholm C",
    "platform": "G",
    "scheduled": 1798588380,
    "at": 1798588380,
    "updated": true
  },
  {
    "line": "496",
    "mode": "BUS",
    "place": "Orminge centrum",
    "platform": "C",
    "scheduled": 1798588560,
    "at": 1798588560,
    "updated": true
  },
  {
    "line": "401",
    "mode": "BUS",
    "place": "Älta",
    "platform": "J",
    "scheduled": 1798588560,
    "at": 1798588560,
    "updated": true
  },
  {
    "line": "13",
    "mode": "METRO",
    "place": "Norsborg",
    "platform": "3",
    "scheduled": 1798588596,
    "at": 1798588596,
    "updated": true
  }
];

// Selected operator estimates from Trafiklab.se (CC BY 4.0), Slussen T-bana,
// stop group 740020101 on 30 Dec 2026. Local timestamps converted to seconds.
globalThis.SLUSSEN_PAIR={
  provider:'trafiklab',
  arrivals:[{line:'402',place:'Nacka Forum',platform:'B',at:Date.parse('2026-12-30T01:04:03+01:00')/1000,updated:true}],
  departures:[{line:'96',place:'Odenplan',platform:'G',at:Date.parse('2026-12-30T01:06:11+01:00')/1000,updated:true}]
};
