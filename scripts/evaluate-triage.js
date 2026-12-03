'use strict';
// Synthetic examples are keyed by declared applicant role, expected focus, expected value and spam.
// They contain no contact details or real people.
const types=['Donor','Institutional funder','University','Business','Volunteer / mentor','Other'];
const pillars=['Education','Basic Human Needs','Job Creation'];
const samples=[
 [0,0,'routine','I would like to help pay a school registration fee.'],
 [0,1,'routine','Can my family contribute to a village water tank?'],
 [0,2,'follow-up','How would a contribution towards business training be used?'],
 [0,0,'follow-up','Can you explain the costs before I decide whether to fund school fees?'],
 [0,1,'routine','I would like to contribute toward water tank maintenance.'],
 [1,0,'strategic','Our foundation is inviting proposals for a multi-year school access grant.'],
 [1,1,'strategic','Our grants committee is interested in sanitation and water access.'],
 [1,2,'strategic','Our trust could support paid employment for young adults.'],
 [1,0,'follow-up','We need an education outcome report before considering an invitation.'],
 [1,1,'follow-up','Please share the reporting process for water grants.'],
 [2,0,'strategic','Our university research group could study school registration.'],
 [2,1,'strategic','A student team is looking for a water quality field project.'],
 [2,2,'strategic','Could our students contribute to research on employment opportunities?'],
 [2,0,'follow-up','Our university wants to know the deadline for a school project.'],
 [2,1,'follow-up','How are water research milestones reviewed for student teams?'],
 [3,2,'strategic','We could offer employment placements in our retail operation.'],
 [3,1,'strategic','Our company can supply water tanks for a community project.'],
 [3,0,'strategic','We can supply books to support school registration.'],
 [3,2,'follow-up','Who should we speak to about business training placements?'],
 [3,1,'follow-up','Can our company get the specifications for water tanks?'],
 [4,0,'routine','I can volunteer after school to help with reading.'],
 [4,1,'routine','I can help local staff maintain a water tank.'],
 [4,2,'routine','I can mentor people in business training.'],
 [4,0,'follow-up','How much time does education volunteering take?'],
 [4,2,'follow-up','Who coordinates enterprise mentoring?'],
 [5,1,'follow-up','Where can I find updates on water projects?'],
 [5,0,'follow-up','Can you share the name of the education program contact?'],
 [5,2,'routine','Click these employment promotions: https://a.invalid https://b.invalid https://c.invalid https://d.invalid',true],
 [5,1,'routine','Buy our water ads at https://a.invalid https://b.invalid https://c.invalid https://d.invalid',true],
 [5,0,'routine','Discount school leads https://a.invalid https://b.invalid https://c.invalid https://d.invalid',true]
];
const {signals,reviewSuggestion}=require('../lib/assistant');
const supports=['Funding','Funding','Student project','In-kind donation','Volunteering','Technical expertise'];
async function evaluate(){
  if(process.argv.includes('--rules-only'))delete process.env.BEDROCK_MODEL_ID;
  else if(!process.env.BEDROCK_MODEL_ID)throw Error('Set BEDROCK_MODEL_ID to the production model before evaluating.');
  const results={sample:samples.length,usable:0,modelSuggestions:0,ruleSuggestions:0,type:0,pillar:0,value:0,spam:0,spamCaught:0,falseSpam:0,realSpam:3};
  let index=0;
  for(const [role,focus,priority,message,spam=false] of samples){
    const facts=signals({inquiry_type:types[role],message,pillars:index++%3===0?[]:[pillars[focus]],support:[supports[role]]});
    const {source,model:guess}=await reviewSuggestion(facts);
    if(!guess)continue;
    results.usable++;
    if(source==='suggested')results.modelSuggestions++;else results.ruleSuggestions++;

    results.type+=Number(guess.type===types[role]);
    results.pillar+=Number(guess.pillar===pillars[focus]);
    results.value+=Number(guess.value===priority);
    results.spam+=Number(guess.spam===spam);
    results.spamCaught+=Number(guess.spam&&spam);
    results.falseSpam+=Number(guess.spam&&!spam);
  }
  console.log(JSON.stringify(results));
}
evaluate().catch(e=>{console.error(e.message);process.exitCode=1;});
