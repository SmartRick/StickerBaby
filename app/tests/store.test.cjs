const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const Module = require('node:module'); const path = require('node:path'); const ts = require('typescript');
const pending = [];
const filename = path.resolve(__dirname, '../src/lib/store.ts'); const mod = new Module(filename, module);
class ApiError extends Error {}
mod.require = name => {
  if (name === './network') return { ApiError, request: () => new Promise((resolve, reject) => pending.push({ resolve, reject })) };
  if (name === './storage') return { saveSession: async () => {}, loadSession: async () => null };
  return require(name);
};
mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { useApp } = mod.exports;
const session = { device: { id: 'pc', name: 'PC', host: '192.168.1.8', port: 38471, protocol: 1 }, token: 'test' };
function reset() { pending.length = 0; useApp.setState({ session, desktop: null, online: true }); }
test('a timeout marks the PC offline even while a newer poll is still pending', async () => {
  reset(); const first = useApp.getState().refresh(); const second = useApp.getState().refresh();
  pending[0].reject(new Error('timeout')); await first; assert.equal(useApp.getState().online, false);
  pending[1].resolve({ pets: [], effects: [], settings: {} }); await second; assert.equal(useApp.getState().online, true);
});
test('an older response cannot overwrite a newer desktop snapshot', async () => {
  reset(); const first = useApp.getState().refresh(); const second = useApp.getState().refresh();
  pending[1].resolve({ pets: [{ id: 'new' }] }); await second;
  pending[0].resolve({ pets: [{ id: 'old' }] }); await first;
  assert.equal(useApp.getState().desktop.pets[0].id, 'new');
});
test('an in-flight request cannot reconnect after the user disconnects', async () => {
  reset(); const first = useApp.getState().refresh(); useApp.setState({ session: null, online: false });
  pending[0].resolve({ pets: [] }); await first;
  assert.equal(useApp.getState().session, null); assert.equal(useApp.getState().online, false);
});
