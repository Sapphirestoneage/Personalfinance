#!/usr/bin/env node
/* ==========================================================================
   moneymodels/test/run.js, Money Models' own tests. MM-001 onward.
   --------------------------------------------------------------------------
   Dependency-free, node only, a fake localStorage. Run in CI beside the
   SPARKS, D&D and coach suites.

     node moneymodels/test/run.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, '..');
const ROOT = path.join(APP, '..');
const A = (f) => path.join(APP, f);

let passed = 0;
const failures = [];
function check(name, actual, expected) { if (actual === expected) { passed++; return; } failures.push(name + '\n      expected: ' + JSON.stringify(expected) + '\n      actual:   ' + JSON.stringify(actual)); }
function checkTrue(name, ok, detail) { if (ok) { passed++; return; } failures.push(name + (detail ? '\n      ' + detail : '')); }
function section(t) { console.log('\n' + t); }
function near(a, b, tol) { return Math.abs(a - b) <= (tol || 0.5); }

function fakeStorage(seed) {
  const store = Object.assign({}, seed || {});
  return { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }, key: (i) => Object.keys(store)[i] === undefined ? null : Object.keys(store)[i], get length() { return Object.keys(store).length; }, store };
}
function fresh(seed) {
  ['shared/store.js', 'engines/model.js', 'engines/rate.js'].forEach(m => { delete require.cache[require.resolve(A(m))]; });
  const s = fakeStorage(seed);
  global.localStorage = s;
  const T = require(A('shared/tables.js')).loadSync();
  const Model = require(A('engines/model.js')).use(T);
  const Store = require(A('shared/store.js'));
  const Charts = require(A('shared/charts.js'));
  delete require.cache[require.resolve(A('engines/rate.js'))];
  const Rate = require(A('engines/rate.js')).use(T);
  return { s, T, Model, Store, Charts, Rate, Inputs: require(A('shared/inputs.js')) };
}

/* ======================================================================
   A separate app (MM-001): its own folder, its own key, nothing outside
   ====================================================================== */
