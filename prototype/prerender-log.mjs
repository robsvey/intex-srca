// The hosted review starts with fictional records. Render the same public projection
// used by the interactive screens so that the log is readable with scripting disabled.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';

const element = { addEventListener() {}, setAttribute() {}, append() {} };
const document = { ...element, querySelector: () => element, createElement: () => element, body: element };
const storage = { getItem: () => null, setItem() {} };
const context = vm.createContext({ASSETS:{"classroom-detail":"classroom",workshop:"workshop"}, document, window:element, localStorage:storage, sessionStorage:storage, crypto:webcrypto});
for (const file of ['core.js','public.js','review-tools.js','catalog.js','walkthrough.js','proof.js']) {
  vm.runInContext(readFileSync(new URL(file, import.meta.url), 'utf8'), context, {filename:file});
}
process.stdout.write(vm.runInContext('initReviewData(); proofLog({absolute:true, interactive:false})', context));
