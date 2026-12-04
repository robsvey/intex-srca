// Small helpers that almost every route file uses: database access, input checks, transactions, the audit log and role checks.
const db = require('../db/db');
const crypto = require('node:crypto');
// wrap() lets us write async route handlers. If a query fails, the error goes to the error handler in index.js instead of crashing.
const wrap = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
// fail() throws an error with an HTTP status code (400 bad input, 401 not signed in, 403 not allowed, etc).
function fail(status, message) { throw Object.assign(new Error(message), {status}); }
// text() checks a form field before we save it: it has to be a string, not too long, and not blank if it's required.
function text(value, max, required = true) {
  if (value == null && !required) return null;
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) fail(400,'Check the highlighted information and try again.');
  return value.trim() || null;
}
// id() makes sure a record id from the URL or form is a real positive number before we use it in a query.
function id(value) {
  if (!/^[1-9]\d{0,8}$/.test(String(value))) fail(400,'Choose a valid record.');
  return Number(value);
}
// email() makes sure an email address looks valid and saves it in lowercase.
function email(value) {
  const result = text(value,255).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) fail(400,'Enter a valid email address.');
  return result;
}
function uuid(value) {
  if (typeof value !== 'string' || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value)) fail(400,'The record identifier is invalid.');
  return value;
}
// transaction() runs several queries as one unit. If any query fails, ROLLBACK undoes all of them,
// so we never end up with half-saved data (like an inquiry saved without its contact).
async function transaction(work) {
  const client = await db.connect();
  try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; }
  catch (err) { await client.query('ROLLBACK'); throw err; } finally { client.release(); }
}
// audit() writes a row to audit_log every time staff create, update or delete something, so we know who changed what.
async function audit(client, user, action, table, record) {
  await client.query('INSERT INTO audit_log(staff_id,action,table_name,record_id) VALUES ($1,$2,$3,$4)',[user,action,table,record]);
}
// allowed() protects routes by role. Example: allowed('admin','editor') means only admins and editors can use that route.
// If you're not logged in you get sent to the login page. If your role isn't on the list you get "Access restricted".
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
// One-way hash used for tokens so the real token is never saved in the database.
const tokenHash = token => crypto.createHash('sha256').update(token).digest('hex');
module.exports={db,wrap,fail,text,id,email,uuid,transaction,audit,allowed,tokenHash};
