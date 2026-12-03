const inquiry=document.querySelector('[data-inquiry]');
if(inquiry){
  const role=inquiry.elements.type;
  const stages=[...inquiry.querySelectorAll('[data-step]')];
  const progress=inquiry.querySelector('.form-progress');
  const next=inquiry.querySelector('[data-next]'),back=inquiry.querySelector('[data-back]');
  const context=document.querySelector('[data-form-heading]'),explanation=document.querySelector('[data-role-copy]');
  let step=0,supportEdited=false;
  const regionList=inquiry.querySelector('#region-list');
  function updateRegion(){
    const country=inquiry.elements.country;
    const recognized=[...document.querySelector('#country-list').options].find(opt=>opt.value.toLowerCase()===country.value.trim().toLowerCase());
    country.setCustomValidity(country.value&&!recognized?'Choose a country from the list.':'');
    const choices=JSON.parse(regionList.dataset.regions)[recognized?.value]||[];
    inquiry.elements.state.required=choices.length>0;
    const state=inquiry.elements.state.value.trim().toLowerCase();
    inquiry.elements.state.setCustomValidity(state&&choices.length&&![...choices,'Does not apply'].some(s=>s.toLowerCase()===state)?'Choose a listed region or Does not apply.':'');
    regionList.replaceChildren(...[...choices,'Does not apply'].map(region=>new Option(region,region)));
  }
  function orgFields(){
    const type=role.value,ngo=type==='Other'&&inquiry.elements.organizationKind.value==='NGO';
    for(const [selector,show] of [['[data-org]',ngo||['Business','Institutional funder'].includes(type)],['[data-job]',ngo||['University','Business','Institutional funder'].includes(type)]]){
      const group=inquiry.querySelector(selector),input=group.querySelector('input');
      group.hidden=!show;input.disabled=!show;input.required=show;
    }
  }
  inquiry.elements.state.addEventListener('input',updateRegion);
  inquiry.elements.country.addEventListener('input',updateRegion);updateRegion();
  inquiry.elements.organizationKind.addEventListener('change',orgFields);
  function setRole(changed=false){
    const selected=role.value;
    inquiry.querySelectorAll('[data-types]').forEach(group=>{
      group.hidden=!group.dataset.types.split('|').includes(selected);
      group.querySelectorAll('input,select,textarea').forEach(input=>{input.disabled=group.hidden;});
    });
    inquiry.querySelectorAll('[data-required-for]').forEach(input=>{input.required=input.dataset.requiredFor.split('|').includes(selected);});
    inquiry.querySelectorAll('[data-nondonor]').forEach(label=>{
      const input=label.querySelector('input');
      label.hidden=input.disabled=selected==='Donor'||(input.dataset.support==='Mentoring'&&!['Business','University','Volunteer / mentor'].includes(selected));
      if(input.disabled)input.checked=false;
    });
    orgFields();
    if(changed&&(!supportEdited||!inquiry.querySelector('[data-support]:enabled:checked'))){
      const preferred=selected==='University'?'Student project':['Donor','Institutional funder'].includes(selected)?'Funding':'';
      inquiry.querySelectorAll('[data-support]').forEach(input=>{input.checked=!input.disabled&&input.dataset.support===preferred;});
    }
    context.textContent=role.selectedOptions[0].dataset.heading;
    explanation.textContent=role.selectedOptions[0].dataset.lead;
    inquiry.querySelector('[data-submit]').textContent=(['Donor','Institutional funder'].includes(selected)?'Send gift inquiry':'Send inquiry')+' ↗';
  }
  document.querySelectorAll('[data-budget]').forEach(link=>link.addEventListener('click',event=>{
    event.preventDefault();
    show(0,false);
    inquiry.elements.giving.value=link.dataset.budget;
    inquiry.elements.giving.focus();
  }));
  const summary=inquiry.querySelector('[data-request-summary]');
  function updateSummary(){
    const choices=name=>[...inquiry.querySelectorAll('input[name="'+name+'"]:checked:enabled')].map(input=>{
      const label=input.closest('label');
      return (label.querySelector('[data-choice-name]')||label).textContent.trim();
    }).join(', ');
    summary.querySelector('[data-summary-programs]').textContent=choices('pillar');
    summary.querySelector('[data-summary-support]').textContent=choices('support');
    summary.querySelector('[data-summary-giving-row]').hidden=inquiry.elements.giving.disabled;
    summary.querySelector('[data-summary-giving]').textContent=inquiry.elements.giving.value;
    summary.hidden=false;
  }
  inquiry.querySelector('[data-edit-choices]').addEventListener('click',()=>show(0,true));
  function show(target,moveFocus){
    if(target===1) updateSummary();
    step=target;
    stages.forEach((stage,i)=>{stage.hidden=i!==step;});
    [...progress.children].forEach((node,i)=>{if(i===step)node.setAttribute('aria-current','step');else node.removeAttribute('aria-current');});
    if(moveFocus)stages[step].querySelector('h2').focus();
  }
  function validate(stage){
    stage.querySelectorAll('[data-choice-group]').forEach(group=>{
      group.querySelector('input:enabled').setCustomValidity(group.querySelector('input:enabled:checked')?'':'Choose at least one option.');
    });
    const invalid=[...stage.querySelectorAll('select,input,textarea')].find(input=>input.willValidate&&!input.validity.valid);
    if(invalid){show(stages.indexOf(stage),false);const details=invalid.closest('details');if(details)details.open=true;invalid.reportValidity();return false;}
    return true;
  }
  role.addEventListener('change',()=>setRole(true));
  inquiry.addEventListener('change',event=>{
    if(event.target.matches('[data-support]'))supportEdited=true;
    event.target.closest('[data-choice-group]')?.querySelector('input:enabled').setCustomValidity('');
  });
  next.addEventListener('click',()=>{if(validate(stages[0]))show(1,true);});
  back.addEventListener('click',()=>show(0,true));
  inquiry.addEventListener('submit',event=>{
    if(!validate(stages[0])){event.preventDefault();return;}
    if(step===0){event.preventDefault();show(1,true);return;}
    if(!validate(stages[1]))event.preventDefault();
  });
  inquiry.noValidate=true;
  setRole();show(0,false);progress.hidden=false;next.hidden=false;back.hidden=false;
}
const printReports=document.querySelector('[data-print]');
if(printReports){
  printReports.hidden=false;
  printReports.addEventListener('click',()=>window.print());
}

