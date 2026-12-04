(()=>{
  const launch=document.getElementById('ask-launch'),dialog=document.getElementById('ask-dialog');
  // If the browser doesn't support dialog popups, we just leave the chat button hidden.
  if(!launch||typeof dialog.showModal!=='function')return;
  const form=dialog.querySelector('form'),question=dialog.querySelector('#ask-question');
  const conversation=dialog.querySelector('[data-conversation]'),status=dialog.querySelector('[data-chat-status]');
  const scroll=dialog.querySelector('.ask-scroll'),prompts=dialog.querySelector('.ask-prompts');
  const matches={
    history:/found|histor|began|start|lindley|missionar/i,
    founders:/corey|janis|who (founded|started)/i,
    funding:/who funds|sources? of funding|orchard|spending/i,
    values:/value|self.relian|dignity|mission|purpose|belie/i,
    results:/impact|result|number|how many|count|total|statistics|achieve/i,
    historical:/november|historical report|founders.{0,4}report/i,
    education:/school|educat|student|fee|tuition/i,
    water:/water|wash|repair|hous|sanitation/i,
    jobs:/job|employ|business|microloan|wage/i,
    governance:/govern|regist|accountab|financ|review|consent|approv|board/i,
    giving:/giv(e|ing)|donat|fund|contact|gift|pay online/i,
    university:/universit|academic|college/i,
    guide:/explore|navigate|program|where|site|overview/i,
    export:/export|download|offline|save|print/i
  };
  let previous=[],pending=false,guide;
  function topicsFor(text) {
    const keys=Object.keys(matches).filter(key=>matches[key].test(text));
    if(keys.includes('historical'))return ['historical'];
    if(keys.includes('export'))return ['export'];
    if(!keys.length && /tell me more|more about|what about (it|that|them)/i.test(text))return previous;
    return keys.slice(0,2);
  }
  launch.hidden=false;
  launch.addEventListener('click',()=>dialog.showModal());
  dialog.querySelector('[data-close]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>launch.focus());
  // Adds one chat bubble. We use textContent (not innerHTML) so an answer can never inject HTML or scripts into the page.
  function message(text,who,links=[]){
    const block=document.createElement('div');
    block.className='ask-message '+who;
    const speaker=document.createElement('span');
    speaker.className='sr-only';speaker.textContent=who==='visitor'?'You: ':'SR&C: ';
    const content=document.createElement('p');content.textContent=text;
    block.append(speaker,content);
    links.forEach(({href,title})=>{
      // Only allow links to pages on our own site.
      if(!href.startsWith('/')||href.startsWith('//'))return;
      const link=document.createElement('a');link.href=href;link.textContent=title;
      if(href==='/downloads/public-site.html')link.download='';
      block.append(link);
    });
    conversation.append(block);
    scroll.scrollTop=scroll.scrollHeight;
  }
  // Only the public answer catalog crosses the network. Free text and follow-ups are matched on this device.
  async function ask(text,topic){
    if(pending||!text.trim())return;
    pending=true;prompts.hidden=true;dialog.querySelector('.ask-welcome').hidden=true;
    form.querySelector('button').disabled=true;question.value='';
    message(text,'visitor');status.textContent='Looking up your question…';
    try{
      if(!guide){
        const response=await fetch('/api/ask-srca',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(24000)});
        if(!response.ok)throw Error('The guide could not connect. Please try again.');
        guide=await response.json();
      }
      const keys=topic && Object.hasOwn(guide,topic)?[topic]:topicsFor(text);
      const entries=keys.map(key=>guide[key]);
      const links=entries.length?entries:[guide.guide,guide.giving];
      message(entries.length?entries.map(item=>item.answer).join('\n\n'):dialog.querySelector('[data-unmatched]').dataset.unmatched, 'guide', links);
      previous=keys;status.textContent='';
    }catch{
      status.textContent='The guide could not connect. Please try again.';
      if(!question.value)question.value=text;
    }finally{
      pending=false;form.querySelector('button').disabled=false;scroll.scrollTop=scroll.scrollHeight;
    }
  }
  prompts.addEventListener('click',event=>{if(event.target.matches('button'))ask(event.target.textContent,event.target.dataset.topic);});
  form.addEventListener('submit',event=>{event.preventDefault();ask(question.value.trim());});
})();
