// Two-step login. After the password is right, we email a 6-digit code that the staff member has to type in.
const crypto=require('node:crypto');
const {db,fail,transaction,audit}=require('./common');
const mail=require('./mail');
// We don't save the code itself, only a hash of it (same idea as passwords).
const digest=(key,code)=>crypto.createHmac('sha256',process.env.SESSION_SECRET).update('staff-code:'+key+':'+code).digest('hex');

// issue() makes a random 6-digit code, saves its hash with a 10 minute expiration, and emails it.
// You can only ask for a new code every 45 seconds.
async function issue(staffId,sessionKey){
  const code=String(crypto.randomInt(1_000_000)).padStart(6,'0');
  const {rows:[staff]}=await db.query('SELECT email FROM staff WHERE staff_id=$1 AND is_active',[staffId]);
  if(!staff)fail(401,'Start sign-in again.');
  const hash=digest(sessionKey,code);
  const issued=await db.query(`INSERT INTO staff_email_challenge(staff_id,session_key,digest,expires_at)
    VALUES($1,$2,$3,now()+interval '10 minutes') ON CONFLICT(staff_id) DO UPDATE SET
    session_key=excluded.session_key,digest=excluded.digest,expires_at=excluded.expires_at,issued_at=now(),attempts=0
    WHERE staff_email_challenge.issued_at < now()-interval '45 seconds'`,[staffId,sessionKey,hash]);
  if(!issued.rowCount)fail(429,'Please wait 45 seconds before requesting a new sign-in code.');
  // The email is sent through AWS SES (see lib/mail.js).
  try {await mail.send(staff.email,'Your SRCA staff sign-in code','Your staff sign-in code is '+code+'. It expires in 10 minutes.');}
  catch {
    await db.query('DELETE FROM staff_email_challenge WHERE staff_id=$1 AND digest=$2',[staffId,hash]);
    fail(503,'The sign-in email could not be sent. Try again when email is available.');
  }
}
// verify() checks the typed code against the saved hash. After 5 wrong tries the code stops working.
async function verify(staffId,sessionKey,code){
  const result=await transaction(async c=>{
    const {rows:[row]}=await c.query(`SELECT ch.digest,r.role_name FROM staff_email_challenge ch JOIN staff s USING(staff_id)
      JOIN staff_role r USING(role_id) WHERE s.staff_id=$1 AND s.is_active AND ch.session_key=$2
      AND ch.expires_at>now() AND ch.attempts<5 FOR UPDATE OF ch`,[staffId,sessionKey]);
    if(!row)return null;
    if(!crypto.timingSafeEqual(Buffer.from(digest(sessionKey,String(code))),Buffer.from(row.digest))){
      await c.query('UPDATE staff_email_challenge SET attempts=attempts+1 WHERE staff_id=$1',[staffId]);return null;
    }
    // Right code: delete it so it can't be used again, and write the login to the audit log.
    await c.query('DELETE FROM staff_email_challenge WHERE staff_id=$1',[staffId]);
    await audit(c,staffId,'email code login','staff',staffId);
    return row.role_name;
  });
  if(!result)fail(401,'The code was incorrect or expired. Start sign-in again if needed.');
  return result;
}
module.exports={issue,verify};
