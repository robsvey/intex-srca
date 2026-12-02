const type=document.querySelector('select[name=type]');
function showFields(){
  document.querySelectorAll('[data-types]').forEach(node=>{
    node.hidden=!node.dataset.types.split('|').includes(type.value);
    node.querySelectorAll('input,select').forEach(input=>input.disabled=node.hidden);
  });
}
if(type){showFields();type.addEventListener('change',showFields);}
document.querySelector('[data-print]')?.addEventListener('click',()=>window.print());
if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&!navigator.connection?.saveData&&!/2g/.test(navigator.connection?.effectiveType||'')){
  const script=document.createElement('script');script.src='/assets/gsap.min.js';
  script.onload=()=>{if(window.gsap)window.gsap.from('.atlas h1,.intro h1,.pin img',{y:7,duration:.42,stagger:.04,clearProps:'transform'});};
  if('requestIdleCallback' in window)requestIdleCallback(()=>document.head.append(script));else window.addEventListener('load',()=>document.head.append(script));
}
