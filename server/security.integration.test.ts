import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createExpressApp } from './index';
import { config } from './config';

/**
 * Generates a tiny valid 0.3s 8kHz mono 16-bit PCM WAV buffer for end-to-end voice transcode tests.
 */
function createTinyValidWavBuffer(): Buffer {
  const sampleRate = 8000;
  const numSamples = 2400; // 0.3 seconds
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16); // PCM chunk size
  buf.writeUInt16LE(1, 20); // PCM format
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);
  // Subtle audible sine wave
  for (let i = 0; i < numSamples; i++) {
    const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 4000);
    buf.writeInt16LE(sample, 44 + i * 2);
  }
  return buf;
}

describe('End-to-End Security, Privacy & Role-Based Access Suite', () => {
  const app = createExpressApp();

  let ownerToken = '';
  let commentsAdminToken = '';
  let newsOnlyAdminToken = '';
  let studentAToken = '';
  let studentBToken = '';
  let studentAId = '';
  let publishedNewsId = '';
  let draftNewsId = '';
  let scheduledNewsId = '';
  let studentAThreadId = '';
  let studentAVoiceFileId = '';
  let studentAMessageId = '';
  let defaultCategoryId = '';

  const SECRET_STUDENT_COMMENT = 'SUPER_PRIVATE_STUDENT_MESSAGE_994821';
  const SECRET_ADMIN_REPLY = 'CONFIDENTIAL_ADMIN_REPLY_773120';

  before(async () => {
    // Load default category from bootstrap
    const boot = await request(app).get('/api/v1/public/bootstrap').expect(200);
    defaultCategoryId = boot.body.categories[0]?.id || 'cat-general';
  });

  it('1. Rejects unauthenticated guests on private comment, audio, student, and admin endpoints', async () => {
    const r1 = await request(app).get('/api/v1/comments/mine');
    assert.equal(r1.status, 401);
    assert.match(String(r1.headers['cache-control'] || ''), /no-store/i);

    const r2 = await request(app).get('/api/v1/audio/nonexistent-audio-id');
    assert.equal(r2.status, 401);
    assert.match(String(r2.headers['cache-control'] || ''), /no-store/i);

    const r3 = await request(app).get('/api/v1/student/completions');
    assert.equal(r3.status, 401);
    assert.match(String(r3.headers['cache-control'] || ''), /no-store/i);

    const r4 = await request(app).get('/api/v1/admin/comments');
    assert.equal(r4.status, 401);

    const r5 = await request(app).get('/api/v1/admin/statistics');
    assert.equal(r5.status, 401);

    const r6 = await request(app).get('/api/v1/admin/backups');
    assert.equal(r6.status, 401);
  });

  it('2. Protects one-time Owner setup with OWNER_SETUP_KEY and enforces Owner-only routes', async () => {
    // Wrong key must fail
    await request(app)
      .post('/api/v1/admin/auth/setup-owner')
      .set('X-Client-Platform', 'mobile')
      .send({
        setupKey: 'WRONG_KEY_VALUE',
        username: 'owner_test',
        password: 'StrongPassword123!',
        displayNameAr: 'أمير حيدر',
        displayNameEn: 'Ameer Haider',
      })
      .expect(403);

    // Correct key succeeds once
    const setupRes = await request(app)
      .post('/api/v1/admin/auth/setup-owner')
      .set('X-Client-Platform', 'mobile')
      .send({
        setupKey: config.ownerSetupKey,
        username: 'owner_test',
        password: 'StrongPassword123!',
        displayNameAr: 'أمير حيدر',
        displayNameEn: 'Ameer Haider',
      })
      .expect(201);

    assert.ok(setupRes.body.token, 'Owner Bearer token should be returned for mobile client');
    assert.equal(setupRes.body.admin.role, 'owner');
    assert.equal(setupRes.body.admin.passwordHash, undefined, 'Never leak passwordHash');
    ownerToken = setupRes.body.token;

    // Second setup attempt must be blocked permanently
    await request(app)
      .post('/api/v1/admin/auth/setup-owner')
      .send({
        setupKey: config.ownerSetupKey,
        username: 'second_owner',
        password: 'StrongPassword123!',
        displayNameAr: 'مالك آخر',
        displayNameEn: 'Another Owner',
      })
      .expect(403);

    // Owner creates two sub-admins with distinct permissions
    await request(app)
      .post('/api/v1/admin/admins')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        username: 'comments_admin',
        password: 'AdminPassword123!',
        displayNameAr: 'مشرف التعليقات',
        displayNameEn: 'Comments Admin',
        permissions: {
          assignments: true,
          news: true,
          comments: true,
          statistics: true,
          scheduled: true,
        },
      })
      .expect(201);

    await request(app)
      .post('/api/v1/admin/admins')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        username: 'news_only_admin',
        password: 'AdminPassword123!',
        displayNameAr: 'مشرف الأخبار',
        displayNameEn: 'News Only Admin',
        permissions: {
          news: true,
          comments: false,
          statistics: false,
          scheduled: false,
        },
      })
      .expect(201);

    // Log in both sub-admins
    const loginComments = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('X-Client-Platform', 'mobile')
      .send({ username: 'comments_admin', password: 'AdminPassword123!' })
      .expect(200);
    commentsAdminToken = loginComments.body.token;

    const loginNewsOnly = await request(app)
      .post('/api/v1/admin/auth/login')
      .set('X-Client-Platform', 'mobile')
      .send({ username: 'news_only_admin', password: 'AdminPassword123!' })
      .expect(200);
    newsOnlyAdminToken = loginNewsOnly.body.token;

    // Non-owner admin MUST receive 403 on Owner-only endpoints
    await request(app)
      .get('/api/v1/admin/admins')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .expect(403);

    await request(app)
      .get('/api/v1/admin/activity-logs')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .expect(403);

    await request(app)
      .patch('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .send({ defaultLanguage: 'en' })
      .expect(403);

    await request(app)
      .get('/api/v1/admin/backups')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .expect(403);

    await request(app)
      .get('/api/v1/admin/backups/download')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .expect(403);
  });

  it('3. Keeps draft and scheduled content strictly hidden from public APIs until published', async () => {
    // Create 1 published news, 1 draft news, 1 future scheduled news
    const pubRes = await request(app)
      .post('/api/v1/admin/news')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .send({
        categoryId: defaultCategoryId,
        title: { ar: 'خبر منشور رسمي', en: 'Published Official News' },
        body: { ar: 'تفاصيل الخبر المنشور', en: 'Details of the published news.' },
        status: 'published',
      })
      .expect(201);
    publishedNewsId = pubRes.body.item.id;

    const draftRes = await request(app)
      .post('/api/v1/admin/news')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .send({
        categoryId: defaultCategoryId,
        title: { ar: 'مسودة خبر سرية', en: 'Secret Draft News' },
        body: { ar: 'لا يجب أن يظهر للطلاب', en: 'Must never appear to students yet.' },
        status: 'draft',
      })
      .expect(201);
    draftNewsId = draftRes.body.item.id;

    const futureIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const schedRes = await request(app)
      .post('/api/v1/admin/news')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .send({
        categoryId: defaultCategoryId,
        title: { ar: 'خبر مجدول للأسبوع القادم', en: 'Scheduled Next Week News' },
        body: { ar: 'محتوى مجدول', en: 'Scheduled body.' },
        status: 'scheduled',
        scheduledFor: futureIso,
      })
      .expect(201);
    scheduledNewsId = schedRes.body.item.id;

    // Also create a draft assignment for an unseeded future Sunday (2027-01-03 is Sunday)
    await request(app)
      .post('/api/v1/admin/assignments/publish')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .send({
        date: '2027-01-03',
        sections: ['A'],
        status: 'draft',
        entries: [{ section: 'A', period: 1, text: { ar: 'مسودة واجب', en: 'Draft HW' } }],
      })
      .expect(201);

    // Public news list must only contain published news
    const listRes = await request(app).get('/api/v1/news').expect(200);
    const ids = (listRes.body.items as Array<{ id: string }>).map((i) => i.id);
    assert.ok(ids.includes(publishedNewsId), 'Published news must be visible');
    assert.ok(!ids.includes(draftNewsId), 'Draft news must NOT appear in public list');
    assert.ok(!ids.includes(scheduledNewsId), 'Scheduled news must NOT appear in public list');

    // Direct GET by ID for draft/scheduled must return 404
    await request(app).get(`/api/v1/news/${draftNewsId}`).expect(404);
    await request(app).get(`/api/v1/news/${scheduledNewsId}`).expect(404);

    // Public daily assignments must NOT contain the draft assignment
    const assignRes = await request(app)
      .get('/api/v1/assignments/daily?section=A&date=2027-01-03')
      .expect(200);
    const hasDraftHw = (assignRes.body.lessons as Array<{ assignment: unknown }>).some((l) => l.assignment !== null);
    assert.equal(hasDraftHw, false, 'Draft assignment must NOT be visible publicly');

    // News-only admin without 'scheduled' permission cannot open scheduled queue
    await request(app)
      .get('/api/v1/admin/scheduled')
      .set('Authorization', `Bearer ${newsOnlyAdminToken}`)
      .expect(403);

    // Publishing the draft via scheduled endpoint makes it publicly visible
    await request(app)
      .post(`/api/v1/admin/scheduled/news/${draftNewsId}/publish-now`)
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .expect(200);

    await request(app).get(`/api/v1/news/${draftNewsId}`).expect(200);
  });

  it('4. Enforces zero cross-student comment visibility, private voice isolation, and strict admin permission checks', async () => {
    // Register Student A and Student B
    const regA = await request(app)
      .post('/api/v1/auth/register')
      .set('X-Client-Platform', 'mobile')
      .send({ primaryName: 'علي محمد', secondaryName: 'Ali Mohammed', primaryLang: 'ar', section: 'A' })
      .expect(201);
    studentAToken = regA.body.token;
    studentAId = regA.body.student.id;

    const regB = await request(app)
      .post('/api/v1/auth/register')
      .set('X-Client-Platform', 'mobile')
      .send({ primaryName: 'حسن كريم', secondaryName: 'Hassan Kareem', primaryLang: 'ar', section: 'B' })
      .expect(201);
    studentBToken = regB.body.token;

    // Student A cannot comment on unpublished scheduled news
    await request(app)
      .post(`/api/v1/comments/target/news/${scheduledNewsId}/text`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ text: 'Trying to comment on scheduled item' })
      .expect(404);

    // Student A sends a private text comment on published news
    const sendText = await request(app)
      .post(`/api/v1/comments/target/news/${publishedNewsId}/text`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ text: SECRET_STUDENT_COMMENT })
      .expect(201);

    studentAThreadId = sendText.body.thread.id;
    studentAMessageId = sendText.body.message.id;
    assert.ok(studentAThreadId);
    assert.match(String(sendText.headers['cache-control'] || ''), /no-store/i);

    // Forged non-audio file disguised as audio/wav MUST be rejected
    await request(app)
      .post(`/api/v1/comments/target/news/${publishedNewsId}/voice`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .attach('audio', Buffer.from('<script>alert(1)</script>not-real-audio-data'), {
        filename: 'fake.wav',
        contentType: 'audio/wav',
      })
      .field('durationSec', '3')
      .expect(400);

    // Valid WAV voice recording succeeds and is transcoded/stored privately
    const wavBuf = createTinyValidWavBuffer();
    const sendVoice = await request(app)
      .post(`/api/v1/comments/target/news/${publishedNewsId}/voice`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .attach('audio', wavBuf, { filename: 'note.wav', contentType: 'audio/wav' })
      .field('durationSec', '1')
      .expect(201);

    studentAVoiceFileId = sendVoice.body.message.audioFileId;
    assert.ok(studentAVoiceFileId, 'Private voice file ID must be generated');

    // === STUDENT B ISOLATION CHECKS ===
    const bMine = await request(app)
      .get('/api/v1/comments/mine')
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(200);
    assert.equal(bMine.body.threads.length, 0, 'Student B must see 0 threads');

    const bTarget = await request(app)
      .get(`/api/v1/comments/target/news/${publishedNewsId}`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(200);
    assert.equal(bTarget.body.thread, null, 'Student B must NOT see Student A thread on same news item');
    assert.equal(bTarget.body.messages.length, 0);

    // Direct thread access & read marking by Student B must be 403
    await request(app)
      .get(`/api/v1/comments/threads/${studentAThreadId}`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(403);

    await request(app)
      .post(`/api/v1/comments/threads/${studentAThreadId}/read`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(403);

    // Direct private voice download: Guest -> 401, Student B -> 403, News-only Admin -> 403
    await request(app).get(`/api/v1/audio/${studentAVoiceFileId}`).expect(401);
    await request(app)
      .get(`/api/v1/audio/${studentAVoiceFileId}`)
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/audio/${studentAVoiceFileId}`)
      .set('Authorization', `Bearer ${newsOnlyAdminToken}`)
      .expect(403);

    // Student A and Authorized Comments Admin CAN stream the private voice file
    const aAudio = await request(app)
      .get(`/api/v1/audio/${studentAVoiceFileId}`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);
    assert.equal(aAudio.headers['x-content-type-options'], 'nosniff');
    assert.match(String(aAudio.headers['cache-control'] || ''), /no-store/i);

    await request(app)
      .get(`/api/v1/audio/${studentAVoiceFileId}`)
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .expect(200);

    // Admin WITHOUT comments permission gets 403 on all admin comment routes
    await request(app)
      .get('/api/v1/admin/comments')
      .set('Authorization', `Bearer ${newsOnlyAdminToken}`)
      .expect(403);
    await request(app)
      .get(`/api/v1/admin/comments/${studentAThreadId}`)
      .set('Authorization', `Bearer ${newsOnlyAdminToken}`)
      .expect(403);
  });

  it('5. Enforces 5-minute claim lock, hides admin credentials in replies, and keeps comment content out of Activity Logs', async () => {
    // Comments admin claims thread
    await request(app)
      .post(`/api/v1/admin/comments/${studentAThreadId}/claim`)
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .send({ force: false })
      .expect(200);

    // Owner tries to claim without force -> 409 ALREADY_CLAIMED
    const conflict = await request(app)
      .post(`/api/v1/admin/comments/${studentAThreadId}/claim`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ force: false })
      .expect(409);
    assert.equal(conflict.body.code, 'ALREADY_CLAIMED');

    // Owner takes over with force: true -> 200
    await request(app)
      .post(`/api/v1/admin/comments/${studentAThreadId}/claim`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ force: true })
      .expect(200);

    // Comments admin replies to Student A
    await request(app)
      .post(`/api/v1/admin/comments/${studentAThreadId}/reply/text`)
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .send({ text: SECRET_ADMIN_REPLY })
      .expect(201);

    // Student A fetches thread -> sees displayName, NEVER sees admin username, passwordHash, or internal authorId
    const studentView = await request(app)
      .get(`/api/v1/comments/target/news/${publishedNewsId}`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);

    const adminMsg = (studentView.body.messages as Array<Record<string, unknown>>).find(
      (m) => m.senderRole === 'admin'
    );
    assert.ok(adminMsg, 'Student should see admin reply');
    assert.equal((adminMsg.senderDisplayName as { en: string }).en, 'Comments Admin');
    assert.equal(adminMsg.authorId, undefined, 'Student view must never expose admin internal ID');
    const serializedView = JSON.stringify(studentView.body);
    assert.ok(!serializedView.includes('comments_admin'), 'Must not expose admin login username');
    assert.ok(!serializedView.includes('passwordHash'), 'Must not expose passwordHash');

    // Activity Log must NEVER contain private comment text or reply content
    const logRes = await request(app)
      .get('/api/v1/admin/activity-logs?limit=100')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    const logBlob = JSON.stringify(logRes.body);
    assert.ok(!logBlob.includes(SECRET_STUDENT_COMMENT), 'Activity Log must NEVER store student comment text');
    assert.ok(!logBlob.includes(SECRET_ADMIN_REPLY), 'Activity Log must NEVER store admin reply text');
  });

  it('6. Enforces student muting, unmuting, and message soft-deletion', async () => {
    // Mute Student A for 2 hours
    await request(app)
      .post(`/api/v1/admin/comments/students/${studentAId}/mute`)
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .send({ hours: 2, reasonAr: 'تنبيه تنظيمي', reasonEn: 'Temporary cooldown' })
      .expect(200);

    // Student A cannot post while muted
    const blocked = await request(app)
      .post(`/api/v1/comments/target/news/${publishedNewsId}/text`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ text: 'Trying while muted' })
      .expect(403);
    assert.equal(blocked.body.code, 'STUDENT_MUTED');

    // Unmute Student A (hours: 0)
    await request(app)
      .post(`/api/v1/admin/comments/students/${studentAId}/mute`)
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .send({ hours: 0 })
      .expect(200);

    // Student A can post again
    await request(app)
      .post(`/api/v1/comments/target/news/${publishedNewsId}/text`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({ text: 'Thank you for helping!' })
      .expect(201);

    // Soft-delete Student A's first text message
    const delRes = await request(app)
      .delete(`/api/v1/admin/comments/messages/${studentAMessageId}`)
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .expect(200);
    assert.equal(delRes.body.ok, true);
    assert.equal(delRes.body.message.deleted, true);
  });

  it('7. Protects student push subscription ownership and keeps analytics strictly anonymous', async () => {
    await request(app)
      .post('/api/v1/push/subscribe')
      .set('Authorization', `Bearer ${studentAToken}`)
      .send({
        deviceId: 'test-device-student-a',
        channel: 'expo',
        expoPushToken: 'ExponentPushToken[test123456]',
        section: 'A',
        prefs: { enabled: true, quietHoursEnabled: true, quietStart: '22:00', quietEnd: '07:00' },
      })
      .expect(200);

    // Unauthenticated guest cannot read Student A's push prefs
    const guestSub = await request(app).get('/api/v1/push/subscription/test-device-student-a').expect(200);
    assert.equal(guestSub.body.subscription, null);

    // Student B cannot delete Student A's push subscription
    await request(app)
      .delete('/api/v1/push/subscribe/test-device-student-a')
      .set('Authorization', `Bearer ${studentBToken}`)
      .expect(403);

    // Record anonymous views and check statistics
    await request(app)
      .post('/api/v1/stats/view')
      .send({ section: 'news', targetId: publishedNewsId })
      .expect(200);

    await request(app)
      .get('/api/v1/admin/statistics')
      .set('Authorization', `Bearer ${newsOnlyAdminToken}`)
      .expect(403);

    const statsRes = await request(app)
      .get('/api/v1/admin/statistics')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .expect(200);
    assert.match(String(statsRes.headers['cache-control'] || ''), /no-store/i);
    const statsBlob = JSON.stringify(statsRes.body);
    assert.ok(!statsBlob.includes('Ali Mohammed'), 'Anonymous statistics must never include student names');
    assert.ok(!statsBlob.includes(SECRET_STUDENT_COMMENT), 'Anonymous statistics must never include comments');
  });

  it('8. Generates a valid Owner-only ZIP backup excluding passwords, secrets, and private comment text', async () => {
    const zipRes = await request(app)
      .get('/api/v1/admin/backups/download')
      .set('Authorization', `Bearer ${ownerToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);

    assert.match(String(zipRes.headers['content-type'] || ''), /application\/zip/i);
    const zipBuf = zipRes.body as Buffer;
    assert.ok(zipBuf.length > 100, 'ZIP archive must be non-empty');
    // Standard ZIP local file header magic bytes "PK" (0x50 0x4B)
    assert.equal(zipBuf[0], 0x50);
    assert.equal(zipBuf[1], 0x4b);

    const rawLatin1 = zipBuf.toString('latin1');
    assert.ok(!rawLatin1.includes('passwordHash'), 'Backup must NEVER export passwordHash');
    assert.ok(!rawLatin1.includes(config.jwtSecret), 'Backup must NEVER export JWT_SECRET');
    assert.ok(!rawLatin1.includes(SECRET_STUDENT_COMMENT), 'Backup must NEVER export private comment bodies');
  });

  it('9. Immediately revokes Bearer JWT tokens on student and admin logout', async () => {
    // Student A logs out -> old Bearer token immediately fails with 401
    await request(app)
      .post('/api/v1/auth/logout')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);

    await request(app)
      .get('/api/v1/comments/mine')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(401);

    // Admin logs out -> old Bearer token immediately fails with 401
    await request(app)
      .post('/api/v1/admin/auth/logout')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .expect(200);

    await request(app)
      .get('/api/v1/admin/dashboard')
      .set('Authorization', `Bearer ${commentsAdminToken}`)
      .expect(401);
  });
});
