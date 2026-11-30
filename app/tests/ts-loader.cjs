const path = require('node:path'); const fs = require('node:fs'); const Module = require('node:module'); const ts = require('typescript');
const cache = new Map();
function loadTs(file) {
  const absolute = path.resolve(__dirname, file); if (cache.has(absolute)) return cache.get(absolute).exports;
  const mod = new Module(absolute, module); mod.filename = absolute; mod.paths = Module._nodeModulePaths(path.dirname(absolute)); cache.set(absolute, mod);
  const original = mod.require.bind(mod);
  mod.require = request => {
    const source = path.resolve(path.dirname(absolute), request + '.ts');
    return request.startsWith('.') && fs.existsSync(source) ? loadTs(source) : original(request);
  };
  mod._compile(ts.transpileModule(fs.readFileSync(absolute, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, absolute);
  return mod.exports;
}
module.exports = { loadTs };
