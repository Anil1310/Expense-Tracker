import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

class Sheet {
    constructor(...rows) { this.rows = [[], ...rows]; }
    getLastRow() { return this.rows.length; }
    getRange(i, j, count, width) {
        return { getValues: () => this.rows.slice(i-1,i-1+count).map(r => r.slice(j-1,j-1+width)) };
    }
    appendRow(row) { this.rows.push(row); }
    deleteRow(i) { this.rows.splice(i-1,1); }
}
const uid = '1-Food';
const row = [1, uid, 'Jan 1, 2026', 'Jan', 'Food', 50, '', 'Sam'];
const feb = [...row], old = [...row];
feb[2] = 'Feb 1, 2026';
feb[3] = 'Feb';
old[2] = 'Jan 1, 2025';
const sheets = { Jan: new Sheet(row), Data: new Sheet(feb, row, row), Master: new Sheet(old, row, feb), Trash: new Sheet() };
const context = {
    SpreadsheetApp: { openById: () => ({getSheetByName: name => sheets[name]}), flush() {} },
    LockService: {getScriptLock: () => ({waitLock(){}, hasLock: () => true, releaseLock(){}})}
};
vm.runInNewContext(readFileSync('Expense Tracker/Backend.js','utf8'), context);
context.logAction = () => {};
const remove = () => context.deleteEntry(uid,'Jan','Sam','2026');
assert.ok(context.deleteEntry(uid,'Jan','Other').error);
assert.ok(context.deleteEntry(uid,'Jan','Sam','2025').error);
assert.ok(context.deleteEntry(uid,'Data','Sam').error);
assert.equal(sheets.Trash.rows.length,1);
sheets.Trash.appendRow = () => {throw Error('archive unavailable')};
assert.equal(remove().error,'archive unavailable');
assert.equal(sheets.Data.rows.length,4);
delete sheets.Trash.appendRow;
sheets.Master.deleteRow = () => {throw Error('master unavailable')};
assert.equal(remove().error,'master unavailable');
assert.equal(sheets.Jan.rows.length,2);
delete sheets.Master.deleteRow;
assert.equal(remove().success,true);
assert.equal(sheets.Trash.rows.length,2);
assert.deepEqual(sheets.Jan.rows,[[]]);
assert.deepEqual(sheets.Data.rows,[[],feb]);
assert.deepEqual(sheets.Master.rows,[[],old,feb]);
assert.ok(context.restoreEntry(uid,'Other').error);
assert.equal(context.restoreEntry(uid,'Sam',String(sheets.Trash.rows[1][9])).success,true);
assert.equal(sheets.Trash.rows.length,1);
for (const sheet of [sheets.Jan,sheets.Data,sheets.Master]) {
    assert.equal(sheet.rows.filter(r => r[2] === row[2]).length,1);
}
console.log('Monthly deletion, failure recovery, ownership, duplicate IDs and restoration passed.');

const source = readFileSync('Expense Tracker/Script.html','utf8').split('<script>')[1].split('</script>')[0];
new vm.Script(source);
const button = {};
const messages = [], requests = [], refreshes = [];
const runner = {
    withSuccessHandler(cb) { this.success = cb; return this; },
    withFailureHandler(cb) { this.failure = cb; return this; },
    deleteEntry(...args) { requests.push(args); }
};
const app = {
    document: {getElementById: () => button},
    navigator: {onLine:true}, google: {script:{run:runner}},
    getRequestingUserPayload: () => ({name:'Sam'}),
    showModernToast: (...args) => messages.push(args[2]),
    autoRefreshData: force => refreshes.push(force),
    deleteModalInstance: null
};
app.window = app;
vm.runInNewContext(source.slice(source.indexOf('let deletingExpense'),source.indexOf('\n    }', source.indexOf('window.confirmActualDelete ='))+6),app);
for (const success of [false,true]) {
    app.pendingDeleteUniqueId = uid;
    app.pendingDeleteMonth = 'Jan';
    app.confirmActualDelete();
    app.confirmActualDelete();
    assert.equal(requests.length,messages.length+1);
    assert.equal(button.disabled,true);
    runner.success(success ? {success} : {error:'failed'});
    assert.equal(button.disabled,false);
}
assert.deepEqual(messages,['error','success']);
assert.deepEqual(refreshes,[true,true]);
console.log('Confirmation waits for the server and suppresses double taps.');
