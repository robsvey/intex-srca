const {BedrockRuntimeClient,ConverseCommand}=require('@aws-sdk/client-bedrock-runtime');
const {db,transaction}=require('./common');
const {roleTypes}=require('./site');
const pillars=['Education','Basic Human Needs','Job Creation'];
const supportTypes=['Funding','Volunteering','In-kind donation','Technical expertise','Student project'];
async function facts(inquiryId){
  const {rows:[item]}=await db.query(`SELECT i.inquiry_type,i.message,
    ARRAY(SELECT p.pillar_name FROM inquiry_pillar ip JOIN pillar p USING(pillar_id) WHERE ip.inquiry_id=i.inquiry_id) pillars,
    ARRAY(SELECT s.support_type_name FROM inquiry_support x JOIN support_type s USING(support_type_id) WHERE x.inquiry_id=i.inquiry_id) support
    FROM inquiry i WHERE inquiry_id=$1`,[inquiryId]);
  if(!item)return null;
  // Derive only closed-vocabulary signals locally. Neither the message nor any
  // contact details, beneficiary names, images or location values leave PostgreSQL.
  const topics={education:/school|tuition|education|registration/i,water:/water|sanitation|tank/i,
    jobs:/employ|enterprise|business training/i,research:/research|student team|university/i};
  return {type:roleTypes.includes(item.inquiry_type)?item.inquiry_type:'Other',
    pillars:item.pillars.filter(v=>pillars.includes(v)),support:item.support.filter(v=>supportTypes.includes(v)),
    topics:Object.keys(topics).filter(k=>topics[k].test(item.message)),repeatedLinks:(item.message.match(/https?:\/\//gi)||[]).length>=4};
}
async function generate(system,data){
  if(!process.env.BEDROCK_MODEL_ID)return null;
  const client=new BedrockRuntimeClient({region:process.env.AWS_REGION||'ap-southeast-2',maxAttempts:1});
  const response=await client.send(new ConverseCommand({modelId:process.env.BEDROCK_MODEL_ID,system:[{text:system}],
    messages:[{role:'user',content:[{text:JSON.stringify(data)}]}],inferenceConfig:{maxTokens:260,temperature:.15}}),{abortSignal:AbortSignal.timeout(10000)});
  return response.output?.message?.content?.[0]?.text?.slice(0,3500)||null;
}
async function suggest(n){
  const data=await facts(n);
  return data&&generate('Draft a concise first reply from Solomon Rise & Care based only on these checked interests. Invite a conversation. Avoid promises, quotes or assertions of tax deductibility. A staff member will review it.',data);
}
async function triage(n){
  const data=await facts(n);if(!data)return;
  let model;
  try{
    const reply=await generate('Classify a partnership inquiry. Return only JSON with keys type, pillar, value and spam. Type must be one of '+roleTypes.join(', ')+'. Pillar must be one of '+pillars.join(', ')+'. Value must be routine, strategic or follow-up. Spam is a boolean. Use only supplied attributes.',data);
    if(reply)model=JSON.parse(reply.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g,''));
    if(!model||!roleTypes.includes(model.type)||!pillars.includes(model.pillar)||!['routine','strategic','follow-up'].includes(model.value)||typeof model.spam!=='boolean')model=null;
  }catch{model=null;}
  if(!model){await db.query("UPDATE inquiry SET ai_state='manual' WHERE inquiry_id=$1",[n]);return;}
  await transaction(async c=>{
    await c.query(`INSERT INTO ai_triage(inquiry_id,suggested_type,suggested_pillar_id,suggested_value,suggested_spam,suggested_owner_id)
      SELECT i.inquiry_id,$2,p.pillar_id,$4,$5,i.owner_staff_id FROM inquiry i JOIN pillar p ON p.pillar_name=$3 WHERE i.inquiry_id=$1
      ON CONFLICT(inquiry_id) DO UPDATE SET suggested_type=excluded.suggested_type,suggested_pillar_id=excluded.suggested_pillar_id,suggested_value=excluded.suggested_value,suggested_spam=excluded.suggested_spam,suggested_owner_id=excluded.suggested_owner_id`,
      [n,model.type,model.pillar,model.value,model.spam]);
    await c.query("UPDATE inquiry SET ai_state='suggested' WHERE inquiry_id=$1",[n]);
  });
}
module.exports={suggest,triage,generate};
