/* ==========================================================================
   moneymodels/shared/inputs.js, reading and showing a typed box. MM-007.
   --------------------------------------------------------------------------
   One place for what a box means, used by the workbook (app.js) and the
   rating page (rate.js). Empty is not zero: a blank box parses to null and
   the store drops the fact; a typed 0 is 0. Money is typed in dollars and
   kept in integer cents; percents are whole numbers.

     Inputs.parse(kind, raw)   -> number | null
     Inputs.show(kind, value)  -> the text to put back in the box
     Inputs.AFFIX              { kind: [before, after] }
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) { root.MM = root.MM || {}; root.MM.Inputs = api; }
})(typeof self !== 'undefined' ? self : null, function () {
  'use strict';
  function parse(kind, raw) {
    var s = String(raw === null || raw === undefined ? '' : raw).replace(/[$,%\s]/g, '');
    if (s === '' || s === '-' || s === '.') return null;
    var x = Number(s); if (!isFinite(x)) return null;
    if (kind === 'cents') return Math.round(x * 100);
    if (kind === 'count' || kind === 'days') return Math.round(x);
    return Math.round(x * 100) / 100;
  }
  function show(kind, v) {
    if (v === null || v === undefined) return '';
    if (kind === 'cents') return (v / 100).toLocaleString('en-US', { minimumFractionDigits: v % 100 ? 2 : 0, maximumFractionDigits: 2 });
    return String(v);
  }
  var AFFIX = { cents: ['$', ''], percent: ['', '%'], count: ['', ''], days: ['', 'days'] };
  return { parse: parse, show: show, AFFIX: AFFIX };
});
