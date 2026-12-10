#!/usr/bin/env node
// Development helper: applies the extension's look by hand, without installing the extension.
// Usage: node apply.js            add or refresh the look in every installed Claude Code version
//        node apply.js --remove   take it out again
'use strict';

const os = require('os');
const path = require('path');
const { findClaudeWebviews, patchWebview } = require('./extension/lib/patcher');

/* VS Code only (local and remote server); other editors that carry Claude Code are left alone */
const ROOTS = ['.vscode-server', '.vscode'].map(name => path.join(os.homedir(), name, 'extensions'));

const remove = process.argv.includes('--remove');
let changed = 0;

for (const webview of findClaudeWebviews(ROOTS)) {
  const result = patchWebview(webview, { remove });
  result.warnings.forEach(line => console.warn(`warning: ${line}`));
  if (result.changed) {
    changed++;
    console.log(`${remove ? 'removed from' : 'applied to'} ${webview}`);
  }
}

console.log(changed > 0 ? 'Reload the VS Code window (Developer: Reload Window) to see it.' : 'Nothing to change.');
