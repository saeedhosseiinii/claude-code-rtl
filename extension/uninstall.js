'use strict';

/* Run by VS Code (vscode:uninstall) after the extension is uninstalled: give Claude Code its own files back. */
const fs = require('fs');
const path = require('path');
const { findClaudeWebviews, patchWebview } = require('./lib/patcher');

/** Another installed copy of this extension (for example under an older name) keeps the look: leave it. */
function anotherCopyInstalled() {
  const own = require('./package.json');
  const ownId = `${own.publisher}.${own.name}`.toLowerCase();
  const dir = path.dirname(__dirname);
  try {
    const installed = JSON.parse(fs.readFileSync(path.join(dir, 'extensions.json'), 'utf8'));
    return installed.some(entry => {
      const id = String(entry && entry.identifier && entry.identifier.id || '').toLowerCase();
      const folder = path.join(dir, String(entry && entry.relativeLocation || ''));
      return id && id !== ownId && folder !== __dirname
        && fs.existsSync(path.join(folder, 'lib', 'patcher.js'))
        && fs.existsSync(path.join(folder, 'assets', 'look.css'));
    });
  } catch {
    return false;
  }
}

if (!anotherCopyInstalled()) {
  let recorded = [];
  try {
    recorded = JSON.parse(fs.readFileSync(path.join(__dirname, 'patched-webviews.json'), 'utf8'));
  } catch {
    recorded = [];
  }

  for (const webview of new Set([...recorded, ...findClaudeWebviews()])) {
    if (!fs.existsSync(webview)) {
      continue;
    }
    try {
      patchWebview(webview, { remove: true });
    } catch (error) {
      console.error(`claude-code-rtl: could not clean ${webview}: ${error && error.message}`);
    }
  }
}
