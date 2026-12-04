const {db}=require('./common');
const {photos,smallPhotos}=require('./editorial');
const {publicRecordSQL,verifiedPhotoSQL}=require('./records');

function photoUrl(key,small=false){
  const fieldPhoto=/^field-photo-([1-9]\d*)$/.exec(key);
  if(fieldPhoto)return '/media/'+fieldPhoto[1];
  if(!Object.hasOwn(photos,key))return '';
  return '/assets/'+(small?smallPhotos[key]:key)+'.webp';
}
// Only show photographs that the public media route itself would serve. Captions from
// field notes are private; identify these choices with public province and date instead.
async function library(){
  const {rows}=await db.query(`SELECT ph.photo_id, f.public_province, f.entry_date::text AS day
    FROM photo ph JOIN field_entry f USING(field_entry_id)
    WHERE ${publicRecordSQL} AND ${verifiedPhotoSQL} ORDER BY ph.photo_id DESC`);
  const library={...photos};
  for(const row of rows)library['field-photo-'+row.photo_id]=
    ['Field photo '+row.photo_id,row.public_province,row.day].filter(Boolean).join(' · ');
  return library;
}
async function libraryFor(copy){
  const choices=[copy?.heroPhoto,...Object.values(copy?.fields||{}),...(copy?.sections||[]).map(s=>s.photo)];
  return choices.some(key=>typeof key==='string'&&key.startsWith('field-photo-'))?library():photos;
}
module.exports={photoUrl,library,libraryFor};
