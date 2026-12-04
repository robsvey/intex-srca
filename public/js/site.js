// Browser code for the public site. Everything here is extra; the pages still work without JavaScript.
// Contact form: splits it into two steps and checks fields before sending. The server checks everything again anyway.
const inquiry=document.querySelector('[data-inquiry]');
if(inquiry){
  const role=inquiry.elements.type;
  const stages=[...inquiry.querySelectorAll('[data-step]')];
  const progress=inquiry.querySelector('.form-progress');
  const next=inquiry.querySelector('[data-next]'),back=inquiry.querySelector('[data-back]');
  const context=document.querySelector('[data-form-heading]'),explanation=document.querySelector('[data-role-copy]');
  let step=0,supportEdited=false;
  const regionList=inquiry.querySelector('#region-list');
  // Shows the right state/province list for the chosen country.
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
  // Shows or hides fields depending on who is contacting us (donor, university, business...).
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
    const submit=inquiry.querySelector('[data-submit]');
    submit.textContent=['Donor','Institutional funder'].includes(selected)?submit.dataset.giftLabel:submit.dataset.inquiryLabel;
  }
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
  const friendly={
    message:'Tell us what you’d like to support.',first:'Enter your first name.',last:'Enter your last name.',
    email:'Enter an email address like name@example.com.',country:'Choose your country.',state:'Choose your state or province.',
    consent:'Give the team permission to reply.',university:'Enter your university.',program:'Enter your academic program.',
    organization:'Enter your organization.',role:'Enter your role.'
  };
  // Shows friendly error messages next to each field and moves focus to the first problem (helps screen reader users).
  function updateErrors(stage){
    stage.querySelectorAll('[data-choice-group]').forEach(group=>{
      const first=group.querySelector('input:enabled');
      if(first)first.setCustomValidity(group.querySelector('input:checked:enabled')?'':'Choose at least one option.');
    });
    let firstInvalid=null,count=0;
    for(const input of stage.querySelectorAll('select,input,textarea')){
      const errorId='err-'+input.name;
      const invalid=input.willValidate&&!input.validity.valid;
      if(!invalid&&!input.hasAttribute('aria-invalid'))continue;
      const container=input.closest('[data-choice-group]')||input.closest('label');
      const ids=new Set((input.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean));
      let note=document.getElementById(errorId);
      if(invalid){
        firstInvalid ||= input;
        count++;
        if(!note){
          note=document.createElement('p');
          note.className='field-error';note.id=errorId;container.append(note);
        }
        note.textContent=input.validity.customError?input.validationMessage:friendly[input.name]||'Complete this field.';
        input.setAttribute('aria-invalid','true');ids.add(errorId);
      }else{
        note?.remove();input.removeAttribute('aria-invalid');ids.delete(errorId);
      }
      container.classList.toggle('is-invalid',invalid);
      if(ids.size)input.setAttribute('aria-describedby',[...ids].join(' '));
      else input.removeAttribute('aria-describedby');
    }
    let errors=stage.querySelector('.error-summary');
    if(count&&!errors){
      errors=document.createElement('p');errors.className='error-summary';errors.setAttribute('role','alert');
      stage.querySelector('h2').after(errors);
    }
    if(errors){
      const message=count?'Check '+count+(count===1?' field':' fields')+' below.':'';
      if(errors.textContent!==message)errors.textContent=message;
      errors.hidden=!count;
    }
    return firstInvalid;
  }
  function validate(stage){
    const invalid=updateErrors(stage);
    if(!invalid)return true;
    show(stages.indexOf(stage),false);
    const details=invalid.closest('details');
    if(details)details.open=true;
    invalid.focus();
    return false;
  }
  role.addEventListener('change',()=>setRole(true));
  function refreshErrors(){
    stages.filter(stage=>stage.querySelector('.is-invalid')).forEach(updateErrors);
  }
  inquiry.addEventListener('input',refreshErrors);
  inquiry.addEventListener('change',event=>{
    if(event.target.matches('[data-support]'))supportEdited=true;
    refreshErrors();
  });
  next.addEventListener('click',()=>{if(validate(stages[0]))show(1,true);});
  back.addEventListener('click',()=>show(0,true));
  // On submit: check step 1, move to step 2, then check step 2 before the form is actually sent.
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

// Counting-up animation for the big numbers, using the GSAP animation library.
// It's skipped if the visitor turned on reduced motion or is on a slow connection.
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


// The home page video only loads from YouTube/Vimeo when someone clicks play, so the page stays fast.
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

// Province filter on the Impact page submits as soon as you pick a province.
const provinceFilter=document.querySelector('[data-province-filter]');
if(provinceFilter){
  provinceFilter.querySelector('button').hidden=true;
  provinceFilter.elements.province.addEventListener('change',()=>provinceFilter.requestSubmit());
}
// Shows 6 reports at first (2 on phones) with a "Show more reports" button.
const reportList=document.getElementById('report-list');
if(reportList){
  const toggle=document.querySelector('.report-toggle');
  const cards=[...reportList.children];
  const narrow=matchMedia('(max-width:840px)');
  let expanded=false;
  function renderReports(){
    const limit=narrow.matches?2:6;
    cards.forEach((card,i)=>{card.hidden=!expanded&&i>=limit;});
    toggle.hidden=cards.length<=limit;
    toggle.setAttribute('aria-expanded',String(expanded));
    toggle.textContent=expanded?toggle.dataset.lessLabel:toggle.dataset.moreLabel+' ('+(cards.length-limit)+')';
  }
  function revealLinkedReport(){
    const target=document.getElementById(location.hash.slice(1));
    if(target&&reportList.contains(target)){
      expanded=true;renderReports();target.scrollIntoView();
    }else renderReports();
  }
  toggle.addEventListener('click',()=>{expanded=!expanded;renderReports();if(!expanded)toggle.focus();});
  narrow.addEventListener('change',renderReports);
  window.addEventListener('hashchange',revealLinkedReport);
  revealLinkedReport();
}
