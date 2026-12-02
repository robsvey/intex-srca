// Run as a trusted database operator. Supply the initial password via stdin.
require('dotenv').config();
const fs=require('node:fs');
const {createStaff}=require('../lib/staff');
const {db}=require('../lib/common');
async function main() {
  const [address,first,last,role]=process.argv.slice(2);
  if (!first || !last || !['admin','editor','viewer','field'].includes(role)) throw Error('Usage: provision-staff email first last admin|editor|viewer|field (password on stdin)');
  const password=fs.readFileSync(0,'utf8').replace(/\r?\n$/,'');
  await createStaff(db,{address,first,last,role,password});
  console.log('Staff access created. Sign in with the assigned email and password.');
}
main().catch(err=>{console.error(err.message);process.exitCode=1;}).finally(()=>db.end());
