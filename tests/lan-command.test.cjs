const { test } = require('node:test'); const assert = require('node:assert/strict');
const fs = require('node:fs'); const Module = require('node:module'); const path = require('node:path'); const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/lib/lan-command.ts'); const mod = new Module(filename, module);
mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, filename);
const { dispatchLanCommand: dispatch } = mod.exports;
function fixture() {
  const calls = []; const state = { pets: [{ id: 'p1', stickerId: 'shiba' }], settings: {},
    addPet: id => calls.push(['add', id]), updatePet: (id, patch) => calls.push(['update', id, patch]), removePet: id => calls.push(['remove', id]), clearPets: () => calls.push(['clear']), setSettings: patch => calls.push(['settings', patch]) };
  return { calls, services: {
    state, hasSticker: id => id === 'shiba',
    overlay: async c => calls.push(['overlay', c]),
    windowFx: async req => calls.push(['windowFx', req]),
    windowCancel: async () => calls.push(['windowCancel']),
  } };
}
test('authorized mobile actions use the existing store and overlay protocol', async () => {
  const { calls, services } = fixture();
  await dispatch({ type: 'pet.add', stickerId: 'shiba' }, services);
  await dispatch({ type: 'pet.update', petId: 'p1', patch: { scale: .2, flipped: true, passthrough: true } }, services);
  await dispatch({ type: 'settings', patch: { stickerMode: 'gravity', overlayVisible: false } }, services);
  await dispatch({ type: 'sticker.gesture', petId: 'p1', gesture: 'pet' }, services);
  await dispatch({ type: 'effect.play', kind: 'snow' }, services);
  await dispatch({ type: 'clear.all' }, services);
  assert.deepEqual(calls.map(x => x[0]), ['add', 'update', 'settings', 'overlay', 'overlay', 'overlay', 'overlay', 'overlay', 'windowCancel']);
  assert.deepEqual(calls[3][1], { type: 'sticker.gesture', petId: 'p1', gesture: 'pet' });
  // clear.all stops remote-controllable playables but never runs the system-wide panic clear.
  assert.deepEqual(calls.slice(5, 8).map(x => x[1].type), ['effect.stop', 'prank.stop', 'distort.stop']);
});
test('pet.clear removes every desktop sticker through the existing store action', async () => {
  const { calls, services } = fixture();
  await dispatch({ type: 'pet.clear' }, services);
  assert.deepEqual(calls, [['clear']]);
});
test('expanded playables, options and window permission are enforced', async () => {
  const { calls, services } = fixture();
  await dispatch({ type: 'effect.play', kind: 'fireworks', options: { count: 999, intensity: 2 } }, services);
  await dispatch({ type: 'prank.start', kind: 'goldfish', options: { count: 5 } }, services);
  await dispatch({ type: 'distort.play', kind: 'wave' }, services);
  await dispatch({ type: 'distort.stop' }, services);
  await dispatch({ type: 'combo.play', kind: 'missile-strike' }, services);
  await dispatch({ type: 'window.fx', kind: 'shake', target: 'all', options: { durationMs: 900, intensity: .6 } }, services);
  await dispatch({ type: 'domain.stop', domain: 'disturb' }, services);
  assert.deepEqual(calls[0][1].options, { count: 200, intensity: 1 });
  assert.deepEqual(calls[1][1], { type: 'prank.start', kind: 'goldfish', options: { count: 5 } });
  assert.deepEqual(calls[2][1], { type: 'distort.play', kind: 'wave', options: undefined });
  assert.deepEqual(calls[3][1], { type: 'distort.stop' });
  assert.deepEqual(calls[4][1], { type: 'combo.play', kind: 'missile-strike', options: undefined });
  assert.deepEqual(calls[5][1], { kind: 'shake', target: 'all', durationMs: 900, intensity: .6 });
  assert.deepEqual(calls[6], ['overlay', { type: 'distort.stop' }]);
  assert.deepEqual(calls[7], ['windowCancel']);
});
test('rejects arbitrary capabilities, missing stickers and out-of-range changes without mutation', async () => {
  for (const command of [null, { type: 'invoke', command: 'quit_app' }, { type: 'pet.add', stickerId: 'missing' },
    { type: 'pet.remove', petId: 'missing' }, { type: 'pet.update', petId: 'p1', patch: { scale: .19 } },
    { type: 'pet.update', petId: 'p1', patch: { scale: Infinity } }, { type: 'pet.update', petId: 'p1', patch: { scale: 1, stickerId: 'x' } },
    { type: 'pet.update', petId: 'p1', patch: { scale: 2.51 } }, { type: 'settings', patch: { monitorIndex: 0 } },
    { type: 'settings', patch: { stickerMode: 'exec' } }, { type: 'settings', patch: [] },
    { type: 'sticker.gesture', petId: 'p1', gesture: 'unknown' }, { type: 'effect.play', kind: 'unknown-effect' },
    { type: 'prank.start', kind: 'unknown-prank' }, { type: 'distort.play', kind: 'unknown-distort' },
    { type: 'window.fx', kind: 'unknown-window' }, { type: 'domain.stop', domain: 'unknown' }]) {
    const { calls, services } = fixture(); await assert.rejects(dispatch(command, services)); assert.deepEqual(calls, [], JSON.stringify(command));
  }
});
test('overlay failures reach the caller instead of acknowledging false success', async () => {
  const { services } = fixture(); services.overlay = async () => { throw new Error('overlay unavailable'); };
  await assert.rejects(dispatch({ type: 'effect.play', kind: 'snow' }, services), /overlay unavailable/);
});
