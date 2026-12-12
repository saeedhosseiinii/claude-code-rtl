'use strict';

/**
 * Adds or removes the RTL for Claude Code look in a Claude Code extension's webview folder.
 * Each block sits between markers and is replaced whole, so running it again is safe.
 * Writes go to a temporary file that is then renamed over the original, under a lock shared by all windows,
 * so a window never reads (or patches) a half-written file.
 */

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const START = '/* rtl-look:start */';
const END = '/* rtl-look:end */';
const OWN_FILE = /^rtl-look-/;
const ASSETS = path.join(__dirname, '..', 'assets');
/**
 * Claude Code's CSS-module class names carry a hash that may change in any release.
 * The look is written against these reference names; each group is looked up again in the
 * installed index.js (by the code that uses it) and the current names are swapped in.
 */
const CLASS_GROUPS = [
  { anchor: /className:([\w$]+)\.root,"data-may-hold-math"/, names: ['root_-a7MRw', 'codeBlockWrapper_-a7MRw', 'copyButton_-a7MRw'] },
  { anchor: /className:([\w$]+)\.userMessage\b/, names: ['userMessage_07S1Yg'] },
  { anchor: /className:([\w$]+)\.narrationSummary\b/, names: ['narrationSummary_o3SSrg'] },
];
const REQUIRED_CLASSES = ['root_-a7MRw', 'userMessage_07S1Yg'];
const LOCK_NAME = '.rtl-look.lock';
const STALE_LOCK_MS = 60 * 1000;

/** file path -> "size:mtime" seen right after this process left it in the wanted state */
const settled = new Map();
/** index.js path -> {stamp, renames} of the last look-up; warnings are reported only when it runs */
const discovered = new Map();

/** @returns {string[]} folders that may hold VS Code extensions */
function extensionRoots() {
  const home = os.homedir();
  const roots = ['.vscode-server', '.vscode', '.vscode-insiders', '.vscode-server-insiders', '.vscode-oss', '.cursor', '.cursor-server', '.windsurf']
    .map(name => path.join(home, name, 'extensions'));
  if (process.env.VSCODE_EXTENSIONS) {
    roots.unshift(process.env.VSCODE_EXTENSIONS);
  }

  return roots;
}

/** @returns {string[]} every installed Claude Code webview folder under the given extension roots */
function findClaudeWebviews(roots = extensionRoots()) {
  const found = [];

  for (const root of roots) {
    let entries = [];
    try {
      entries = fs.readdirSync(root);
    } catch {
      continue;
    }
    for (const entry of entries) {
      const webview = path.join(root, entry, 'webview');
      if (/^anthropic\.claude-code-/i.test(entry) && fs.existsSync(path.join(webview, 'index.js'))) {
        found.push(webview);
      }
    }
  }

  return found;
}

