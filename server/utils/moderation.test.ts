import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkMessageModeration,
  csvEscape,
  getDueBadgeStatus,
  isWithinQuietHours,
} from './moderation';

describe('moderation & feature helpers', () => {
  it('flags English and Arabic inappropriate language and spam while allowing clean questions', () => {
    assert.equal(checkMessageModeration('السلام عليكم أستاذ، هل السؤال الثالث داخل بالامتحان؟').flagged, false);
    assert.equal(checkMessageModeration('Hello teacher, which page is the homework on?').flagged, false);
    assert.equal(checkMessageModeration('You are stupid').flagged, true);
    assert.equal(checkMessageModeration('هذا كلام غبي جداً').flagged, true);
    assert.equal(checkMessageModeration('aaaaaaaaaaaaa').flagged, true);
    assert.equal(
      checkMessageModeration('Visit https://a.com and https://b.com now').flagged,
      true
    );
    assert.equal(
      checkMessageModeration('THIS IS ALL UPPERCASE SHOUTING MESSAGE FOR SPAM').flagged,
      true
    );
  });

  it('computes due date urgency accurately', () => {
    assert.equal(getDueBadgeStatus('2026-12-03', '2026-12-04'), 'overdue');
    assert.equal(getDueBadgeStatus('2026-12-04', '2026-12-04'), 'due_today');
    assert.equal(getDueBadgeStatus('2026-12-05', '2026-12-04'), 'due_tomorrow');
    assert.equal(getDueBadgeStatus('2026-12-09', '2026-12-04'), 'upcoming');
    assert.equal(getDueBadgeStatus('', '2026-12-04'), 'none');
  });

  it('evaluates quiet hours for daytime and midnight-spanning windows', () => {
    assert.equal(isWithinQuietHours('23:30', '22:00', '07:00'), true);
    assert.equal(isWithinQuietHours('06:59', '22:00', '07:00'), true);
    assert.equal(isWithinQuietHours('07:00', '22:00', '07:00'), false);
    assert.equal(isWithinQuietHours('14:00', '13:00', '15:00'), true);
    assert.equal(isWithinQuietHours('15:30', '13:00', '15:00'), false);
  });

  it('escapes CSV values and neutralizes formula injection', () => {
    assert.equal(csvEscape('plain'), 'plain');
    assert.equal(csvEscape('a,b'), '"a,b"');
    assert.equal(csvEscape('=SUM(A1:A2)'), "'=SUM(A1:A2)");
    assert.equal(csvEscape('+123'), "'+123");
    assert.equal(csvEscape('say "hi"'), '"say ""hi"""');
  });
});
