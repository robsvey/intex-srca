// Sends email with Amazon SES (Simple Email Service). This is one of the outside services we call.
// There are no AWS keys in our code. On AWS the server gets permission through its IAM role.
const {SESv2Client,SendEmailCommand}=require('@aws-sdk/client-sesv2');
const {transaction}=require('./common');
// Email only sends when MAIL_FROM is set and delivery is turned on, so we don't email people while testing on our laptops.
const enabled=()=>Boolean(process.env.MAIL_FROM && process.env.MAIL_DELIVERY_ENABLED==='true');
let running=false;
// send() sends one plain-text email right away. Used for the login code.
async function send(recipient,subject,body){
  if(!enabled())throw new Error('Mail delivery unavailable');
  const client=new SESv2Client({region:process.env.AWS_REGION||'ap-southeast-2',maxAttempts:1});
  await client.send(new SendEmailCommand({FromEmailAddress:process.env.MAIL_FROM,ReplyToAddresses:process.env.MAIL_REPLY_TO?[process.env.MAIL_REPLY_TO]:undefined,
    Destination:{ToAddresses:[recipient]},Content:{Simple:{Subject:{Data:subject},Body:{Text:{Data:body}}}}}));
}
// deliver() sends emails waiting in our mail_outbox table, one at a time (replies to inquiries, invites, resets).
// If SES fails we try again in 15 minutes instead of losing the email.
async function deliver(){
  if(running || !enabled()) return;
  running=true;
  try {
    await transaction(async c=>{
      // FOR UPDATE SKIP LOCKED means if two servers are running they won't both grab and send the same email.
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
      // When a reply to an inquiry is sent, we record when the first response happened for the CRM.
      if(job.kind==='reply')await c.query('UPDATE inquiry SET first_response_at=coalesce(first_response_at,now()) WHERE inquiry_id=$1',[job.inquiry_id]);
    });
  }catch {console.error('Mail queue currently unavailable');} finally{running=false;}
}
// start() checks the outbox every 15 seconds. index.js calls it when the server starts.
module.exports={enabled,send,deliver,start(){if(enabled()) setInterval(deliver,15000).unref();}};
