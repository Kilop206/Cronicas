import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('../web/node_modules/typescript');
const root = path.resolve(import.meta.dirname, '../web/src/app');

export function load(file) {
  if (file.endsWith('.json')) return { default: JSON.parse(fs.readFileSync(path.join(root, file), 'utf8')) };
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, structuredClone, require: name => {
    assert.ok(name.startsWith('.'));
    const target = path.normalize(path.join(path.dirname(file), name));
    assert.ok(path.resolve(root, target).startsWith(root + path.sep));
    return load(target.endsWith('.json') ? target : target + '.ts');
  } }, { filename: file });
  return exports;
}
