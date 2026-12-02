document.querySelectorAll('[data-atlas]').forEach(atlas=>{
  const stops=[...atlas.querySelectorAll('[data-stop]')];
  const places=[...atlas.querySelectorAll('[data-place]')];
  function select(index){
    stops.forEach((stop,i)=>stop.setAttribute('aria-pressed',String(i===index)));
    places.forEach((place,i)=>{place.hidden=i!==index;});
  }
  stops.forEach((stop,i)=>{
    stop.setAttribute('role','button');
    stop.addEventListener('click',event=>{event.preventDefault();select(i);});
    stop.addEventListener('keydown',event=>{
      if(event.key===' '){event.preventDefault();select(i);return;}
      const direction={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[event.key];
      if(direction){event.preventDefault();const next=(i+direction+stops.length)%stops.length;stops[next].focus();select(next);}
    });
  });
  select(0);
});

const inquiry=document.querySelector('[data-inquiry]');
if(inquiry){
  const role=inquiry.elements.type;
  const stages=[...inquiry.querySelectorAll('[data-step]')];
  const progress=inquiry.querySelector('.form-progress');
  const next=inquiry.querySelector('[data-next]'),back=inquiry.querySelector('[data-back]');
  const context=document.querySelector('[data-form-heading]'),explanation=document.querySelector('[data-role-copy]');
  const originalLead=explanation.textContent;
  const descriptions={
    Donor:['Arrange your gift','Tell us what you’d like to support. Our Honiara team will contact you personally to arrange your donation.'],
    'Institutional funder':['Talk about funding','Tell our team what you fund and which reports or documents you need.'],
    University:['Bring your university team','Introduce your team, apply to an open project or tell us what you’d like to work on.'],
    Business:['Partner as a business','Tell us what your company can contribute and who our team should speak with.']
  };
  let step=0,supportEdited=false;
  function setRole(changed=false){
    const selected=role.value;
    inquiry.querySelectorAll('[data-types]').forEach(group=>{
      group.hidden=!group.dataset.types.split('|').includes(selected);
      group.querySelectorAll('input,select,textarea').forEach(input=>{input.disabled=group.hidden;});
    });
    inquiry.querySelectorAll('[data-required-for]').forEach(input=>{input.required=input.dataset.requiredFor.split('|').includes(selected);});
    if(changed&&!supportEdited){
      const preferred=selected==='University'?'Student project':['Donor','Institutional funder'].includes(selected)?'Funding':'';
      inquiry.querySelectorAll('[data-support]').forEach(input=>{input.checked=input.dataset.support===preferred;});
    }
    context.textContent=descriptions[selected]?.[0]||context.dataset.contactTitle;
    explanation.textContent=descriptions[selected]?.[1]||(changed?'Tell the Honiara team about your question or idea.':originalLead);
    inquiry.querySelector('[data-submit]').textContent=(['Donor','Institutional funder'].includes(selected)?'Send giving request':'Send inquiry')+' ↗';
  }
  const summary=inquiry.querySelector('[data-request-summary]');
  function updateSummary(){
    const choices=name=>[...inquiry.querySelectorAll('input[name="'+name+'"]:checked')].map(input=>{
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
      group.querySelector('input').setCustomValidity(group.querySelector('input:checked')?'':'Choose at least one option.');
    });
    const invalid=[...stage.querySelectorAll('select,input,textarea')].find(input=>input.willValidate&&!input.validity.valid);
    if(invalid){show(stages.indexOf(stage),false);const details=invalid.closest('details');if(details)details.open=true;invalid.reportValidity();return false;}
    return true;
  }
  role.addEventListener('change',()=>setRole(true));
  inquiry.addEventListener('change',event=>{
    if(event.target.matches('[data-support]'))supportEdited=true;
    event.target.closest('[data-choice-group]')?.querySelector('input').setCustomValidity('');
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
document.querySelector('[data-print]')?.addEventListener('click',()=>window.print());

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
