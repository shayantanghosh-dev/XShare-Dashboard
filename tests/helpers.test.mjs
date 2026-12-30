import { test } from 'node:test';
import assert from 'node:assert/strict';
import { csvText } from '../src/lib/exportCsv.js';
import { safeUrl } from '../src/lib/safeUrl.js';
test('CSV quoting and formula neutralization', () => {
 assert.equal(csvText([{Title:'=1+1',Name:'a,"b"'}]), '"Title","Name"\r\n"\'=1+1","a,""b"""');
 assert.equal(csvText([]),'');
});
test('URL protocol allowlist', () => {
 assert.equal(safeUrl('javascript:alert(1)'),undefined);
 assert.equal(safeUrl('https://example.com'),'https://example.com/');
});
test('URL rejects embedded credentials and malformed strings', () => {
 assert.equal(safeUrl('https://user:pass@example.com'),undefined)
 assert.equal(safeUrl('https://example.com:99999'),undefined)
 assert.equal(safeUrl('https://example.com/a\nb'),undefined)
 assert.equal(safeUrl(null),undefined)
});
import { formatPostedAt, normalizeWorkMode, countWorkModes } from '../src/lib/opportunityFormatting.js';
test('machine timestamps are readable and relative labels preserved', () => {
 assert.equal(formatPostedAt('2026-12-30T12:00:00Z'),'30 Dec 2026')
 assert.equal(formatPostedAt('2 days ago'),'2 days ago')
 assert.equal(formatPostedAt(null),'—')
});
test('work modes are canonical and counted exclusively', () => {
 assert.equal(normalizeWorkMode('hybrid','',true),'Hybrid')
 assert.equal(normalizeWorkMode('','hybrid',true),'Hybrid')
 assert.equal(normalizeWorkMode('','','false'),'On-site')
 assert.equal(normalizeWorkMode('remote','',false),'Remote')
 assert.deepEqual(countWorkModes([{work_mode:'Remote'},{work_mode:'Hybrid'},{work_mode:'On-site'}]).map(r=>r.value),[1,1,1])
});

import { extractText } from '../src/lib/resumeParse.js';
test('resume extraction bounds text and rejects unsupported or oversized files', async () => {
 const sample = {name:'resume.txt',type:'text/plain',size:100,text:async()=> 'skills '.repeat(45)}
 assert.equal((await extractText(sample)).parseable,true)
 await assert.rejects(extractText({...sample,text:async()=> 'x'.repeat(250001)}), /250,000/)
 await assert.rejects(extractText({...sample,size:10*1024*1024+1}), /10 MB/)
 await assert.rejects(extractText({...sample,name:'resume.exe',type:'application/octet-stream'}), /Only PDF/)
})
