// Public directory: documents (PDFs), leaders, partners and the donor contact shown on the About and Accountability pages.
// Staff manage the list in the admin workspace. This file has full CRUD for it.
const express = require('express');
const {db, transaction, wrap, fail, text, id, audit, allowed} = require('./common');
const router = express.Router();
// Only admins and editors can change the directory. Viewers can look but not edit.
const edit = allowed('admin', 'editor');
const kinds = ['Document', 'Leader', 'Partner', 'Donor contact'];

// READ: get the directory items. The public site only gets items that are published and have permission.
async function listedItems(publicOnly) {
  const {rows} = await db.query(`SELECT id,kind,title,detail,website,document_date::text,permitted,published,version
    FROM public_directory_item ${publicOnly ? 'WHERE published AND permitted' : ''} ORDER BY kind, title`);
  return rows;
}

// GET /admin/directory shows the list in the staff workspace.
router.get('/admin/directory', allowed('admin','editor','viewer'), wrap(async (req,res) => {
  res.render('workspace/directory', {title:'Public directory', section:'content', office:require('./office'), items:await listedItems(false), kinds, edit:req.user.role!=='viewer'});
}));

// POST /admin/directory is CREATE and UPDATE in one route: if the form has an id we update that row, otherwise we insert a new one.
// The form can upload a PDF, so it comes in as multipart form data.
router.post('/admin/directory', edit, express.raw({type:'multipart/form-data',limit:'4mb'}), wrap(async(req,res)=>{
  if (!Buffer.isBuffer(req.body)) fail(400,'Submit the directory form.');
  let data;
  try { data=await new Response(req.body,{headers:{'Content-Type':req.get('Content-Type')}}).formData(); }
  catch { fail(400,'Upload a smaller PDF and try again.'); }
  const n=data.get('id')?id(data.get('id')):null;
  const kind=data.get('kind'), title=text(data.get('title'),150), detail=text(data.get('detail'),200,false);
  if(!kinds.includes(kind))fail(400,'Choose a directory type.');
  const website=text(data.get('website'),500,false);
  if(website && !/^https:\/\//i.test(website))fail(400,'Use an HTTPS website address.');
  const date=kind==='Document'?text(data.get('date'),10):null;
  if(date&&!/^\d{4}-\d{2}-\d{2}$/.test(date))fail(400,'Choose a document date.');
  const file=data.get('file');
  let pdf=null;
  if(file?.size) {
    pdf=Buffer.from(await file.arrayBuffer());
    // Make sure the upload is really a PDF before we save it.
    if(kind!=='Document'||pdf.subarray(0,5).toString()!=='%PDF-'||!pdf.subarray(-2048).includes('%%EOF'))fail(400,'Choose a PDF document.');
  }
  const permitted=data.get('permitted')==='yes', published=data.get('action')==='publish';
  if(published&&!permitted)fail(400,'Confirm permission to publish this record.');
  try {
    await transaction(async c=>{
      // The version number stops two staff from overwriting each other's changes. If it changed since you opened the form, you have to reopen it.
      const prior=n?(await c.query('SELECT kind,version,pdf IS NOT NULL AS has_pdf FROM public_directory_item WHERE id=$1 FOR UPDATE',[n])).rows[0]:null;
      if(n&&(!prior||prior.version!==Number(data.get('version'))||kind!==prior.kind))fail(409,'Reopen the current directory record before saving.');
      if(kind==='Document'&&!pdf&&!prior?.has_pdf)fail(400,'Choose the PDF to share.');
      const vals=[kind,title,detail,website,date,pdf,permitted,published];
      // UPDATE when there's an id, INSERT when there isn't.
      const result=n?await c.query('UPDATE public_directory_item SET title=$2,detail=$3,website=$4,document_date=$5,pdf=coalesce($6,pdf),permitted=$7,published=$8,version=version+1 WHERE id=$9 AND kind=$1 RETURNING id',[...vals,n]):
        await c.query('INSERT INTO public_directory_item(kind,title,detail,website,document_date,pdf,permitted,published) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',vals);
      await audit(c,req.user.id,published?'publish':'save privately','public_directory_item',result.rows[0].id);
    });
  } catch(err){if(err.code==='23505')fail(409,'Withdraw the current public donor contact before publishing a replacement.');throw err;}
  res.redirect(303,'/admin/directory');
}));

// Lets the public download a published PDF. The file is stored in the database, not in a public folder.
router.get('/documents/:id',wrap(async(req,res)=>{
  const {rows:[doc]}=await db.query("SELECT pdf FROM public_directory_item WHERE id=$1 AND kind='Document' AND published AND permitted",[id(req.params.id)]);
  if(!doc)fail(404,'This document is unavailable.');
  res.set({'Cache-Control':'private, no-store','Content-Security-Policy':"sandbox; default-src 'none'",'Content-Disposition':'attachment; filename="srca-document.pdf"'}).type('application/pdf').send(doc.pdf);
}));
module.exports={router,listedItems};
