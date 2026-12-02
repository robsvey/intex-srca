const {SESv2Client,SendEmailCommand}=require('@aws-sdk/client-sesv2');
const {transaction}=require('./common');
let running=false;
async function deliver(){
  if(running || !process.env.MAIL_FROM) return;
  running=true;
  try {
    await transaction(async c=>{
      const {rows:[job]}=await c.query('SELECT * FROM mail_outbox WHERE sent_at IS NULL AND next_attempt<=now() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED');
      if(!job)return;
      try {
        const client=new SESv2Client({});
        await client.send(new SendEmailCommand({FromEmailAddress:process.env.MAIL_FROM,Destination:{ToAddresses:[job.recipient]},
          Content:{Simple:{Subject:{Data:job.subject},Body:{Text:{Data:job.body}}}}}));
        await c.query('UPDATE mail_outbox SET sent_at=now() WHERE id=$1',[job.id]);
      }catch {
        await c.query("UPDATE mail_outbox SET attempts=attempts+1,next_attempt=now()+interval '15 minutes' WHERE id=$1",[job.id]);
      }
    });
  }catch {console.error('Mail queue currently unavailable');} finally{running=false;}
}
module.exports={start(){if(process.env.MAIL_FROM) setInterval(deliver,15000).unref();}};
