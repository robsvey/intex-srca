// Run as a trusted database operator. Supply the initial password via stdin.
require('dotenv').config();
const fs=require('node:fs');
const bcrypt=require('bcryptjs');
const {db,email}=require('../lib/common');
async function main() {
  const [address,first,last,role]=process.argv.slice(2);
  if (!first || !last || !['admin','editor','viewer','field'].includes(role)) throw Error('Usage: provision-staff email first last admin|editor|viewer|field (password on stdin)');
  const password=fs.readFileSync(0,'utf8').replace(/\r?\n$/,'');
  if (password.length<14 || Buffer.byteLength(password)>72) throw Error('Use a passphrase between 14 and 72 bytes.');
  const hash=await bcrypt.hash(password,12);
  const result=await db.query('INSERT INTO staff(email,first_name,last_name,role_id,password_hash) SELECT $1,$2,$3,role_id,$5 FROM staff_role WHERE role_name=$4 RETURNING staff_id',[email(address),first,last,role,hash]);
  if (result.rowCount!==1) throw Error('Apply the production migration first.');
  console.log('Staff access created. Enroll an authenticator at first sign-in.');
}
main().catch(err=>{console.error(err.message);process.exitCode=1;}).finally(()=>db.end());