const counts=[...document.querySelectorAll('[data-count]')];
const heading=document.querySelector('.mission h1,.editorial-intro h1,.audience-choices h1');
if((counts.length||heading)&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&!navigator.connection?.saveData&&!/2g/.test(navigator.connection?.effectiveType||'')){
  const script=document.createElement('script');
  script.src='/assets/gsap.min.js';
  script.onload=()=>{
    if(!window.gsap)return;
    if(heading)window.gsap.from(heading,{y:6,duration:.38,ease:'power2.out',clearProps:'transform'});
    if(!counts.length)return;
    function animate(){
      counts.forEach(counter=>{
        const state={value:0};
        window.gsap.to(state,{value:Number(counter.dataset.count),duration:1.15,ease:'power2.out',
          onUpdate:()=>{counter.textContent=Math.round(state.value).toLocaleString('en-US');}
        });
      });
    }
    if(!('IntersectionObserver' in window)){animate();return;}
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(entry=>entry.isIntersecting)){observer.disconnect();animate();}
    },{threshold:.2});
    observer.observe(counts[0]);
  };
  document.head.append(script);
}

document.querySelectorAll('[data-comparison]').forEach(comparison=>{
  const controls=comparison.querySelector('.photo-views');
  const photos=comparison.querySelectorAll('[data-phase]');
  function applyView(){
    const view=controls.querySelector('input:checked').value;
    comparison.dataset.view=view;
    photos.forEach(photo=>{photo.hidden=view!=='both'&&photo.dataset.phase!==view;});
  }
  controls.addEventListener('change',applyView);
  controls.hidden=false;
  applyView();
});

const videoLink = document.querySelector('[data-video-player]');
videoLink?.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const player = document.createElement('iframe');
  player.title = 'SRCA video';
  player.className = 'donor-video';
  player.allowFullscreen = true;
  player.referrerPolicy = 'strict-origin-when-cross-origin';
  player.src = videoLink.dataset.videoPlayer;
  videoLink.replaceWith(player);
  player.focus();
});
