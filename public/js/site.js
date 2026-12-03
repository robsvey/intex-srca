const inquiry=document.querySelector('[data-inquiry]');
if(inquiry){
  const role=inquiry.elements.type;
  const stages=[...inquiry.querySelectorAll('[data-step]')];
  const progress=inquiry.querySelector('.form-progress');
  const next=inquiry.querySelector('[data-next]'),back=inquiry.querySelector('[data-back]');
  const context=document.querySelector('[data-form-heading]'),explanation=document.querySelector('[data-role-copy]');
  let step=0,supportEdited=false;
  function setRole(changed=false){
    const selected=role.value;
    inquiry.querySelectorAll('[data-types]').forEach(group=>{
      group.hidden=!group.dataset.types.split('|').includes(selected);
      group.querySelectorAll('input,select,textarea').forEach(input=>{input.disabled=group.hidden;});
    });
    inquiry.querySelectorAll('[data-required-for]').forEach(input=>{input.required=input.dataset.requiredFor.split('|').includes(selected);});
    inquiry.querySelectorAll('[data-nondonor]').forEach(label=>{
      const input=label.querySelector('input');
      label.hidden=input.disabled=selected==='Donor';
      if(input.disabled)input.checked=false;
    });
    if(changed&&(!supportEdited||!inquiry.querySelector('[data-support]:enabled:checked'))){
      const preferred=selected==='University'?'Student project':['Donor','Institutional funder'].includes(selected)?'Funding':'';
      inquiry.querySelectorAll('[data-support]').forEach(input=>{input.checked=!input.disabled&&input.dataset.support===preferred;});
    }
    context.textContent=role.selectedOptions[0].dataset.heading;
    explanation.textContent=role.selectedOptions[0].dataset.lead;
    inquiry.querySelector('[data-submit]').textContent=(['Donor','Institutional funder'].includes(selected)?'Send gift inquiry':'Send inquiry');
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
  // Friendly inline errors instead of the browser's pop-up bubbles (peer review + heuristic eval).
  const friendly={message:'Tell us a little about what you’d like to support.',first:'Please add your first name.',last:'Please add your last name.',
    email:'Please add an email like name@example.com.',country:'Please add your country.',consent:'Please agree so our team can reply to you.',
    university:'Please add your university.',program:'Please add your academic program.',organization:'Please add your organization.'};
  function messageFor(input){
    if(input.closest('[data-choice-group]'))return 'Choose at least one option.';
    if(input.name==='email'&&input.value.trim())return friendly.email;
    return friendly[input.name]||'Please complete this field.';
  }
  function clearError(input){
    const box=input.closest('[data-choice-group]')||input.closest('label');
    if(!box)return;
    box.classList.remove('is-invalid');input.removeAttribute('aria-invalid');
    box.querySelector(':scope > .field-error')?.remove();
  }
  function validate(stage){
    stage.querySelectorAll('[data-choice-group]').forEach(group=>{
      group.querySelector('input:enabled').setCustomValidity(group.querySelector('input:enabled:checked')?'':'Choose at least one option.');
    });
    stage.querySelectorAll('.field-error').forEach(e=>e.remove());
    stage.querySelectorAll('.is-invalid').forEach(e=>e.classList.remove('is-invalid'));
    const invalid=[...stage.querySelectorAll('select,input,textarea')].filter(input=>input.willValidate&&!input.validity.valid);
    const seen=new Set();
    invalid.forEach(input=>{
      const box=input.closest('[data-choice-group]')||input.closest('label');
      if(!box||seen.has(box))return;seen.add(box);
      box.classList.add('is-invalid');input.setAttribute('aria-invalid','true');
      const note=document.createElement('p');note.className='field-error';note.id='err-'+(input.name||'field')+'-'+seen.size;note.textContent=messageFor(input);
      box.append(note);input.setAttribute('aria-describedby',note.id);
    });
    let summary=stage.querySelector('.error-summary');
    if(!summary){summary=document.createElement('p');summary.className='error-summary';summary.setAttribute('role','alert');stage.querySelector('h2').after(summary);}
    summary.hidden=!seen.size;
    summary.textContent=seen.size?'Please fix '+seen.size+(seen.size===1?' thing':' things')+' below.':'';
    if(invalid.length){show(stages.indexOf(stage),false);const details=invalid[0].closest('details');if(details)details.open=true;invalid[0].focus();return false;}
    return true;
  }
  inquiry.addEventListener('input',event=>{if(event.target.validity?.valid)clearError(event.target);});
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
    // Count each number up from zero when it scrolls into view ("running numbers").
    function animate(counter){
      const state={value:0};
      window.gsap.to(state,{value:Number(counter.dataset.count),duration:1.4,ease:'power2.out',
        onUpdate:()=>{counter.textContent=Math.round(state.value).toLocaleString('en-US');}
      });
    }
    if(!('IntersectionObserver' in window)){counts.forEach(animate);return;}
    const observer=new IntersectionObserver(entries=>{
      entries.forEach(entry=>{if(entry.isIntersecting){observer.unobserve(entry.target);animate(entry.target);}});
    },{threshold:.4});
    counts.forEach(counter=>observer.observe(counter));
  };
  document.head.append(script);
}


// v5: results ticker pause (WCAG 2.2.2) and pulldown menu close on Escape / outside click
document.querySelectorAll('[data-ticker-toggle]').forEach(button=>{
  const bar=button.closest('.v5-ticker');
  button.addEventListener('click',()=>{
    const paused=bar.classList.toggle('paused');
    button.setAttribute('aria-pressed',paused);button.textContent=paused?'Play':'Pause';
  });
});
const pulldown=document.querySelector('.pulldown');
if(pulldown){
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&pulldown.open){pulldown.open=false;pulldown.querySelector('summary').focus();}});
  document.addEventListener('click',event=>{if(pulldown.open&&!pulldown.contains(event.target))pulldown.open=false;});
}
