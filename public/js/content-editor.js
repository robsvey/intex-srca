// Browser code for the page editor in the staff workspace.
// Search box on the list of website pages.
const searchLabel=document.querySelector('[data-page-search]');
if(searchLabel){
  const rows=[...document.querySelectorAll('.cms-page-row')];
  searchLabel.hidden=false;
  searchLabel.querySelector('input').addEventListener('input',event=>{
    const term=event.target.value.trim().toLowerCase();
    rows.forEach(row=>{row.hidden=!row.textContent.toLowerCase().includes(term);});
    document.querySelector('[data-no-pages]').hidden=rows.some(row=>!row.hidden);
  });
}

// Everything below runs on the page editor screen: phone/desktop preview, adding sections, and live preview.
const editor=document.getElementById('page-editor');
if(editor){
  const search=document.querySelector('[data-section-search]');
  const empty=document.querySelector('[data-section-empty]');
  search.hidden=false;
  let openBeforeSearch;
  search.querySelector('input').addEventListener('input',event=>{
    const term=event.target.value.trim().toLowerCase();
    const groups=[...editor.querySelectorAll('[data-find-group], [data-block-list] > details')];
    if(term && !openBeforeSearch)openBeforeSearch=new Set(groups.filter(group=>group.open));
    for(const group of groups){
      const heading=group.dataset.findGroup??group.querySelector('summary').textContent;
      const whole=heading.toLowerCase().includes(term);
      const labels=[...group.querySelectorAll('label')];
      let matched=false;
      for(const label of labels){
        const control=label.querySelector('input, select, textarea');
        const value=control?.selectedOptions?.[0]?.text??control?.value??'';
        const match=whole || (label.firstChild.textContent+' '+value).toLowerCase().includes(term);
        label.hidden=!match;
        matched ||= match;
      }
      group.hidden=!matched;
      if(group.tagName==='DETAILS')group.open=term?matched:openBeforeSearch?.has(group)??false;
    }
    empty.hidden=!term||groups.some(group=>!group.hidden);
    if(!term)openBeforeSearch=null;
  });
  const frame=document.querySelector('.cms-viewport iframe');
  const viewport=frame.parentElement;
  const devices=document.querySelector('[data-device-controls]');
  const panels=document.querySelector('.cms-mobile-switch');
  const workspace=document.querySelector('.cms-editor');
  panels.hidden=false;
  let device=panels.getClientRects().length?'phone':'desktop',scrollTop=0;
  function showPanel(panel){
    workspace.dataset.panel=panel;
    for(const button of panels.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.panel===panel));
  }
  showPanel('edit');
  panels.addEventListener('click',event=>{
    const choice=event.target.closest('[data-panel]');
    if(choice)showPanel(choice.dataset.panel);
  });
  // Native validation can point to a field inside a closed section or behind the preview.
  editor.addEventListener('invalid',event=>{
    const first=editor.querySelector('input:invalid, select:invalid, textarea:invalid');
    if(event.target!==first)return;
    showPanel('edit');
    const section=first.closest('.cms-block');
    if(section)section.open=true;
  },true);
  // Shrinks the preview so a full desktop-sized page fits in the panel.
  function fitPreview(){
    const available=viewport.clientWidth;
    if(!available)return;
    const width=device==='phone'?Math.min(390,available):Math.max(1024,available);
    const scale=Math.min(1,available/width);
    frame.style.width=width+'px';
    frame.style.height=Math.ceil(viewport.clientHeight/scale)+'px';
    frame.style.transform='scale('+scale+')';
  }
  devices.hidden=false;
  for(const button of devices.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.device===device));
  devices.addEventListener('click',event=>{
    const choice=event.target.closest('[data-device]');
    if(!choice)return;
    device=choice.dataset.device;
    for(const button of devices.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button===choice));
    fitPreview();
  });
  new ResizeObserver(fitPreview).observe(viewport);
  // Stops clicks on links and buttons inside the preview, so staff don't leave the editor by accident.
  function bindPreview(){
    const doc=frame.contentDocument;
    if(!doc)return;
    doc.addEventListener('click',event=>{if(event.target.closest('a,button'))event.preventDefault();});
    doc.addEventListener('submit',event=>event.preventDefault());
    frame.contentWindow.scrollTo(0,scrollTop);
  }
  frame.addEventListener('load',bindPreview);
  bindPreview();

  // Add, move and remove sections, and refresh the preview a moment after staff stop typing.
  const add=editor.querySelector('[data-add-section]');
  if(editor.dataset.editable==='true'){
    const list=editor.querySelector('[data-block-list]');
    const limit=Number(list?.dataset.maximum);
    const refresh=document.querySelector('[formtarget="page-preview"]');
    const status=document.querySelector('[data-preview-state]');
    let dirty=false,timer,pending,revision=0;
    function syncControls(){
      if(!list)return;
      const blocks=[...list.children];
      add.disabled=blocks.length>=limit;
      for(const [index,block] of blocks.entries()){
        block.querySelector('[data-tools]').hidden=false;
        block.querySelector('[data-block="up"]').disabled=index===0;
        block.querySelector('[data-block="down"]').disabled=index===blocks.length-1;
        const linkText=block.querySelector('[name="linkText"]');
        linkText.closest('label').hidden=!block.querySelector('[name="link"]').value;
      }
    }
    // Sends the unsaved form to the preview route and shows the result. Nothing is saved until staff click Save or Publish.
    async function refreshPreview(){
      if(!editor.matches(':valid'))return;
      const current=revision;
      pending?.abort();
      pending=new AbortController();
      try{
        const response=await fetch(refresh.formAction,{method:'POST',body:new URLSearchParams(new FormData(editor)),signal:pending.signal});
        if(!response.ok || response.headers.get('X-SRCA-Preview')!=='page')throw new Error();
        const html=await response.text();
        if(current!==revision)return;
        scrollTop=frame.contentWindow.scrollY;
        frame.srcdoc=html;
        status.textContent='Preview updated';
      }catch(err){
        if(err.name!=='AbortError'&&current===revision)status.textContent='Preview unavailable. Try Refresh preview.';
      }
    }
    function changed(){
      dirty=true;
      revision++;
      clearTimeout(timer);
      status.textContent=editor.matches(':valid')?'Updating preview…':'Complete the fields to preview.';
      timer=setTimeout(refreshPreview,900);
    }
    if(add)add.hidden=false;
    syncControls();
    // "Add section" copies the hidden template from content-editor.ejs (up to 8 sections).
    add?.addEventListener('click',()=>{
      if(list.children.length>=limit)return;
      const block=document.getElementById('cms-block-template').content.cloneNode(true);
      list.append(block);
      list.lastElementChild.open=true;
      list.lastElementChild.querySelector('input').focus();
      syncControls();
      changed();
    });
    list?.addEventListener('click',event=>{
      const control=event.target.closest('[data-block]');
      if(!control)return;
      const block=control.closest('.cms-block');
      const next=block.nextElementSibling,previous=block.previousElementSibling;
      switch(control.dataset.block){
        case 'up': if(previous)list.insertBefore(block,previous);break;
        case 'down': if(next)list.insertBefore(next,block);break;
        case 'remove': block.remove();break;
      }
      syncControls();
      const focusTarget=block.isConnected?block:next||previous;
      if(focusTarget)focusTarget.querySelector('summary').focus();else add.focus();
      changed();
    });
    editor.addEventListener('input',event=>{
      if(event.target.name==='heading')event.target.closest('.cms-block').querySelector('[data-section-title]').textContent=event.target.value.trim()||'New section';
      if(event.target.name==='link')syncControls();
      changed();
    });
    editor.addEventListener('submit',event=>{
      if(event.submitter===refresh){
        event.preventDefault();
        clearTimeout(timer);
        refreshPreview();
      }else{
        dirty=false;
        clearTimeout(timer);
        pending?.abort();
      }
    });
    window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
  }
}
