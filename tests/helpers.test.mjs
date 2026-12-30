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
