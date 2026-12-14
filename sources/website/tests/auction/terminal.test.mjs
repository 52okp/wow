import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSearch, matchesSearch, change24h, makeCandles, movingAverage, calculateMacd, filterQuotes } from '../../public/ah/terminal.js';

test('batch names, exact IDs and item links; reject excessive searches', () => {
  const parsed = parseSearch('亚麻布；2589\nhttps://example.test/items/14047-runecloth\n|cffffffff|Hitem:13446:0:0:0|h[特效治疗药水]|h|r');
  assert.deepEqual(parsed.terms, ['亚麻布', '2589', '14047', '13446']);
  assert(matchesSearch(2589, '亚麻布', parsed.terms));
  assert(!matchesSearch(12589, '其它', ['2589']));
  assert(parseSearch(Array(21).fill('布').join(';')).error);
  assert(parseSearch('2589:123').error);
});

test('24h comparison uses observation time, has short-history fallback and handles missing baseline', () => {
  const h = 3600000;
  const points = [{time:0,min:10},{time:24*h,min:20},{time:47*h,min:25}];
  assert.deepEqual(change24h(points, {time:48*h,minimum:30}), {value:.5,reference:20,time:24*h,fallback:false});
  assert.equal(change24h(points.slice(2), {time:48*h,minimum:30}).fallback, true);
  assert.equal(change24h([{time:48*h,min:0}], {time:48*h,minimum:30}), null);
  assert.equal(change24h([{time:48*h,min:20}], {time:48*h,minimum:30}), null);
});

test('quote candle aggregation preserves gaps, prior close and last observed quantity', () => {
  const h=3600000;
  const bars = makeCandles([{time:0,min:20,quantity:10},{time:h/2,min:30,quantity:5},{time:3*h,min:15,quantity:8}], '1h');
  assert.equal(bars.length,2);
  assert.deepEqual(bars.map(b=>[b.time,b.open,b.high,b.low,b.close,b.quantity]), [[0,20,30,20,30,5],[3*h,30,30,15,15,8]]);
  assert.deepEqual(movingAverage(bars,2),[null,22.5]);
});

test('combined filters, multi-quality, equipment subclass and numeric prices', () => {
  const catalog = new Map([[1,{name:'长剑',category:'武器',subclass:'单手剑',slot:'主手',quality:'精良',level:30}], [2,{name:'法杖',category:'武器',subclass:'法杖',slot:'双手',quality:'优秀',level:20}], [3,{name:'无等级'}]]);
  const quotes=[{id:1,minimum:10000,quantity:5},{id:2,minimum:20000,quantity:10},{id:3,minimum:null,quantity:2}];
  assert.deepEqual(filterQuotes(quotes,catalog,{q:'',qualities:'精良,优秀',maxPrice:'1',min:'0'}).map(x=>x.id),[1]);
  assert.deepEqual(filterQuotes(quotes,catalog,{q:'',category:'武器',subclass:'法杖',slot:'双手'}).map(x=>x.id),[2]);
  assert.deepEqual(filterQuotes(quotes,catalog,{q:'',watch:true},new Set([1])).map(x=>x.id),[1]);
  assert.deepEqual(filterQuotes(quotes,catalog,{q:'',sort:'price-desc'}).map(x=>x.id),[2,1,3]);
});

test('MACD needs warm-up and constant quotes produce zero momentum', () => {
  const constant = calculateMacd(Array.from({length:40}, () => ({close:100})));
  assert(constant.slice(0,25).every(value=>value===null));
  assert.deepEqual(constant.at(-1), {dif:0,dea:0,histogram:0});
  const rising = calculateMacd(Array.from({length:40}, (_,i)=>({close:100+i*10})));
  assert(rising.at(-1).dif > 0);
  assert(rising.at(-1).histogram > 0);
});
