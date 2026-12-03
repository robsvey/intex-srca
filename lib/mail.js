const {SESv2Client,SendEmailCommand}=require('@aws-sdk/client-sesv2');
const {transaction}=require('./common');
const enabled=()=>Boolean(process.env.MAIL_FROM && process.env.MAIL_DELIVERY_ENABLED==='true');
let running=false;
async function send(recipient,subject,body){
  if(!enabled())throw new Error('Mail delivery unavailable');
  const client=new SESv2Client({region:process.env.AWS_REGION||'ap-southeast-2',maxAttempts:1});
  await client.send(new SendEmailCommand({FromEmailAddress:process.env.MAIL_FROM,ReplyToAddresses:process.env.MAIL_REPLY_TO?[process.env.MAIL_REPLY_TO]:undefined,
    Destination:{ToAddresses:[recipient]},Content:{Simple:{Subject:{Data:subject},Body:{Text:{Data:body}}}}}));
}
async function deliver(){
  if(running || !enabled()) return;
  running=true;
  try {
    await transaction(async c=>{
      const {rows:[job]}=await c.query('SELECT * FROM mail_outbox WHERE sent_at IS NULL AND next_attempt<=now() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED');
      if(!job)return;
      let body=job.body;
      if(job.kind==='staff-invite' || job.kind==='staff-reset'){
        body=await require('./staff-access').mailBody(c,job);
        if(body===null){await c.query('DELETE FROM mail_outbox WHERE id=$1',[job.id]);return;}
      }
      try { await module.exports.send(job.recipient,job.subject,body); }
      catch {
        await c.query("UPDATE mail_outbox SET attempts=attempts+1,next_attempt=now()+interval '15 minutes' WHERE id=$1",[job.id]);
        return;
      }
      await c.query('UPDATE mail_outbox SET sent_at=now() WHERE id=$1',[job.id]);
      if(job.kind==='reply')await c.query('UPDATE inquiry SET first_response_at=coalesce(first_response_at,now()) WHERE inquiry_id=$1',[job.inquiry_id]);
    });
  }catch {console.error('Mail queue currently unavailable');} finally{running=false;}
}
module.exports={enabled,send,deliver,start(){if(enabled()) setInterval(deliver,15000).unref();}};
