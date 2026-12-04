// This is our external API call: AWS Bedrock, Amazon's AI service. We use the Amazon Nova Micro model
// (the model name is in .ebextensions). We use it for two things in the staff CRM:
// 1) triage: sort new partner inquiries by type, program pillar and priority, and flag spam
// 2) suggest: write a first draft of a reply that a staff member reviews before sending.
// No API key is in the code. AWS gives the server permission through its IAM role.
const {BedrockRuntimeClient,ConverseCommand}=require('@aws-sdk/client-bedrock-runtime');
const {db,transaction}=require('./common');
const {roleTypes}=require('./site');
const pillars=['Education','Basic Human Needs','Job Creation'];
const supportTypes=['Funding','Volunteering','In-kind donation','Technical expertise','Student project','Mentoring'];
// facts() loads one inquiry with its pillars and support types. The ARRAY(SELECT ...) parts turn the related rows into lists.
async function facts(inquiryId){
  const {rows:[item]}=await db.query(`SELECT i.inquiry_type,i.message,
    ARRAY(SELECT p.pillar_name FROM inquiry_pillar ip JOIN pillar p USING(pillar_id) WHERE ip.inquiry_id=i.inquiry_id) pillars,
    ARRAY(SELECT s.support_type_name FROM inquiry_support x JOIN support_type s USING(support_type_id) WHERE x.inquiry_id=i.inquiry_id) support
    FROM inquiry i WHERE inquiry_id=$1`,[inquiryId]);
  return item?signals(item):null;
}
// For privacy we don't send the person's message or contact info to the AI. We only send a few yes/no facts
// and category names we pull out here with simple keyword checks.
function signals(item){
  // Derive only closed-vocabulary signals locally. Neither the message nor any
  // contact details, beneficiary names, images or location values leave PostgreSQL.
  const topics={education:/school|tuition|education|registration/i,water:/water|sanitation|tank/i,
    jobs:/employ|enterprise|business training/i,research:/research|student team|university/i};
  return {type:roleTypes.includes(item.inquiry_type)?item.inquiry_type:'Other',
    pillars:item.pillars.filter(v=>pillars.includes(v)),support:item.support.filter(v=>supportTypes.includes(v)),
    topics:Object.keys(topics).filter(k=>topics[k].test(item.message)),
    asksForInformation:/\b(deadline|specifications?|who|when|where|how|reporting process|need an? .{0,25}report)\b/i.test(item.message),
    offersPartnership:/\b(grants?|proposal|placements?|suppl(?:y|ies)|multi-year|research group|student team)\b/i.test(item.message),
    repeatedLinks:(item.message.match(/https?:\/\//gi)||[]).length>=4};
}
// generate() is the actual Bedrock API call. We send instructions (system) plus our data and get text back.
// Low temperature keeps the answers consistent, and it gives up after 16 seconds so the page doesn't hang.
async function generate(system,data){
  if(!process.env.BEDROCK_MODEL_ID)return null;
  const client=new BedrockRuntimeClient({region:process.env.AWS_REGION||'ap-southeast-2',maxAttempts:3});
  const response=await client.send(new ConverseCommand({modelId:process.env.BEDROCK_MODEL_ID,system:[{text:system}],
    messages:[{role:'user',content:[{text:JSON.stringify(data)}]}],inferenceConfig:{maxTokens:260,temperature:.15}}),{abortSignal:AbortSignal.timeout(16000)});
  return response.output?.message?.content?.[0]?.text?.slice(0,3500)||null;
}
// Draft reply for staff. The instructions tell the AI not to make promises. Staff always review it before it is sent.
async function suggest(n){
  const data=await facts(n);
  return data&&generate('Draft a concise first reply from Solomon Rise & Care based only on these checked interests. Invite a conversation. Avoid promises, quotes or assertions of tax deductibility. A staff member will review it.',data);
}
// Asks the AI to sort an inquiry and answer in JSON. We only accept answers that match our own category lists.
async function classify(data){
  const instructions=[
    'Return a single JSON object containing type, pillar, value and spam. Use only the provided categories.',
    'Use the declared type from: '+roleTypes.join(', ')+'. Choose a pillar from: '+pillars.join(', ')+'.',
    'For value use follow-up when the sender needs information, strategic for a proposed organizational partnership, or routine for an ordinary contribution.',
    'Flag a message with repeated promotional links for spam review. Spam is a JSON boolean. Give suspected spam routine priority.',
    'Return a bare JSON object. The value field must contain exactly one of these three strings: "routine", "strategic", "follow-up".'
  ].join(' ');
  const reply=await generate(instructions,data);
  if(!reply)return null;
  const start=reply.indexOf('{'),end=reply.lastIndexOf('}');
  if(start<0||end<=start)return null;
  const parsed=JSON.parse(reply.slice(start,end+1));
  function choice(value,options){
    return typeof value==='string'?options.find(option=>option.toLowerCase()===value.trim().toLowerCase()):null;
  }
  const type=choice(parsed.type,roleTypes),pillar=choice(parsed.pillar,pillars);
  // Some model responses append an explanation after a valid priority label.
  // Keep only a leading label in the closed vocabulary.
  const priority=typeof parsed.value==='string'?parsed.value.trim().match(/^(routine|strategic|follow-up)(?:$|[\s:,.—-])/i):null;
  const value=priority&&priority[1].toLowerCase();
  if(!type||!pillar||!value||typeof parsed.spam!=='boolean')return null;
  return {type,pillar,value,spam:parsed.spam||data.repeatedLinks};
}
// If the AI is down or gives a bad answer, we fall back to simple keyword rules so new inquiries still get sorted.
async function reviewSuggestion(data){
  try{
    const model=await classify(data);
    if(model)return {source:'suggested',model};
  }catch{/* Keep the intake available during provider failures. */}
  const topicPillars={education:'Education',water:'Basic Human Needs',jobs:'Job Creation'};
  const mapped=data.pillars.length?data.pillars:data.topics.map(topic=>topicPillars[topic]).filter(Boolean);
  const choices=[...new Set(mapped)];
  if(choices.length!==1)return {source:'manual',model:null};
  let value='routine';
  if(!data.repeatedLinks){
    if(data.asksForInformation)value='follow-up';
    else if(data.offersPartnership)value='strategic';
  }
  return {source:'rules',model:{type:data.type,pillar:choices[0],value,spam:data.repeatedLinks}};
}
// triage() runs after a new inquiry is submitted. It saves the suggestion in the ai_triage table for staff to accept or change.
async function triage(n){
  const data=await facts(n);if(!data)return;
  const {source,model}=await reviewSuggestion(data);
  if(!model){await db.query("UPDATE inquiry SET ai_state='manual' WHERE inquiry_id=$1",[n]);return;}
  await transaction(async c=>{
    await c.query(`INSERT INTO ai_triage(inquiry_id,suggested_type,suggested_pillar_id,suggested_value,suggested_spam,suggested_owner_id)
      SELECT i.inquiry_id,$2,p.pillar_id,$4,$5,i.owner_staff_id FROM inquiry i JOIN pillar p ON p.pillar_name=$3 WHERE i.inquiry_id=$1
      ON CONFLICT(inquiry_id) DO UPDATE SET suggested_type=excluded.suggested_type,suggested_pillar_id=excluded.suggested_pillar_id,suggested_value=excluded.suggested_value,suggested_spam=excluded.suggested_spam,suggested_owner_id=excluded.suggested_owner_id`,
      [n,model.type,model.pillar,model.value,model.spam]);
    await c.query("UPDATE inquiry SET ai_state=$2 WHERE inquiry_id=$1",[n,source]);
  });
}
module.exports={suggest,triage,generate,signals,reviewSuggestion};
