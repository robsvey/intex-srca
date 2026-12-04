// Built-in sections use stable field IDs. Revisions store overrides only, so earlier
// page versions and pages that have never been edited still render their original design.
const catalog=require('./editor-fields.json');
const {photos}=require('./editorial');
const {fail}=require('./common');
const groups=Object.entries(catalog);
const defaults=new Map(groups.flatMap(([group,section])=>
  Object.entries(section.fields).map(([name,field])=>[group+'.'+name,field.value])));

function forPage(slug){
  return groups.filter(([,group])=>group.pages.includes(slug)).map(([id,group])=>({
    id,label:group.label,fields:Object.entries(group.fields)
      .filter(([,field])=>!field.pages || field.pages.includes(slug))
      .map(([key,field])=>({...field,key:id+'.'+key}))
  }));
}
function reader(shared={},page={},library=photos){
  const values={...shared,...page};
  return key=>{
    const value=Object.hasOwn(values,key)?values[key]:defaults.get(key);
    if(typeof value==='string' && value.startsWith('field-photo-') && !Object.hasOwn(library,value) && defaults.has(key)){
      const [group,id]=key.split('.');
      if(catalog[group]?.fields[id]?.kind==='photo')return defaults.get(key);
    }
    return value;
  };
}
function validLink(value){
  if(typeof value!=='string' || !value || value.length>1000 || /[\\\s\u0000-\u001f\u007f]/.test(value) || value.startsWith('//'))return false;
  if(value.startsWith('/') || value.startsWith('#'))return true;
  try {
    const url=new URL(value);
    return (value.startsWith('https://') && url.hostname && !url.username && !url.password) ||
      (url.protocol==='mailto:' && /^[^?@]+@[^?@]+$/.test(url.pathname)) ||
      (url.protocol==='tel:' && /^\+?[\d()-]+$/.test(url.pathname));
  }catch{return false;}
}
function fromForm(slug,form,library=photos){
  const allowed=new Map(forPage(slug).flatMap(group=>group.fields.map(field=>[field.key,field])));
  const changes={};
  for(const [key,value] of Object.entries(form)){
    if(!key.startsWith('field.'))continue;
    const id=key.slice(6),field=allowed.get(id);
    if(!field || typeof value!=='string')fail(400,'This field does not belong to the page.');
    const cleaned=value.trim();
    if(!cleaned || cleaned.length>(field.kind==='link'?1000:3000))fail(400,'Check the length of '+field.label+'.');
    if(field.kind==='choice' && !Object.hasOwn(field.choices,cleaned))fail(400,'Choose one of the listed options.');
    if(field.kind==='photo' && !Object.hasOwn(library,cleaned))fail(400,'Choose a library photograph.');
    if(field.kind==='publicLink' && (!cleaned.startsWith('/') || !validLink(cleaned) || /^\/(?:admin|api|field|login)(?:[/?#]|$)/.test(new URL(cleaned,'https://risesolomons.org').pathname)))fail(400,'Choose a page on the public website.');
    if(field.kind==='link' && !validLink(cleaned))fail(400,'Enter a valid website, email or page link.');
    if(cleaned!==field.value)changes[id]=cleaned;
  }
  return changes;
}
async function publishedReader(slug){
  const {pageCopy}=require('./records');
  const [shared,page]=await Promise.all([pageCopy('shared'),slug?pageCopy(slug):null]);
  const library=await require('./site-photos').libraryFor(page);
  return reader(shared?.fields,page?.fields,library);
}
module.exports={forPage,reader,publishedReader,fromForm,validLink};
