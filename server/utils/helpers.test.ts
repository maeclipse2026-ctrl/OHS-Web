import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeArabic,
  sanitizeText,
  isSafeUrl,
  getWeekdayKeyForDate,
  getCountdownDays,
} from './helpers';

test('normalizeArabic ignores diacritics and normalizes alef and ya variants', () => {
  assert.equal(normalizeArabic('أَحمَد إِبْرَاهِيم آدَم'), 'احمد ابراهيم ادم');
  assert.equal(normalizeArabic('مُصْطَفَى وَعَلِي'), 'مصطفي وعلي');
  assert.equal(normalizeArabic('الْأَحْيَاءُ'), normalizeArabic('الاحياء'));
  assert.equal(normalizeArabic('  Math   Homework  '), 'math homework');
});

test('sanitizeText strips script tags and HTML', () => {
  assert.equal(sanitizeText('<script>alert(1)</script>Hello <b>World</b>'), 'Hello World');
  assert.equal(sanitizeText('<img src=x onerror=alert(1)>Test'), 'Test');
});

test('isSafeUrl allows relative and http/https URLs and blocks javascript:/data:', () => {
  assert.equal(isSafeUrl('/api/files/123'), true);
  assert.equal(isSafeUrl('https://example.com/a.png'), true);
  assert.equal(isSafeUrl('javascript:alert(1)'), false);
  assert.equal(isSafeUrl('data:text/html,<h1>x</h1>'), false);
  assert.equal(isSafeUrl('//evil.com'), false);
});

test('getWeekdayKeyForDate accurately maps calendar dates to weekdays', () => {
  // 2026-12-02 is Wednesday
  assert.equal(getWeekdayKeyForDate('2026-12-02'), 'wed');
  assert.equal(getWeekdayKeyForDate('2026-12-04'), 'fri');
  assert.equal(getWeekdayKeyForDate('2026-12-05'), 'sat');
  assert.equal(getWeekdayKeyForDate('2026-12-06'), 'sun');
});

test('getCountdownDays computes exact day offsets in Asia/Baghdad timezone', () => {
  const fixedNow = new Date('2026-12-02T09:00:00+03:00');
  assert.equal(getCountdownDays('2026-12-02', 'Asia/Baghdad', fixedNow), 0);
  assert.equal(getCountdownDays('2026-12-03', 'Asia/Baghdad', fixedNow), 1);
  assert.equal(getCountdownDays('2026-12-07', 'Asia/Baghdad', fixedNow), 5);
  assert.equal(getCountdownDays('2026-11-30', 'Asia/Baghdad', fixedNow), -2);
});
