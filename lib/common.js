const db = require('../db/db');
const crypto = require('node:crypto');
const wrap = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
function fail(status, message) { throw Object.assign(new Error(message), {status}); }
function text(value, max, required = true) {
  if (value == null && !required) return null;
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) fail(400,'Check the highlighted information and try again.');
  return value.trim() || null;
}
function id(value) {
  if (!/^[1-9]\d{0,8}$/.test(String(value))) fail(400,'Choose a valid record.');
  return Number(value);
}
function email(value) {
  const result = text(value,255).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) fail(400,'Enter a valid email address.');
  return result;
}
function uuid(value) {
  if (typeof value !== 'string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value)) fail(400,'The record identifier is invalid.');
  return value;
}
async function transaction(work) {
  const client = await db.connect();
  try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; }
  catch (err) { await client.query('ROLLBACK'); throw err; } finally { client.release(); }
}
async function audit(client, user, action, table, record) {
  await client.query('INSERT INTO audit_log(staff_id,action,table_name,record_id) VALUES ($1,$2,$3,$4)',[user,action,table,record]);
}
function allowed(...roles) {
  return (req,res,next) => {
    if (!req.user) {
      if (req.method === 'GET' && !req.path.startsWith('/api/')) return res.redirect('/login?next='+encodeURIComponent(req.baseUrl+req.path));
      return res.status(401).json({error:'Sign in again to continue.'});
    }
    if (!roles.includes(req.user.role)) return res.status(403).render('message',{title:'Access restricted',message:'Your staff role does not have access to this area.'});
    next();
  };
}
const tokenHash = token => crypto.createHash('sha256').update(token).digest('hex');
module.exports={db,wrap,fail,text,id,email,uuid,transaction,audit,allowed,tokenHash};
