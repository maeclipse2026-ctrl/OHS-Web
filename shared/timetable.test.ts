import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SUBJECTS,
  TIMETABLE,
  SCHOOL_DAYS,
  SECTIONS,
  getDayLessons,
  validateTimetable,
} from './timetable.js';

test('startup validation passes and confirms 6 periods per day', () => {
  assert.equal(validateTimetable(), true);
  assert.equal(Object.keys(SUBJECTS).length, 13);
  for (const sec of SECTIONS) {
    for (const day of SCHOOL_DAYS) {
      assert.equal(TIMETABLE[sec][day].length, 6);
    }
  }
});

test('Section A matches exact specification for Sun-Thu', () => {
  assert.deepEqual(TIMETABLE.A.sun, ['ARABIC', 'PHYSICS', 'BIOLOGY', 'ISLAMIC', 'ART', 'CHEMISTRY']);
  assert.deepEqual(TIMETABLE.A.mon, ['MATH', 'SOCIAL', 'PHYSICS', 'ARABIC', 'PE', 'ENGLISH']);
  assert.deepEqual(TIMETABLE.A.tue, ['SOCIAL', 'ARABIC', 'COMPUTER', 'CHEMISTRY', 'ENGLISH', 'MATH']);
  assert.deepEqual(TIMETABLE.A.wed, ['FRENCH', 'MATH', 'ENGLISH', 'ISLAMIC', 'ARABIC', 'SOCIAL']);
  assert.deepEqual(TIMETABLE.A.thu, ['ENGLISH', 'ETHICS', 'COMPUTER', 'BIOLOGY', 'MATH', 'FRENCH']);
});

test('Section B matches exact specification for Sun-Thu', () => {
  assert.deepEqual(TIMETABLE.B.sun, ['PHYSICS', 'ARABIC', 'SOCIAL', 'BIOLOGY', 'CHEMISTRY', 'MATH']);
  assert.deepEqual(TIMETABLE.B.mon, ['SOCIAL', 'PHYSICS', 'ENGLISH', 'ETHICS', 'MATH', 'ARABIC']);
  assert.deepEqual(TIMETABLE.B.tue, ['COMPUTER', 'SOCIAL', 'ISLAMIC', 'ENGLISH', 'PE', 'ARABIC']);
  assert.deepEqual(TIMETABLE.B.wed, ['CHEMISTRY', 'PE', 'ARABIC', 'SOCIAL', 'MATH', 'ENGLISH']);
  assert.deepEqual(TIMETABLE.B.thu, ['BIOLOGY', 'ENGLISH', 'ISLAMIC', 'MATH', 'ART', 'COMPUTER']);
});

test('Section C matches exact specification for Sun-Thu', () => {
  assert.deepEqual(TIMETABLE.C.sun, ['BIOLOGY', 'ISLAMIC', 'MATH', 'CHEMISTRY', 'ARABIC', 'SOCIAL']);
  assert.deepEqual(TIMETABLE.C.mon, ['COMPUTER', 'ARABIC', 'SOCIAL', 'ENGLISH', 'ETHICS', 'MATH']);
  assert.deepEqual(TIMETABLE.C.tue, ['PHYSICS', 'ENGLISH', 'ARABIC', 'PE', 'COMPUTER', 'SOCIAL']);
  assert.deepEqual(TIMETABLE.C.wed, ['ARABIC', 'SOCIAL', 'MATH', 'ENGLISH', 'PE', 'ISLAMIC']);
  assert.deepEqual(TIMETABLE.C.thu, ['ART', 'MATH', 'BIOLOGY', 'PHYSICS', 'CHEMISTRY', 'ENGLISH']);
});

test('Friday and Saturday return null (No school)', () => {
  assert.equal(getDayLessons('A', 'fri'), null);
  assert.equal(getDayLessons('B', 'sat'), null);
  assert.equal(getDayLessons('C', 'fri'), null);
});
