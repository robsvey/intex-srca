// "Ask SR&C" is the question box on the public site. A visitor types a question and gets an answer
// from our own approved text, not text made up by the AI.
const {publicResults,published}=require('./records');
const {generate}=require('./assistant');

// Each topic has a fixed answer we wrote, a link to the page with more info, and keywords to match.
const topics={
  history:{title:'Our story',href:'/about',match:/found|histor|began|start|lindley|missionar/i,
    answer:'Corey and Janis Lindley served an 18-month mission in the Solomon Islands. In 2025 they founded SR&C with Solomon Islanders. A local team runs the work from Honiara.'},
  founders:{title:'Corey and Janis Lindley',href:'/about#founders-title',match:/corey|janis|who (founded|started)/i,
    answer:'Corey and Janis Lindley founded SR&C with Solomon Islanders. Corey worked at Nu Skin and doTERRA, and Janis founded and supported charities including Bridle Up Hope Mapleton.'},
  funding:{title:'How funds are managed',href:'/accountability',match:/who funds|sources? of funding|orchard|spending/i,
    answer:'The association reports that funding to date came mainly from Orchard Charities and the Lindley family. A local committee oversees the work, and the association reviews expenses and prepares monthly reports.'},
  values:{title:'Mission and values',href:'/accountability',match:/value|self.relian|dignity|mission|purpose|belie/i,
    answer:'SR&C works to help families in the Solomon Islands live with dignity and self-reliance. Local leaders identify needs, and a Honiara team works with families, schools and crews.'},
  results:{title:'Current public results',href:'/impact#program-results',match:/impact|result|number|how many|count|total|statistics|achieve/i},
  historical:{title:'Founders’ November 2026 report (PDF)',href:'/reports/november-2026-program-results.pdf',match:/november|historical report|founders.{0,4}report/i,
    answer:'In November 2026 the founders reported 977 children supported with fees, 105 water and sanitation stations serving more than 450 people, and 110 local employees. The PDF preserves that historical snapshot.'},
  education:{title:'Education',href:'/work/education',match:/school|educat|student|fee|tuition/i,
    answer:'Field officers help families register children at school and pay fees. School support can also include uniforms, books and supplies. The public student count uses recorded headcounts on approved fee payments.'},
  water:{title:'Water and housing',href:'/work/water',match:/water|wash|repair|hous|sanitation/i,
    answer:'Local crews install water tanks and washing facilities and repair homes. The Impact page reports installations and the headcounts recorded for those stations.'},
  jobs:{title:'Jobs and businesses',href:'/work/jobs',match:/job|employ|business|microloan|wage/i,
    answer:'After its experience with microloans, SR&C shifted toward paid jobs so people could earn a wage while learning to run a business. The public employment total uses the latest approved report for each business.'},
  governance:{title:'Accountability',href:'/accountability',match:/govern|regist|accountab|financ|review|consent|approv|board/i,
    answer:'The association is registered in the Solomon Islands under the Charitable Trust Act, CT 134 of 2026. Office staff review field reports and permissions before publication. Accountability has the company profile and published governance documents.'},
  giving:{title:'Arrange a gift',href:'/contact?type=Donor',match:/giv(e|ing)|donat|fund|contact|gift|pay online/i,
    answer:'Use the gift inquiry to choose the programs you want to support and contact the Honiara team. The form does not take a payment.'},
  university:{title:'University projects',href:'/university',match:/universit|academic|college/i,
    answer:'University teams can view open projects or send a proposal through the university inquiry form.'},
  guide:{title:'Explore our work',href:'/work',match:/explore|navigate|program|where|site|overview/i,
    answer:'Our Work introduces the three programs. Impact shows published results by province, and Accountability explains how the office checks reports.'},
  export:{title:'Download public site (HTML)',href:'/downloads/public-site.html',match:/export|download|offline|save|print/i,
    answer:'Download the public site as a readable HTML file. It includes page text, published results and source links. Open the file offline, or print it to PDF from your browser.'}
};
const unknown={answer:'I don’t have a published SR&C source for that. You can explore the programs or ask the Honiara team directly.',links:[{title:'Our work',href:'/work'},{title:'Contact the team',href:'/contact?type=Other'}],topics:[]};

// How it works: AWS Bedrock (see assistant.js) only picks which of OUR topics fit the question.
// The answer the visitor sees always comes from the text above, so the AI can't make things up.
async function answer(question,previous=[],select=generate){
  const prior=previous.filter(key=>Object.hasOwn(topics,key)).slice(0,2);
  // Removes email addresses and phone numbers from the question before it's sent to the AI, for privacy.
  const query=question.replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[email]').replace(/(?:\+?\d[ ()-]*){7,}/g,'[number]');
  let keys,source='guide';
  try{
    const instructions='You route questions for Solomon Rise & Care (also called SR&C or SRCA). Choose up to two topic IDs from the catalog. Return only a JSON array of IDs. Match by meaning. Examples: "How did SR&C start?" => ["history"]; "What do you stand for?" => ["values"]; "How many students were supported?" => ["results"]; "Can I save the website?" => ["export"]. Use prior topic IDs for follow-ups. Return [] for unrelated or private requests.';
    const catalog=Object.entries(topics).map(([id,t])=>({id,description:t.answer||'Current approved public counts for students, water stations, people served and jobs.'}));
    const response=await select(instructions,{question:query,previousTopics:prior,catalog});
    if(response){
      const selected=JSON.parse(response.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi,''));
      if(Array.isArray(selected)&&selected.length&&selected.every(key=>typeof key==='string'&&Object.hasOwn(topics,key))){
        keys=[...new Set(selected)].slice(0,2);source='bedrock';
      }
    }
  }catch{/* The local guide also works during a model outage. */}
  // If the AI is unavailable we fall back to matching keywords, so the guide still works.
  if(!keys){
    keys=Object.keys(topics).filter(key=>topics[key].match.test(query));
    if(keys.includes('historical'))keys=['historical'];
    else if(keys.includes('export'))keys=['export'];
    else if(!keys.length&&/tell me more|more about (it|that)|what about that/i.test(query))keys=prior;
    keys=keys.slice(0,2);
  }
  if(!keys.length)return {...unknown,source};
  let summary;
  // For questions about results, we pull the live numbers from the database instead of using fixed text.
  if(keys.includes('results')){
    const reports=await published();
    const values=Object.values(publicResults(reports));
    summary=values.map(item=>item.label+' — '+(item.date?item.value.toLocaleString('en-US')+' (through '+item.date+')':'awaiting a reported count')).join('\n');
    if(reports.some(row=>row.demonstration))summary+='\nThese totals include classroom demonstration records.';
  }
  return {source,topics:keys,answer:keys.map(key=>key==='results'?summary:topics[key].answer).join('\n\n'),
    links:keys.map(key=>({title:topics[key].title,href:topics[key].href}))};
}
module.exports={answer};