section('A separate app (MM-001)');
{
  const outside = [];
  function walk(d) { fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'test') walk(p); } else if (/\.(js|html|css)$/.test(e.name)) {
    const t = fs.readFileSync(p, 'utf8');
    (t.match(/require\('([^']+)'\)/g) || []).forEach(r => { const rel = r.slice(9, -2); if (rel[0] === '.' && path.resolve(path.dirname(p), rel).indexOf(APP) !== 0) outside.push(path.relative(ROOT, p) + ' -> ' + rel); });
    (t.match(/(?:src|href)="([^"#?]+)"/g) || []).forEach(r => { const rel = r.replace(/^(src|href)="/, '').replace(/"$/, ''); if (!/^(https?:|mailto:)/.test(rel) && /\.(js|css|svg|html|json)$/.test(rel) && path.resolve(path.dirname(p), rel).indexOf(APP) !== 0) outside.push(path.relative(ROOT, p) + ' -> ' + rel); });
  } }); }
  walk(APP);
  checkTrue('every require and every src/href stays inside moneymodels/', outside.length === 0, outside.join(', '));
  const theme = fs.readFileSync(path.join(ROOT, 'shared/theme.css')), copy = fs.readFileSync(A('shared/theme.css'));
  checkTrue('shared/theme.css is a byte copy of SPARKS\' (cp shared/theme.css moneymodels/shared/theme.css)', theme.equals(copy));
  const src = ['app.js', 'rate.js', 'shared/store.js', 'shared/inputs.js', 'engines/model.js', 'engines/rate.js', 'shared/charts.js', 'shared/tables.js'].map(f => fs.readFileSync(A(f), 'utf8')).join('\n');
  checkTrue('no slaf. or coach. storage key is read or written', !/['"]slaf\./.test(src) && !/['"]coach\./.test(src));
  checkTrue('the store key is moneymodels.v1', /moneymodels\.v1/.test(fs.readFileSync(A('shared/store.js'), 'utf8')));
  checkTrue('no `|| 0` silently turns an empty value into a number', !/\|\|\s*0\b/.test(src), 'found one; empty is not zero');
}

/* ======================================================================
   The tables (MM-003): shape, alignment, copy
   ====================================================================== */
section('The tables');
{
  const { T, Model } = fresh();
  ['levels', 'recipes', 'plays', 'demo', 'rating'].forEach(k => ['id', 'version', 'asOf', 'source', 'confidence', 'confidenceNote'].forEach(f => checkTrue(`data/${k}.json carries ${f}`, typeof T[k][f] === 'string' && T[k][f].length > 0)));
  const L = T.levels.levels, R = T.recipes.recipes, P = T.plays.plays;
  check('six planets', T.levels.planets.length, 6);
  check('five bands', T.levels.bands.length, 5);
  check('ninety levels', L.length, 90);
  T.levels.planets.forEach(p => {
    const mine = L.filter(l => l.planet === p.id);
    check(`${p.id} has fifteen levels`, mine.length, 15);
    check(`${p.id} levels are numbered 1 to 15`, mine.map(l => l.level).join(','), Array.from({ length: 15 }, (_, i) => i + 1).join(','));
    mine.forEach(l => check(`${l.id} band matches its level`, l.band, Math.ceil(l.level / 3)));
    [1, 2, 3, 4, 5].forEach(b => check(`${p.id} band ${b} has three levels`, mine.filter(l => l.band === b).length, 3));
    checkTrue(`${p.id} band 1 is all reading`, mine.filter(l => l.band === 1).every(l => l.kind === 'quiz'));
    checkTrue(`${p.id} band 2 is all numbers`, mine.filter(l => l.band === 2).every(l => l.kind === 'facts' && l.fields.every(f => ['cents', 'percent', 'count', 'days'].indexOf(f.kind) >= 0)));
    checkTrue(`${p.id} has a checklist on bands 4 and 5`, [4, 5].every(b => mine.some(l => l.band === b && l.kind === 'checklist')));
  });
  const ids = new Set(), keys = {};
  L.forEach(l => {
    checkTrue(`${l.id} is unique`, !ids.has(l.id)); ids.add(l.id);
    checkTrue(`${l.id} has a title, a lesson, a kind, minutes and a payoff`, typeof l.title === 'string' && Array.isArray(l.lesson) && l.lesson.length > 0 && ['quiz', 'facts', 'choice', 'checklist'].indexOf(l.kind) >= 0 && typeof l.minutes === 'number' && l.payoff && ['reveal', 'power', 'certainty'].indexOf(l.payoff.currency) >= 0 && l.payoff.metrics.length > 0);
    checkTrue(`${l.id} tag is R, E, B or C`, !!T.levels.tags[l.tag]);
    if (l.kind === 'quiz') checkTrue(`${l.id} quiz has options, a right answer and a why`, l.quiz && l.quiz.options.length >= 2 && l.quiz.answer >= 0 && l.quiz.answer < l.quiz.options.length && typeof l.quiz.why === 'string');
    if (l.kind === 'checklist') checkTrue(`${l.id} checklist has three or more items with unique ids`, l.items.length >= 3 && new Set(l.items.map(i => i.id)).size === l.items.length);
    if (l.kind === 'facts' || l.kind === 'choice') l.fields.forEach(f => {
      checkTrue(`${l.id}.${f.key} is asked once in the whole app (no fact typed twice)`, !keys[f.key], keys[f.key]); keys[f.key] = l.id;
      checkTrue(`${l.id}.${f.key} has a kind and a label`, ['cents', 'percent', 'count', 'days', 'text', 'choice'].indexOf(f.kind) >= 0 && typeof f.label === 'string');
      if (f.kind === 'choice') checkTrue(`${l.id}.${f.key} has options`, f.options && f.options.length >= 2);
    });
    l.payoff.metrics.forEach(m => checkTrue(`${l.id} payoff ${m} is a recipe`, R.some(r => r.id === m)));
  });
  /* Band alignment: a recipe of tier N needs only facts from bands 1 to N. */
  const bandOf = {}; L.forEach(l => { bandOf[l.id] = l.band; (l.fields || []).forEach(f => { bandOf[f.key] = l.band; }); });
  R.forEach(r => {
    checkTrue(`${r.id} names a tier 1 to 5, a kind and what it says`, r.tier >= 1 && r.tier <= 5 && ['number', 'badge', 'chart', 'read'].indexOf(r.kind) >= 0 && typeof r.says === 'string');
    r.needs.forEach(n => { checkTrue(`${r.id} needs ${n}, which exists`, n in bandOf); checkTrue(`${r.id} (tier ${r.tier}) needs ${n} from band ${bandOf[n]}, not above`, bandOf[n] <= r.tier); });
    checkTrue(`${r.id} has a formula, or is a badge`, r.kind === 'badge' || typeof Model.formulaFor(r.id) === 'function');
    if (r.kind === 'number') checkTrue(`${r.id} has a unit`, ['cents', 'percent', 'ratio', 'count', 'days', 'months'].indexOf(r.unit) >= 0);
    checkTrue(`${r.id} is lit by some level`, r.kind === 'chart' || r.id === 'collected30' || r.id === 'modelWritten' || L.some(l => l.payoff.metrics.indexOf(r.id) >= 0));
  });
  const recipeIds = new Set(R.map(r => r.id));
  P.forEach(p => {
    checkTrue(`play ${p.id} sits on a planet`, T.levels.planets.some(x => x.id === p.planet));
    checkTrue(`play ${p.id} has five steps`, p.steps.length === 5);
    p.when.forEach(w => checkTrue(`play ${p.id} waits on ${w.of}, a recipe or a fact`, recipeIds.has(w.of) || w.of in keys));
    checkTrue(`play ${p.id} is an option on its planet's pick level`, L.some(l => l.planet === p.planet && (l.fields || []).some(f => f.kind === 'choice' && f.options.some(o => o.id === p.id))));
  });
  /* Copy rules: no em dash, no N/A, no red words. */
  const text = JSON.stringify(T);
  checkTrue('no em dash anywhere in the tables', text.indexOf('\u2014') < 0);
  checkTrue('no "N/A" anywhere in the tables', !/\bN\/A\b/.test(text));
  ['index.html', 'app.js', 'app.css', 'rate.html', 'rate.js', 'rate.css', 'README.md', 'STATUS.md'].forEach(f => checkTrue(`no em dash in ${f}`, fs.readFileSync(A(f), 'utf8').indexOf('\u2014') < 0));
  /* The demo fills everything. */
  Object.keys(keys).forEach(k => checkTrue(`demo has ${k}`, k in T.demo.facts));
  Object.keys(T.demo.facts).forEach(k => checkTrue(`demo fact ${k} is asked somewhere`, k in keys));
  L.filter(l => l.kind === 'quiz').forEach(l => check(`demo answers ${l.id} right`, T.demo.quizzes[l.id], l.quiz.answer));
  L.filter(l => l.kind === 'facts').forEach(l => l.fields.forEach(f => { const v = T.demo.facts[f.key]; if (f.kind === 'cents') checkTrue(`demo ${f.key} is integer cents`, Number.isInteger(v)); if (f.kind === 'text') checkTrue(`demo ${f.key} is text`, typeof v === 'string' && v.length > 0); }));
}

/* ======================================================================
   The store (MM-002): empty is not zero
   ====================================================================== */
section('The store');
{
  const { Store } = fresh();
  check('a fresh browser has no facts', Object.keys(Store.load().facts).length, 0);
  Store.setFact('price', 0);
  check('a typed zero is stored as 0', Store.load().facts.price, 0);
  Store.setFact('price', null);
  checkTrue('clearing removes the fact rather than storing null', !('price' in Store.load().facts));
  Store.setFact('promise', '');
  checkTrue('an empty string is not stored', !('promise' in Store.load().facts));
  Store.setQuiz('F1', 1); check('a quiz answer is kept', Store.load().quizzes.F1, 1);
  Store.setCheck('F12', 'a', true); Store.setCheck('F12', 'a', false);
  checkTrue('an unticked box leaves nothing behind', !('F12' in Store.load().checks));
  Store.setFact('price', 19900);
  const file = Store.exportJson();
  Store.reset(); check('reset clears everything', Object.keys(Store.load().facts).length, 0);
  Store.importJson(file); check('a saved file comes back', Store.load().facts.price, 19900);
  let threw = false; try { Store.importJson('{"x":1}'); } catch (e) { threw = true; }
  checkTrue('a foreign file is refused', threw);
  checkTrue('only the one key is written', Object.keys(global.localStorage.store).join(',') === 'moneymodels.v1');
}

/* ======================================================================
   The engine (MM-003): nothing computes from nothing; the demo lights all
   ====================================================================== */
section('The engine, empty');
{
  const { Model, Store } = fresh();
  const st = Store.load();
  check('no recipe is ready on a blank state', Model.recipes(st).filter(r => r.ready).length, 0);
  check('every recipe names what it is missing', Model.recipes(st).filter(r => r.missing.length > 0).length, Model.recipes(st).length);
  const P = Model.planets(st);
  check('nothing done', P.done, 0); check('no ring', P.rings, 0);
  checkTrue('every planet sits on orbit 0', P.planets.every(p => p.orbit === 0));
  const n = Model.next(st, 3);
  check('three next levels', n.length, 3);
  checkTrue('next up never goes above band 2 before band 1 is done everywhere', n.every(x => x.level.band <= 2));
  check('the first thing to do is Foundations 1', n[0].level.id, 'F1');
  check('no play is open', Model.plays(st).filter(p => p.open).length, 0);
  check('a lone typed zero makes a recipe part-ready but not ready', (Store.setFact('deliveryCost', 0), Model.recipe('gpPerSale', Store.load()).ready), false);
  check('...and its missing list is exactly the price', Model.recipe('gpPerSale', Store.load()).missing.map(m => m.key).join(','), 'price');
}
section('The engine, demo');
{
  const { T, Model, Store } = fresh();
  const st = Store.loadDemo(T.demo, T.levels.levels);
  const P = Model.planets(st);
  check('every level done', P.done, 90); check('five rings', P.rings, 5);
  checkTrue('every planet on orbit 5', P.planets.every(p => p.orbit === 5));
  check('nothing next', Model.next(st, 3).length, 0);
  const R = {}; Model.recipes(st).forEach(r => { R[r.id] = r; });
  checkTrue('every recipe is ready with the example numbers', Object.keys(R).every(k => R[k].ready), Object.keys(R).filter(k => !R[k].ready).join(','));
  /* The arithmetic, by hand, in cents. */
  check('gross profit per sale = 199 - 60', R.gpPerSale.value, 13900);
  checkTrue('margin = 139/199', near(R.grossMargin.value, 69.85, 0.01));
  check('CAC = 6000/40', R.cac.value, 15000);
  check('attraction GP = 500 - 120', R.attrGp.value, 38000);
  check('upsell expected = 900 x 25%', R.upExpected.value, 22500);
  check('downsell expected = 150 x 75% x 40%', R.downExpected.value, 4500);
  checkTrue('continuity month 1 = 109 x 60%', near(R.gp30.value - 38000 - 22500 - 4500, 6540, 0.01));
  checkTrue('30-day cash = the four added', near(R.gp30.value, 71540, 0.01));
  checkTrue('30-day ratio = 715.4 / 150', near(R.ratio30.value, 4.769, 0.001));
  check('the ratio is good', Model.status('ratio30', R.ratio30.value), 'good');
  check('expected months = 100 / 8', R.expectedMonths.value, 12.5);
  checkTrue('continuity lifetime = 109 x 60% x 12.5', near(R.contLtgp.value, 81750, 0.01));
  checkTrue('LTGP = 380 + 225 + 45 + 817.5', near(R.ltgp.value, 146750, 0.01));
  checkTrue('LTGP:CAC ~ 9.8', near(R.ltgpCac.value, 9.78, 0.01));
  check('payback on day 0 (the attraction offer alone beats CAC)', R.paybackDays.value, 0);
  checkTrue('continuity charged on day 42 is left out of the verified 30-day figure', near(R.cash30Verified.value, 38000 + 22500 + (45000 * 0.34 - 30000) * 0.75 * 0.4, 0.01));
  checkTrue('baseline ratio = 199 / 150', near(R.baselineRatio.value, 1.327, 0.001));
  checkTrue('effective upsell take = 85% x 80% x 25%', near(R.effectiveUpTake.value, 17, 0.01));
  checkTrue('break-even take on a 10% raise = 25 x 900 / 1020', near(R.breakEvenTake.value, 22.06, 0.01));
  checkTrue('customer growth = 55/40 - 1', near(R.customerGrowth.value, 37.5, 0.01));
  checkTrue('the growth curve is capped at capacity', R.growthCurve.value.series[0].points.every(p => p <= 80) && R.growthCurve.value.series[0].points[11] === 80);
  checkTrue('the retention curve starts at 100 and falls', R.retentionCurve.value.points[0] === 100 && R.retentionCurve.value.points[12] < 40);
  checkTrue('the funnel starts from 100 leads and narrows', R.funnel.value.rows[0].value === 100 && R.funnel.value.rows[1].value === 10);
  const plays = Model.plays(st);
  checkTrue('win your money back is open (margin 70%)', plays.find(p => p.id === 'winBack').open);
  checkTrue('the giveaway waits (cost per lead $15)', !plays.find(p => p.id === 'giveaway').open);
  checkTrue('pay less now waits (main offer $199)', !plays.find(p => p.id === 'payLessNow').open);
  checkTrue('the chosen plays are marked', plays.filter(p => p.chosen).map(p => p.id).sort().join(',') === 'default,giveaway,paymentPlan,rollover,winBack');
}
section('The engine, edges');
{
  const { T, Model, Store } = fresh();
  Store.loadDemo(T.demo, T.levels.levels);
  Store.setFact('newCustomers', 0);
  let r = Model.recipe('cac', Store.load());
  checkTrue('zero customers: CAC says why rather than dividing', !r.ready && /nothing to divide/.test(r.note));
  Store.setFact('newCustomers', 40); Store.setFact('churn', 0);
  r = Model.recipe('expectedMonths', Store.load());
  checkTrue('zero churn: months say why rather than Infinity', !r.ready && /ever leaves/.test(r.note));
  Store.setFact('churn', 8); Store.setFact('attrPrice', 0);
  r = Model.recipe('attrGp', Store.load());
  check('a free attraction offer computes (typed zero is real)', r.value, -12000);
  Store.setFact('contFirstDays', 0);
  r = Model.recipe('cash30Verified', Store.load());
  checkTrue('continuity charged at signup counts inside 30 days', near(r.value, -12000 + 22500 + (45000 * 0.34 - 30000) * 0.75 * 0.4 + 6540, 0.01));
  check('fmt cents', Model.fmt(123456, 'cents'), '$1,235');
  check('fmt negative cents', Model.fmt(-1100, 'cents'), '-$11');
  check('fmt percent', Model.fmt(69.85, 'percent'), '69.9%');
  check('fmt ratio', Model.fmt(4.769, 'ratio'), '4.8x');
  check('fmt null', Model.fmt(null, 'cents'), 'not yet');
}

/* ======================================================================
   The pictures (MM-004): every chart draws from the demo, with a table twin
   ====================================================================== */
section('The pictures');
{
  const { T, Model, Store, Charts } = fresh();
  const st = Store.loadDemo(T.demo, T.levels.levels);
  const R = {}; Model.recipes(st).forEach(r => { R[r.id] = r; });
  Object.keys(R).filter(k => R[k].kind === 'chart').forEach(k => {
    const svg = Charts.draw(R[k].value, Model.fmt), tbl = Charts.table(R[k].value, Model.fmt);
    checkTrue(`${k} draws an svg with a title`, /^<svg /.test(svg) && /<title>/.test(svg));
    checkTrue(`${k} has a table twin with rows`, /<tr>/.test(tbl));
    checkTrue(`${k} uses no hex colour outside the validated hues`, (svg.match(/#[0-9a-f]{6}/gi) || []).every(h => Object.keys(Charts.HUES).some(n => Charts.HUES[n].toLowerCase() === h.toLowerCase()) || ['#ffd27a', '#12151b', '#0a0c10'].indexOf(h.toLowerCase()) >= 0), 'the sun and ink aside');
  });
  const sky = Charts.sky(Model.planets(st).planets, 2);
  checkTrue('the sky draws six planets as links', (sky.match(/<a href="#planet\//g) || []).length === 6);
  checkTrue('the empty sky draws too', /<svg /.test(Charts.sky(Model.planets(Store.blank()).planets, 0)));
  checkTrue('a ring draws', /<svg /.test(Charts.ring(3, 15, 'blue')));
  checkTrue('a meter draws', /<svg /.test(Charts.meter(1.5, [{ to: 1, label: 'a', status: 'out' }, { to: 2, label: 'b', status: 'watch' }, { to: 4, label: 'c', status: 'good' }], 'ratio', Model.fmt)));
}


/* ======================================================================
   The rating (MM-007): the rules, the score, the moves
   ====================================================================== */
section('The rating: rules');
{
  const { T, Model, Rate } = fresh();
  const RT = T.rating, fields = {}; T.levels.levels.forEach(l => (l.fields || []).forEach(f => { fields[f.key] = f; }));
  check('the part weights add to 100', RT.parts.reduce((s, p) => s + p.weight, 0), 100);
  RT.parts.forEach(p => {
    checkTrue(`${p.id} has measures whose weights add to 100`, p.measures.reduce((s, m) => s + m.weight, 0) === 100);
    checkTrue(`${p.id} has at least one measure that is not optional`, p.measures.some(m => !m.optional));
    p.measures.forEach(m => checkTrue(`${p.id}.${m.id} says what it is and has a target`, typeof m.says === 'string' && (m.id === 'design' || m.target > 0)));
    if (p.checklist) checkTrue(`${p.id} checklist ${p.checklist} is a checklist level`, (Model.level(p.checklist) || {}).kind === 'checklist');
    if (p.offer) checkTrue(`${p.id} names a real offer`, RT.offers.some(o => o.id === p.offer));
  });
  RT.core.forEach(k => checkTrue(`core fact ${k} is asked by a level`, !!fields[k]));
  RT.offers.forEach(o => { o.keys.forEach(k => checkTrue(`${o.id} fact ${k} is asked by a level`, !!fields[k])); Object.keys(o.none).forEach(k => checkTrue(`${o.id} zero ${k} is a real fact`, !!fields[k])); checkTrue(`${o.id} zeros cover its own facts`, o.keys.every(k => k in o.none)); });
  RT.form.forEach(sec => sec.keys.concat(sec.optional || []).forEach(k => { checkTrue(`form box ${k} is asked by a level`, !!fields[k]); checkTrue(`form box ${k} is a number`, ['cents', 'percent', 'count', 'days'].indexOf(fields[k].kind) >= 0); }));
  const boxes = [].concat(...RT.form.map(sec => sec.keys.concat(sec.optional || [])));
  check('no box appears twice on the form', new Set(boxes).size, boxes.length);
  checkTrue('every fact the rating needs has a box', RT.core.concat(...RT.offers.map(o => o.keys)).every(k => boxes.indexOf(k) >= 0));
  RT.moves.forEach(m => {
    checkTrue(`move ${m.id} has a label, a how and a lesson that exists`, typeof m.label === 'string' && typeof m.how === 'string' && !!Model.level(m.level));
    m.changes.forEach(c => { checkTrue(`move ${m.id} changes ${c.key}, a real fact with a short name`, !!fields[c.key] && typeof RT.names[c.key] === 'string'); checkTrue(`move ${m.id} op is add, mul or set`, ['add', 'mul', 'set'].indexOf(c.op) >= 0); });
    (m.when || []).forEach(w => checkTrue(`move ${m.id} waits on ${w.key}, a real fact`, !!fields[w.key]));
    if (m.needs) checkTrue(`move ${m.id} needs a real offer`, RT.offers.some(o => o.id === m.needs));
  });
  RT.additions.forEach(a => checkTrue(`addition ${a.id} states its assumption and its lesson exists`, typeof a.assumes === 'string' && /^Assumes /.test(a.assumes) && !!Model.level(a.level) && RT.offers.some(o => o.id === a.offer)));
  checkTrue('verdicts run from high to low and end at 0', RT.verdicts.every((v, i) => i === 0 || v.min < RT.verdicts[i - 1].min) && RT.verdicts[RT.verdicts.length - 1].min === 0);
  checkTrue('no em dash in the rating rules', JSON.stringify(RT).indexOf('\u2014') < 0);
  checkTrue('Rate.field finds a box', Rate.field('upTake').kind === 'percent');
}
section('The rating: empty and part-filled');
{
  const { Rate, Store } = fresh();
  let R = Rate.read(Store.load());
  check('nothing typed: no score', R.ready, false); check('...and score is null, not 0', R.score, null);
  check('...fourteen answers named as missing', R.missing.length, 14);
  check('...no moves offered', R.moves.length, 0);
  Store.setFact('adSpend', 300000); Store.setFact('newCustomers', 20); Store.setFact('attrPrice', 50000); Store.setFact('attrCost', 15000);
  R = Rate.read(Store.load());
  check('core typed, offers unanswered: still no score', R.ready, false);
  check('...but the cost of a customer is already there', R.figures.cac, 15000);
  check('...ten answers left', R.missing.length, 10);
  ['hasUpsell', 'hasDownsell', 'hasContinuity'].forEach(k => Store.setFact(k, 'no'));
  R = Rate.read(Store.load());
  check('"not yet" three times is an answer: a score', R.ready, true);
  check('30-day cash is the first offer alone', R.figures.cash30, 35000);
  checkTrue('30-day ratio = 350 / 150', near(R.figures.ratio30, 2.333, 0.001));
  check('a month of customers = 20 x 350 - 3000', R.figures.month30, 400000);
  check('lifetime equals the first offer when nothing follows it', R.figures.ltgp, 35000);
  check('absent offers score 0', R.parts.filter(p => p.absent).map(p => p.score).join(','), '0,0,0');
  check('economics: ratio full, LTGP:CAC 2.33/3, margin full = 50 + 30x0.778 + 20', R.parts[0].score, 93);
  check('attraction: covers the customer, nothing else rated', R.parts[1].score, 100);
  check('score = 40% of 93 + 15% of 100', R.score, 52);
  check('verdict', R.verdict.label, 'Working, with gaps');
  const by = {}; R.moves.forEach(m => { by[m.id] = m; });
  check('add an upsell at 2x, 30% cost share, 1 in 5: 20 x (1000 - 300) x 20%', by.addUpsell.d30, 280000);
  check('...its assumption is stated', /^Assumes /.test(by.addUpsell.assumes), true);
  check('add continuity: 20 x (125 - 37.5) x 40% in the month', by.addContinuity.d30, 70000);
  check('...and ten months of it over a lifetime', by.addContinuity.dLife, 700000);
  checkTrue('a downsell cannot be sized without an upsell, and says so', by.addDownsell.d30 === null && /follows an upsell/.test(by.addDownsell.blocked));
  check('price up 10%: 20 x $50', by.attrPriceUp.d30, 100000);
  check('customers 10% cheaper: $300 saved', by.cacDown.d30, 30000);
  check('10% more buyers: 2 more x $350', by.moreBuyers.d30, 70000);
  checkTrue('no upsell move is offered for an upsell that does not exist', !by.upTakeUp && !by.upPriceUp);
  check('ranked by the first 30 days, the upsell leads', Rate.rank(R.moves, 'd30')[0].id, 'addUpsell');
  check('ranked by lifetime, continuity leads', Rate.rank(R.moves, 'life')[0].id, 'addContinuity');
  Store.setFact('attrPrice', 0);
  R = Rate.read(Store.load());
  checkTrue('a free first offer: additions cannot be sized, and say why', /Needs a paid first offer/.test(R.moves.find(m => m.id === 'addUpsell').blocked));
  check('...and the ratio is below zero, not hidden', R.figures.ratio30 < 0, true);
  Store.setFact('adSpend', 0);
  R = Rate.read(Store.load());
  checkTrue('free customers: no ratio to divide, but still a score', R.ready && R.figures.ratio30 === null && R.figures.freeCustomers === true);
}
section('The rating: the example');
{
  const { T, Rate, Store, Model } = fresh();
  const st = Store.loadDemo(T.demo, T.levels.levels);
  const R = Rate.read(st);
  check('ready', R.ready, true);
  checkTrue('timing is known, so the 30 days are the checked figure', R.figures.timed && near(R.figures.cash30, Model.recipe('cash30Verified', st).value, 0.01));
  checkTrue('a month of customers = 40 x 560.9 - 6000', near(R.figures.month30, 40 * 56090 - 600000, 1));
  checkTrue('score is high and every part has one', R.score >= 85 && R.parts.every(p => typeof p.score === 'number'));
  const by = {}; R.moves.forEach(m => { by[m.id] = m; });
  checkTrue('continuity at signup is worth its first month: 40 x 65.4', near(by.contAtSignup.d30, 40 * 6540, 1));
  check('...and nothing over a lifetime (the same cash, sooner)', Math.round(by.contAtSignup.dLife), 0);
  checkTrue('churn down a quarter is worth nothing in 30 days and the most over a lifetime', by.churnDown.d30 === 0 && Rate.rank(R.moves, 'life')[0].id === 'churnDown');
  checkTrue('more downsell takers lose money in 30 days here: the first payment does not cover delivery', by.downTakeUp.d30 < 0 && by.downTakeUp.dLife > 0);
  checkTrue('every move reports where it started and ended', R.moves.every(m => m.kind !== 'tune' || m.changes.every(c => c.from !== c.to)));
  checkTrue('no "add an offer" move when every offer exists', !R.moves.some(m => m.kind === 'add'));
  check('every check is ticked, so nothing to fix', R.fixes.length, 0);
  Store.setCheck('U9', 'everyoneAsked', false);
  const R2 = Rate.read(Store.load());
  check('untick one: it is the fix', R2.fixes.map(f => f.id).join(','), 'everyoneAsked');
  checkTrue('...and the upsell part drops', R2.parts.find(p => p.id === 'up').score < R.parts.find(p => p.id === 'up').score);
  /* A move never writes: the store is as it was. */
  check('reading the rating changes nothing stored', JSON.stringify(Store.load().facts), JSON.stringify(st.facts));
}
section('The rating: starting points, taps, stress and what-if (MM-008)');
{
  const { T, Model, Rate, Store, Inputs } = fresh();
  const RT = T.rating, fields = {}; T.levels.levels.forEach(l => (l.fields || []).forEach(f => { fields[f.key] = f; }));
  const flags = RT.offers.map(o => o.flag);
  checkTrue('there are starting points and a note that they are made up', RT.starts.length >= 5 && /made-up/.test(RT.startsNote) && /not a benchmark/.test(RT.startsNote));
  RT.starts.forEach(s => {
    Object.keys(s.facts).forEach(k => {
      checkTrue(`start ${s.id}: ${k} is a real fact or an offer flag`, !!fields[k] || flags.indexOf(k) >= 0);
      if (fields[k] && fields[k].kind === 'cents') checkTrue(`start ${s.id}: ${k} is whole cents`, Number.isInteger(s.facts[k]));
    });
    checkTrue(`start ${s.id} answers every offer, yes or not yet`, flags.every(f => s.facts[f] === 'yes' || s.facts[f] === 'no'));
    const R = Rate.read({ facts: s.facts, checks: {} });
    checkTrue(`start ${s.id} rates with one tap`, R.ready && typeof R.score === 'number' && R.missing.length === 0);
    checkTrue(`start ${s.id} has moves to try and a stress test to run`, R.moves.some(m => m.d30 > 0 || m.dLife > 0) && R.stress.length >= 3);
  });
  /* Values to tap. */
  const boxes = [].concat(...RT.form.map(sec => sec.keys.concat(sec.optional || [])));
  boxes.forEach(k => checkTrue(`box ${k} has values to tap`, Array.isArray(RT.picks[k]) && RT.picks[k].length >= 3 && RT.picks[k].every(x => typeof x === 'number' && x >= 0)));
  boxes.filter(k => fields[k].kind === 'percent').forEach(k => checkTrue(`box ${k} offers percents no higher than 100`, RT.picks[k].every(x => x <= 100)));
  Object.keys(RT.picksShareOf).forEach(k => checkTrue(`${k} is offered as a share of ${RT.picksShareOf[k]}, both money`, fields[k].kind === 'cents' && fields[RT.picksShareOf[k]].kind === 'cents'));
  RT.form.forEach(sec => checkTrue(`form section ${sec.id} says what it is for`, typeof sec.what === 'string' && sec.what.length > 40));
  /* One tap of minus or plus. */
  check('a blank box and a plus is an answer', Inputs.step('cents', undefined, 1), 500);
  check('$50 steps by $5', Inputs.step('cents', 5000, 1), 5500);
  check('$100 steps down to $95, not $75', Inputs.step('cents', 10000, -1), 9500);
  check('an odd price snaps to the next step', Inputs.step('cents', 12300, 1), 12500);
  check('nothing goes below zero', Inputs.step('cents', 0, -1), 0);
  check('a percent stops at 100', Inputs.step('percent', 100, 1), 100);
  check('a small percent moves by 1', Inputs.step('percent', 8, 1), 9);
  check('a large percent moves by 5', Inputs.step('percent', 25, 1), 30);
  check('a count moves by 1 when small', Inputs.step('count', 8, -1), 7);
  /* Stress tests are moves pointed the other way. */
  RT.stress.forEach(m => { checkTrue(`stress ${m.id} has a label and says how`, typeof m.label === 'string' && typeof m.how === 'string'); m.changes.forEach(c => checkTrue(`stress ${m.id} changes ${c.key}, a real fact with a short name`, !!fields[c.key] && typeof RT.names[c.key] === 'string')); });
  const ids = RT.moves.concat(RT.additions, RT.stress).map(m => m.id);
  check('no two moves share an id', new Set(ids).size, ids.length);
  const st = Store.loadDemo(T.demo, T.levels.levels), R = Rate.read(st), sb = {}; R.stress.forEach(m => { sb[m.id] = m; });
  check('ads 30% dearer costs exactly the extra spend: $1,800', sb.adsDearer.d30, -180000);
  checkTrue('a fifth fewer buyers loses their 30-day cash: 8 x 560.9', near(sb.fewerBuyers.d30, -8 * 56090, 1));
  checkTrue('churn doubling costs nothing in 30 days and a lot over a lifetime', sb.churnDouble.d30 === 0 && sb.churnDouble.dLife < 0);
  checkTrue('double the spend: 24 more customers for $6,000 more', near(sb.spendDouble.d30, 24 * 56090 - 600000, 1));
  checkTrue('delivery costs up 20% reaches every offer that exists', sb.costsUp.changes.map(c => c.key).sort().join(',') === 'attrCost,contCost,downCost,upCost');
  /* What-if: a stack is the moves laid one on another. */
  const one = { facts: RT.starts.find(s => s.id === 'local').facts, checks: {} }, R1 = Rate.read(one), by = {}; R1.moves.forEach(m => { by[m.id] = m; });
  let w = Rate.whatIf(one, []);
  checkTrue('an empty what-if changes nothing', w.d30 === 0 && w.dScore === 0 && Object.keys(w.facts).length === 0);
  w = Rate.whatIf(one, ['addUpsell']);
  check('one move in a what-if equals the move alone', w.d30, by.addUpsell.d30); check('...and its score', w.to.score, by.addUpsell.scoreTo);
  w = Rate.whatIf(one, ['addDownsell']);
  check('a downsell alone cannot be laid without an upsell: skipped', w.skipped.join(','), 'addDownsell');
  w = Rate.whatIf(one, ['addUpsell', 'addDownsell', 'addContinuity']);
  check('...but laid after an upsell it applies', w.applied.join(','), 'addUpsell,addDownsell,addContinuity');
  checkTrue('three offers added lift the score a lot', w.to.score - w.from.score >= 25 && w.d30 > by.addUpsell.d30);
  checkTrue('the facts it would write are the new offers', ['hasUpsell', 'upPrice', 'hasDownsell', 'downPrice', 'hasContinuity', 'contPrice', 'churn'].every(k => k in w.facts));
  const w2 = Rate.whatIf(one, ['addUpsell', 'cacDown', 'adsDearer']);
  checkTrue('a move and a stress stack: 10% cheaper then 30% dearer is 17% dearer', near(w2.facts.adSpend, one.facts.adSpend * 0.9 * 1.3, 1));
  check('a what-if never writes', JSON.stringify(one.facts), JSON.stringify(RT.starts.find(s => s.id === 'local').facts));
  /* Keeping it: the store takes the changed facts and nothing else moves. */
  Store.swap({ facts: Object.assign({ promise: 'kept' }, one.facts), quizzes: { F1: 1 }, checks: {} });
  const st2 = Store.load(); Object.keys(w.facts).forEach(k => { st2.facts[k] = w.facts[k]; }); Store.swap(st2);
  checkTrue('kept numbers rate the same as the what-if said', Rate.read(Store.load()).score === w.to.score && Store.load().facts.promise === 'kept' && Store.load().quizzes.F1 === 1);
}
section('The boxes (shared/inputs.js)');
{
  const { Inputs } = fresh();
  check('blank is null', Inputs.parse('cents', ''), null); check('spaces are null', Inputs.parse('percent', '  '), null);
  check('0 is zero', Inputs.parse('cents', '0'), 0);
  check('dollars become cents', Inputs.parse('cents', '$1,250.50'), 125050);
  check('a percent keeps its number', Inputs.parse('percent', '25%'), 25);
  check('a count rounds', Inputs.parse('count', '40.4'), 40);
  check('words are null', Inputs.parse('cents', 'abc'), null);
  check('cents show as dollars', Inputs.show('cents', 125050), '1,250.50'); check('nothing shows as nothing', Inputs.show('cents', undefined), '');
}

/* ======================================================================
   The page: CSP, scripts, markup
   ====================================================================== */
section('The page');
{
  const html = fs.readFileSync(A('index.html'), 'utf8');
  checkTrue('index.html has a CSP with no inline scripts', /Content-Security-Policy/.test(html) && /script-src 'self';/.test(html) && !/<script>[^<]/.test(html));
  checkTrue('index.html loads its modules in order', /tables\.js[\s\S]*store\.js[\s\S]*inputs\.js[\s\S]*model\.js[\s\S]*charts\.js[\s\S]*app\.js/.test(html));
  checkTrue('index.html has the five views', ['view-sky', 'view-planet', 'view-kpis', 'view-plays', 'view-model'].every(id => html.indexOf('id="' + id + '"') >= 0));
  checkTrue('the level panel is marked LIVE-FORM', /LIVE-FORM/.test(html) && /LIVE-FORM/.test(fs.readFileSync(A('app.js'), 'utf8')));
  checkTrue('the page says nothing leaves the browser', /stays in this browser/.test(html));
  const rate = fs.readFileSync(A('rate.html'), 'utf8');
  checkTrue('rate.html has a CSP with no inline scripts', /Content-Security-Policy/.test(rate) && /script-src 'self';/.test(rate) && !/<script>[^<]/.test(rate));
  checkTrue('rate.html loads its modules in order', /tables\.js[\s\S]*store\.js[\s\S]*inputs\.js[\s\S]*model\.js[\s\S]*engines\/rate\.js[\s\S]*charts\.js[\s\S]*"rate\.js"/.test(rate));
  checkTrue('rate.html form is marked LIVE-FORM: built once', /LIVE-FORM: built once/.test(rate));
  checkTrue('every number on rate.html can be set without typing: a minus, a plus and values to tap', /data-step="-1"/.test(fs.readFileSync(A('rate.js'), 'utf8')) && /data-pick=/.test(fs.readFileSync(A('rate.js'), 'utf8')) && /data-start=/.test(fs.readFileSync(A('rate.js'), 'utf8')));
  checkTrue('rate.js never asks with a dialog', !/\b(confirm|alert|prompt)\(/.test(fs.readFileSync(A('rate.js'), 'utf8')));
  checkTrue('the workbook links to the rating page', /href="rate\.html"/.test(html));
  checkTrue('the tests are in CI', /node moneymodels\/test\/run\.js/.test(fs.readFileSync(path.join(ROOT, '.github/workflows/test.yml'), 'utf8')));
  const dec = fs.readFileSync(A('DECISIONS.md'), 'utf8'), nums = (dec.match(/^## MM-(\d{3})/gm) || []).map(m => Number(m.slice(6)));
  checkTrue('the decision log counts MM-001 upward without a gap', nums.length > 0 && nums.every((n, i) => n === i + 1), nums.join(','));
}

delete global.localStorage;
console.log('\n' + passed + ' checks passed' + (failures.length ? ', ' + failures.length + ' failed' : ''));
if (failures.length) { failures.forEach(f => console.log('  FAIL ' + f)); process.exit(1); }