function withoutBlock(text) {
  const start = text.indexOf(START);
  if (start < 0) {
    return text;
  }
  const end = text.indexOf(END, start);
  const before = text.slice(0, start).replace(/\n;?$/, '');
  const after = end < 0 ? '' : text.slice(end + END.length).replace(/^\n/, '');

  return before + after;
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** @returns {string[]} every distinct "key_HASH" value that index.js assigns to the key */
function classValues(js, key, mapVariable) {
  const owner = mapVariable ? `(?:^|[^\\w$])${escapeRegExp(mapVariable)}=\\{[^{}]*?` : '';
  const pattern = new RegExp(`${owner}\\b${key}:"(${key}_[\\w-]+)"`, 'g');

  return [...new Set([...js.matchAll(pattern)].map(match => match[1]))];
}

/**
 * @param {string} js  index.js without our block
 * @returns {{renames: Map<string, string>, warnings: string[]}} reference class name -> current one
 */
function discoverClasses(js) {
  const renames = new Map();
  const warnings = [];

  for (const group of CLASS_GROUPS) {
    const mapVariable = (js.match(group.anchor) || [])[1];
    for (const name of group.names) {
      const key = name.slice(0, name.indexOf('_'));
      let values = mapVariable ? classValues(js, key, mapVariable) : [];
      if (values.length !== 1 && js.includes(`"${name}"`)) {
        continue;
      }
      if (values.length !== 1) {
        values = classValues(js, key);
      }
      if (values.length !== 1) {
        warnings.push(`no single current name for ${name} (found ${values.length}); that part of the look may not show`);
      } else if (values[0] !== name) {
        renames.set(name, values[0]);
      }
    }
  }

  return { renames, warnings };
}

function discoverFor(file) {
  const fileStamp = stamp(file);
  const cached = discovered.get(file);
  if (cached && cached.stamp === fileStamp) {
    return { renames: cached.renames, warnings: [] };
  }
  const found = fs.existsSync(file)
    ? discoverClasses(withoutBlock(fs.readFileSync(file, 'utf8')))
    : { renames: new Map(), warnings: [] };
  const entry = { stamp: fileStamp, ...found };
  discovered.set(file, entry);

  return entry;
}

function renameClasses(text, renames) {
  let result = text;
  for (const [from, to] of renames) {
    result = result.split(from).join(to);
  }

  return result;
}

function digest(text) {
  return crypto.createHash('sha1').update(text).digest('hex');
}

function readAsset(name) {
  return fs.readFileSync(path.join(ASSETS, name), 'utf8').trim();
}

function stamp(file) {
  try {
    const stat = fs.statSync(file);

    return `${stat.size}:${stat.mtimeMs}`;
  } catch {
    return '';
  }
}

function writeAtomic(file, data) {
  const temporary = `${file}.rtl-look-${process.pid}-${Date.now()}`;
  try {
    fs.writeFileSync(temporary, data);
    fs.renameSync(temporary, file);
  } catch (error) {
    fs.rmSync(temporary, { force: true });
    throw error;
  }
}

function withLock(webview, work) {
  const lock = path.join(webview, LOCK_NAME);
  let fd;
  try {
    fd = fs.openSync(lock, 'wx');
  } catch (error) {
    if (error.code !== 'EEXIST') {
      throw error;
    }
    let age = 0;
    try {
      age = Date.now() - fs.statSync(lock).mtimeMs;
    } catch {
      age = Infinity;
    }
    if (age < STALE_LOCK_MS) {
      return null;
    }
    fs.rmSync(lock, { force: true });
    try {
      fd = fs.openSync(lock, 'wx');
    } catch {
      return null;
    }
  }
  try {
    return work();
  } finally {
    fs.closeSync(fd);
    fs.rmSync(lock, { force: true });
  }
}

function syncText(file, block, warnings, requiredClasses) {
  if (!fs.existsSync(file)) {
    return false;
  }
  const blockDigest = digest(block);
  const wantedStamp = `${blockDigest}|${stamp(file)}`;
  if (settled.get(file) === wantedStamp) {
    return false;
  }
  const current = fs.readFileSync(file, 'utf8');
  const original = withoutBlock(current);
  if (block && file.endsWith('.css')) {
    const missing = requiredClasses.filter(name => !original.includes(name));
    if (missing.length > 0) {
      warnings.push(`${file}: no ${missing.join(', ')}; this Claude Code version may not match the look`);
    }
  }
  const next = original + block;
  const changed = next !== current;
  if (changed) {
    writeAtomic(file, next);
  }
  settled.set(file, `${blockDigest}|${stamp(file)}`);

  return changed;
}

function syncFile(from, to, remove) {
  if (remove) {
    if (!fs.existsSync(to)) {
      return false;
    }
    fs.rmSync(to, { force: true });
    settled.delete(to);

    return true;
  }
  const fromSize = fs.statSync(from).size;
  if (settled.get(to) === stamp(to) && fs.existsSync(to) && fs.statSync(to).size === fromSize) {
    return false;
  }
  const wanted = fs.readFileSync(from);
  if (fs.existsSync(to) && fs.readFileSync(to).equals(wanted)) {
    settled.set(to, stamp(to));
    return false;
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  writeAtomic(to, wanted);
  settled.set(to, stamp(to));

  return true;
}

/**
 * @param {string} webview  a Claude Code extension's webview folder
 * @param {{remove?: boolean}} [options]
 * @returns {{changed: boolean, busy: boolean, warnings: string[]}}
 */
function patchWebview(webview, options = {}) {
  const remove = options.remove === true;
  const warnings = [];

  const result = withLock(webview, () => {
    let changed = false;
    /* assets first, so index.js never refers to a font or library that is not there yet */
    if (!remove) {
      changed = syncAssets(webview, false) || changed;
    }
    const indexJs = path.join(webview, 'index.js');
    const { renames, warnings: classWarnings } = remove ? { renames: new Map(), warnings: [] } : discoverFor(indexJs);
    warnings.push(...classWarnings.map(text => `${indexJs}: ${text}`));
    const required = REQUIRED_CLASSES.map(name => renames.get(name) || name);
    const css = remove ? '' : renameClasses(`\n${START}\n${readAsset('look.css')}\n${END}\n`, renames);
    const js = remove ? '' : renameClasses(`\n;${START}\n${readAsset('panel.js')}\n${END}\n`, renames);
    changed = syncText(path.join(webview, 'index.css'), css, warnings, required) || changed;
    changed = syncText(path.join(webview, 'newLook.css'), css, warnings, required) || changed;
    changed = syncText(indexJs, js, warnings, required) || changed;
    if (discovered.has(indexJs)) {
      /* our own block does not change what the look-up reads */
      discovered.get(indexJs).stamp = stamp(indexJs);
    }
    if (remove) {
      changed = syncAssets(webview, true) || changed;
    }

    return changed;
  });

  return { changed: result === true, busy: result === null, warnings };
}

function syncAssets(webview, remove) {
  let changed = syncFile(path.join(ASSETS, 'rtl-look-mermaid.min.js'), path.join(webview, 'rtl-look-mermaid.min.js'), remove);
  for (const name of fs.readdirSync(path.join(ASSETS, 'fonts'))) {
    if (OWN_FILE.test(name)) {
      changed = syncFile(path.join(ASSETS, 'fonts', name), path.join(webview, 'fonts', name), remove) || changed;
    }
  }

  return changed;
}

module.exports = { findClaudeWebviews, patchWebview, extensionRoots, discoverClasses };
