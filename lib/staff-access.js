// Staff invitations and password resets. An admin invites someone, we email them a link,
// and they use it to pick their own password.
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const {fail, audit, transaction} = require('./common');

// Checks the new password is at least 14 characters, then hashes it with bcrypt.
// 12 is the "cost": it makes each hash slow on purpose so guessing passwords takes a very long time.
function passwordHash(value) {
  if (typeof value !== 'string' || value.length < 14 || Buffer.byteLength(value) > 72)
    fail(400, 'Choose a password with at least 14 characters and at most 72 bytes.');
  return bcrypt.hash(value, 12);
}
// Field app passcodes are 8 digits and are hashed with bcrypt the same way as passwords.
function passcodeHash(value) {
  if (typeof value !== 'string' || !/^\d{8}$/.test(value)) fail(400, 'Enter an eight-digit device passcode.');
  return bcrypt.hash(value, 12);
}
function emailOverride(value) {
  if (!value || value === 'default') return null;
  if (value === 'on' || value === 'off') return value === 'on';
  fail(400, 'Choose a field email verification setting.');
}

// A database or outbox read alone cannot produce a usable account link.
function signedKey(nonce, purpose) {
  const proof = crypto.createHmac('sha256', process.env.SESSION_SECRET)
    .update('staff-access-v1:' + purpose + ':' + nonce).digest('base64url');
  return nonce + '.' + proof;
}
function nonceFrom(key, purpose) {
  if (typeof key !== 'string' || !/^[a-f0-9-]{36}\.[A-Za-z0-9_-]{43}$/.test(key)) return null;
  const nonce = key.slice(0, 36);
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(nonce)) return null;
  return crypto.timingSafeEqual(Buffer.from(key), Buffer.from(signedKey(nonce, purpose))) ? nonce : null;
}
// Caller holds the staff row lock (or just inserted it). Resends replace the previous link.
// Creates the invite or reset link and puts an email in our mail_outbox table. lib/mail.js sends it a few seconds later.
// Invites last 2 days, reset links last 30 minutes.
async function queueLink(c, staff, purpose) {
  const recent = await c.query("SELECT 1 FROM staff_access_link WHERE staff_id=$1 AND purpose=$2 AND issued_at>now()-interval '1 minute'", [staff.staff_id, purpose]);
  if (recent.rowCount) return false;
  const subject = purpose === 'invite' ? 'Your invitation to Solomon Rise & Care' : 'Reset your SRCA staff password';
  const {rows:[job]} = await c.query("INSERT INTO mail_outbox(recipient,subject,body,kind) VALUES($1,$2,'',$3) RETURNING id", [staff.email, subject, 'staff-' + purpose]);
  const lifetime = purpose === 'invite' ? '2 days' : '30 minutes';
  await c.query(`INSERT INTO staff_access_link(staff_id,purpose,nonce,job_id,expires_at)
    VALUES($1,$2,$3,$4,now()+$5::interval) ON CONFLICT(staff_id,purpose) DO UPDATE
    SET nonce=excluded.nonce,job_id=excluded.job_id,expires_at=excluded.expires_at,issued_at=now()`,
    [staff.staff_id, purpose, crypto.randomUUID(), job.id, lifetime]);
  return true;
}
// Builds the email text with the link. The link has a signed key so nobody can make one up.
async function mailBody(c, job) {
  const {rows:[link]} = await c.query(`SELECT l.nonce,l.purpose FROM staff_access_link l JOIN staff s USING(staff_id)
    WHERE l.job_id=$1 AND s.is_active AND l.expires_at>now() AND s.email=$2`, [job.id, job.recipient]);
  if (!link) return null;
  const url = new URL('/login/' + link.purpose, process.env.PUBLIC_ORIGIN || 'https://risesolomons.org');
  url.searchParams.set('key', signedKey(link.nonce, link.purpose));
  return link.purpose === 'invite'
    ? 'You were invited to the SRCA staff workspace. Choose your password and field device passcode within two days.\n\n' + url
    : 'Use this link within 30 minutes to choose a new staff password. If you did not request it, you can ignore this email.\n\n' + url;
}
// Looks up who a link belongs to and makes sure it hasn't expired or already been used.
async function findLink(c, key, purpose, lock=false) {
  const nonce = nonceFrom(key, purpose);
  const expired=purpose==='invite'
    ? 'This invitation has expired or was used. Ask your administrator for a fresh invitation.'
    : 'This reset link has expired or was used. Request a new one from staff sign-in.';
  if (!nonce) fail(410,expired);
  const {rows:[staff]} = await c.query(`SELECT s.staff_id,s.email FROM staff s JOIN staff_access_link l USING(staff_id)
    WHERE l.nonce=$1 AND l.purpose=$2 AND l.expires_at>now() AND s.is_active
    AND s.invitation_pending=($2='invite') ` + (lock ? 'FOR UPDATE OF s,l' : ''), [nonce,purpose]);
  if (!staff) fail(410,expired);
  return staff;
}
// When someone uses their link: hash the new password, save it, then delete the link so it can't be used twice.
async function redeem(key, purpose, password, pin) {
  return transaction(async c => {
    const staff = await findLink(c, key, purpose, true);
    const hash = await passwordHash(password);
    if (purpose === 'invite') {
      const fieldHash = await passcodeHash(pin);
      await c.query('UPDATE staff SET password_hash=$2,field_passcode_hash=$3,invitation_pending=false,passcode_version=passcode_version+1,access_version=access_version+1 WHERE staff_id=$1', [staff.staff_id, hash, fieldHash]);
    } else {
      await c.query('UPDATE staff SET password_hash=$2,access_version=access_version+1 WHERE staff_id=$1', [staff.staff_id, hash]);
    }
    await c.query('DELETE FROM staff_access_link WHERE staff_id=$1', [staff.staff_id]);
    await c.query('DELETE FROM staff_email_challenge WHERE staff_id=$1', [staff.staff_id]);
    await audit(c, staff.staff_id, purpose === 'invite' ? 'accept invitation' : 'reset password', 'staff', staff.staff_id);
  });
}
module.exports = {passwordHash, passcodeHash, emailOverride, queueLink, mailBody, findLink, redeem};
