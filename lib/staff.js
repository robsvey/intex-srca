const bcrypt=require('bcryptjs');
const {email,text,fail}=require('./common');

async function createStaff(client,{address,first,last,role,password}){
  if(!['admin','editor','viewer','field'].includes(role))fail(400,'Choose a staff role.');
  if(typeof password!=='string'||password.length<14||Buffer.byteLength(password)>72)fail(400,'Use a passphrase between 14 and 72 bytes.');
  const hash=await bcrypt.hash(password,12);
  const result=await client.query(`INSERT INTO staff(email,first_name,last_name,role_id,password_hash)
    SELECT $1,$2,$3,role_id,$5 FROM staff_role WHERE role_name=$4
    ON CONFLICT DO NOTHING RETURNING staff_id`,[email(address),text(first,50),text(last,50),role,hash]);
  if(!result.rowCount)fail(409,'Check whether this email already has a staff account.');
  return result.rows[0].staff_id;
}
module.exports={createStaff};
