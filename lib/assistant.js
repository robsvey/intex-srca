const {BedrockRuntimeClient,ConverseCommand}=require('@aws-sdk/client-bedrock-runtime');
const {db}=require('./common');
const {roleTypes}=require('./site');
async function suggest(inquiryId){
  const {rows:[item]}=await db.query(`SELECT i.inquiry_type,i.giving_range,
    ARRAY(SELECT p.pillar_name FROM inquiry_pillar ip JOIN pillar p USING(pillar_id) WHERE ip.inquiry_id=i.inquiry_id) pillars,
    ARRAY(SELECT s.support_type_name FROM inquiry_support x JOIN support_type s USING(support_type_id) WHERE x.inquiry_id=i.inquiry_id) support
    FROM inquiry i WHERE inquiry_id=$1`,[inquiryId]);
  if(!item)return null;
  // The model receives only known classifications. Free text, identities, coordinates and media stay in the database.
  const summary={type:roleTypes.includes(item.inquiry_type)?item.inquiry_type:'Other',
    pillars:item.pillars.filter(v=>['Education','Basic Human Needs','Job Creation'].includes(v)),
    support:item.support.filter(v=>['Funding','Volunteering','In-kind donation','Technical expertise','Student project'].includes(v))};
  if(!process.env.BEDROCK_MODEL_ID)return null;
  const client=new BedrockRuntimeClient({region:process.env.AWS_REGION||'ap-southeast-2'});
  const response=await client.send(new ConverseCommand({modelId:process.env.BEDROCK_MODEL_ID,
    system:[{text:'Draft a short first reply for a Solomon Islands nonprofit to a partnership inquiry. Use only the selected interests. Do not promise funds, tax deductibility, or outcomes. Staff will edit before sending.'}],
    messages:[{role:'user',content:[{text:JSON.stringify(summary)}]}],inferenceConfig:{maxTokens:220,temperature:.2}}),{abortSignal:AbortSignal.timeout(12000)});
  return response.output?.message?.content?.[0]?.text?.slice(0,3500)||null;
}
module.exports={suggest};
