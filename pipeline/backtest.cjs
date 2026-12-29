/** Score each candidate BEFORE looking up the recorded feeder departure. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
require('../dist/model.js');
require('../dist/calibration.js');
require('../dist/engine.js');

const assumptions = {walk:90, riders:8, through:26, extra:0, hold:0};

function score(c, options=assumptions) {
  const z = Transit.simulation(c,options);
  const holds = {on_time:0, fixed_60:60, fixed_120:120, model:z.optimal.hold};
  const ready = z.hub + c.recorded + options.walk;
  const results = {};
  for (const [key,hold] of Object.entries(holds)) {
    const miss = Number(ready > z.depart + hold);
    const cost = (options.through*hold + options.riders*(miss ? c.next-z.depart : hold))/60;
    results[key] = {hold,miss,cost};
  }
  return {date:c.date,group:c.group,trip:c.a[0][1],results};
}

function summary(rows) {
  const policies = {};
  for (const key of Object.keys(rows[0].results)) {
    const mean = field => +(rows.reduce((s,r)=>s+r.results[key][field],0)/rows.length).toFixed(6);
    policies[key] = {miss:mean('miss'),cost:mean('cost'),hold:mean('hold')};
  }
  return {n:rows.length,policies};
}

function backtest(cases) {
  if (!cases.length) throw Error('Run pipeline/scenarios.py first');
  const rows = cases.map(c=>score(c));
  const groups = [...new Set(cases.map(c=>c.group))].map(group=>{
    const c = cases.find(t=>t.group===group);
    const label = c.a[0][2]+' → '+c.b[0][2]+' · '+NET.stops[c.b[0][4]][0];
    return {group,label,...summary(rows.filter(r=>r.group===group))};
  });
  const daily = [...new Set(rows.map(r=>r.date))].sort().map(date=>
    ({date,...summary(rows.filter(r=>r.date===date))}));
  return {assumptions,overall:summary(rows),groups,daily};
}

if (require.main === module) {
  const root = path.join(__dirname,'..');
  const {cases} = JSON.parse(fs.readFileSync(path.join(process.argv[2]||path.join(root,'raw'),'choices.json'),'utf8'));
  const report = backtest(cases);
  fs.writeFileSync(path.join(root,'dist/policy.js'),'globalThis.POLICY='+JSON.stringify(report)+';\n');
  fs.writeFileSync(path.join(root,'results/policy.json'),JSON.stringify(report,null,2)+'\n');
  console.log(report.overall);
}
module.exports = {score,backtest};
