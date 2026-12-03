(()=>{
  const launch=document.getElementById('ask-launch'),dialog=document.getElementById('ask-dialog');
  if(!launch||typeof dialog.showModal!=='function')return;
  const form=dialog.querySelector('form'),question=form.elements.question;
  const conversation=dialog.querySelector('[data-conversation]'),status=dialog.querySelector('[data-chat-status]');
  const scroll=dialog.querySelector('.ask-scroll'),prompts=dialog.querySelector('.ask-prompts');
  let previous=[],pending=false;
  launch.hidden=false;
  launch.addEventListener('click',()=>dialog.showModal());
  dialog.querySelector('[data-close]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>launch.focus());
  function message(text,who,links=[]){
    const block=document.createElement('div');
    block.className='ask-message '+who;
    const speaker=document.createElement('span');
    speaker.className='sr-only';speaker.textContent=who==='visitor'?'You: ':'SR&C: ';
    const content=document.createElement('p');content.textContent=text;
    block.append(speaker,content);
    links.forEach(({href,title})=>{
      if(!href.startsWith('/')||href.startsWith('//'))return;
      const link=document.createElement('a');link.href=href;link.textContent=title;
      if(href==='/downloads/public-site.html')link.download='';
      block.append(link);
    });
    conversation.append(block);
    scroll.scrollTop=scroll.scrollHeight;
  }
  async function ask(text){
    if(pending||!text.trim())return;
    pending=true;prompts.hidden=true;dialog.querySelector('.ask-welcome').hidden=true;
    form.querySelector('button').disabled=true;question.value='';
    message(text,'visitor');status.textContent='Looking up your question…';
    try{
      const response=await fetch('/api/ask-srca',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:text,previous}),signal:AbortSignal.timeout(24000)});
      if(!response.ok)throw Error(response.status===429?'You’ve reached the chat limit. Please try again in a few minutes.':'The guide could not connect. Please try again.');
      const reply=await response.json();
      message(reply.answer,'guide',reply.links);previous=reply.topics;status.textContent='';
    }catch(error){
      status.textContent=error.message.startsWith('You’ve reached')?error.message:'The guide could not connect. Please try again.';
      if(!question.value)question.value=text;
    }finally{
      pending=false;form.querySelector('button').disabled=false;scroll.scrollTop=scroll.scrollHeight;
    }
  }
  prompts.addEventListener('click',event=>{if(event.target.matches('button'))ask(event.target.textContent);});
  form.addEventListener('submit',event=>{event.preventDefault();ask(question.value.trim());});
})();
