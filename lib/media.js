// Photo storage. Field photos are kept in a private Amazon S3 bucket instead of the database.
// Photos are never public links. They are only sent through our own routes after we check permission.
const crypto=require('node:crypto');
const {S3Client,PutObjectCommand,GetObjectCommand,DeleteObjectsCommand}=require('@aws-sdk/client-s3');
// sharp converts photos to smaller WebP images so they load fast on slow connections.
const sharp=require('sharp');
const client=new S3Client({region:process.env.AWS_REGION||'ap-southeast-2'});
function bucket(){
  if(!process.env.PHOTO_BUCKET&&process.env.NODE_ENV==='production')throw Object.assign(new Error('Private photo storage is unavailable.'),{status:503});
  return process.env.PHOTO_BUCKET;
}
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
function segmentKey(staff,mutation,photo,part,hash){return ['staging',staff,mutation,photo,part+'-'+hash].join('/');}
// Saves a file to S3, encrypted.
async function put(key,body,type){
  try{await client.send(new PutObjectCommand({Bucket:bucket(),Key:key,Body:body,ContentType:type,ServerSideEncryption:'AES256',IfNoneMatch:'*'}));}
  catch(e){if(e.$metadata?.httpStatusCode!==412)throw e;}
}
// Reads a file back out of S3.
async function get(key){
  const response=await client.send(new GetObjectCommand({Bucket:bucket(),Key:key}));
  return Buffer.from(await response.Body.transformToByteArray());
}
// Older releases kept raw upload segments in PostgreSQL. Tag new references so
// a field device can finish an upload begun before the storage change.
const segmentTag=Buffer.from('srca-s3-sha256:');
function segmentRef(bytes){return Buffer.concat([segmentTag,Buffer.from(digest(bytes),'hex')]);}
function stagedKey(staff,mutation,photo,part,row){
  if(row.length!==segmentTag.length+32||!row.subarray(0,segmentTag.length).equals(segmentTag))return null;
  return segmentKey(staff,mutation,photo,part,row.subarray(segmentTag.length).toString('hex'));
}
async function savePart(staff,mutation,photo,part,bytes){
  if(!bucket())return bytes;
  const hash=digest(bytes);await put(segmentKey(staff,mutation,photo,part,hash),bytes,'application/octet-stream');
  return segmentRef(bytes);
}
async function loadPart(staff,mutation,photo,part,row){
  const key=stagedKey(staff,mutation,photo,part,row);
  if(!key)return row;
  const data=await get(key);
  if(!segmentRef(data).equals(row))throw Error('Upload segment integrity failure.');
  return data;
}
async function discard(keys){
  if(!keys.length||!bucket())return;
  const response=await client.send(new DeleteObjectsCommand({Bucket:bucket(),Delete:{Objects:keys.map(Key=>({Key})),Quiet:true}}));
  if(response.Errors?.length)throw Error('Some temporary photo segments need cleanup.');
}
// Converts a photo to WebP and saves it in S3. Locally (no bucket set) the photo stays in the database instead.
async function savePhoto(entry,uuid,bytes){
  if(!bucket())return {key:'local/'+entry+'/'+uuid,bytes,type:'image/jpeg',size:bytes.length};
  const webp=await sharp(bytes).webp({quality:78}).toBuffer();
  const key='entries/'+entry+'/'+uuid+'-'+digest(webp)+'.webp';
  await put(key,webp,'image/webp');return {key,bytes:null,type:'image/webp',size:webp.length};
}
// Sends a photo to the browser. "no-store" so private photos aren't kept in the cache.
async function respond(res,photo){
  if(!photo)throw Object.assign(new Error('Image unavailable.'),{status:404});
  const bytes=photo.image_bytes||await get(photo.file_key);
  res.set('Cache-Control','private, no-store').type(photo.mime_type||'image/jpeg').send(bytes);
}
// Withdrawn records are the durable cleanup queue. A failed S3 request leaves
// the key in PostgreSQL for the next worker, while both viewing routes deny access.
async function purgeWithdrawn(){
  const {transaction}=require('./common');
  await transaction(async c=>{
    const {rows}=await c.query(`SELECT photo_id,file_key FROM photo
      WHERE withdrawn_at IS NOT NULL AND file_key LIKE 'entries/%'
      ORDER BY photo_id LIMIT 25 FOR UPDATE SKIP LOCKED`);
    if(!rows.length)return;
    await discard(rows.map(p=>p.file_key));
    await c.query("UPDATE photo SET file_key='withdrawn/' || photo_id WHERE photo_id=ANY($1::int[])",[rows.map(p=>p.photo_id)]);
  });
}
// Background job (started in index.js) that deletes withdrawn photos from S3 every minute.
function startCleanup(){
  if(!process.env.PHOTO_BUCKET)return;
  const run=()=>purgeWithdrawn().catch(()=>console.error('Withdrawn photo cleanup will retry'));
  run();setInterval(run,60000).unref();
}
module.exports={startCleanup,bucket,digest,stagedKey,segmentRef,savePart,loadPart,discard,savePhoto,respond};
