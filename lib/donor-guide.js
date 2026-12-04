const {publicResults,published,pageCopy}=require('./records');
const {reader}=require('./site-fields');
const topicIds=["history", "founders", "funding", "values", "results", "historical", "education", "water", "jobs", "governance", "giving", "university", "guide", "export"];

// Every visitor receives the same approved content. This module accepts no visitor input.
async function publicGuide() {
  const [reports,shared]=await Promise.all([published(),pageCopy('shared')]);
  const field=reader(shared?.fields);
  const results=Object.values(publicResults(reports));
  let summary=results.map(item=>item.label+' — '+(item.date?item.value.toLocaleString('en-US')+' (through '+item.date+')':'awaiting a reported count')).join('\n');
  if(reports.some(row=>row.demonstration))summary+='\nThese totals include classroom demonstration records.';
  return Object.fromEntries(topicIds.map(id=>[id,{
    title:field('guideAnswers.'+id+'-title'),href:field('guideAnswers.'+id+'-href'),
    answer:id==='results'?summary:field('guideAnswers.'+id+'-answer')
  }]));
}
module.exports={publicGuide};
