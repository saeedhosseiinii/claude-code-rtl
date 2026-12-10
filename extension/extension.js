'use strict';

const fs = require('fs');
const path = require('path');
const vscode = require('vscode');
const { findClaudeWebviews, patchWebview } = require('./lib/patcher');

const CLAUDE_ID = 'anthropic.claude-code';
const TITLE = 'RTL for Claude Code';
const SECTION = 'claudeCodeRtl';
const RECHECK_MS = 10 * 60 * 1000;
const BUSY_RETRY_MS = 5000;
/** where uninstall.js finds the folders this extension patched, including ones outside the usual places */
const RECORD = path.join(__dirname, 'patched-webviews.json');

/** @type {vscode.OutputChannel} */
let output;
const shownErrors = new Set();
let retryTimer;
/** one automatic reload prompt per window: if something else keeps rewriting the files, it must not nag */
let reloadPrompted = false;

function isEnabled() {
  return vscode.workspace.getConfiguration(SECTION).get('enabled', true);
}

/** After an update the old version keeps running until the window reloads: it must not write its older look back. */
function isSuperseded() {
  const own = require('./package.json');
  const parts = version => version.split('.').map(Number);
  const newer = (a, b) => {
    const x = parts(a);
    const y = parts(b);
    for (let i = 0; i < 3; i++) {
      if ((x[i] || 0) !== (y[i] || 0)) {
        return (x[i] || 0) > (y[i] || 0);
      }
    }
    return false;
  };
  const prefix = `${own.publisher}.${own.name}-`.toLowerCase();
  try {
    return fs.readdirSync(path.dirname(__dirname)).some(entry => {
      const lower = entry.toLowerCase();
      return lower.startsWith(prefix) && newer(entry.slice(prefix.length), own.version)
        && fs.existsSync(path.join(path.dirname(__dirname), entry, 'package.json'));
    });
  } catch {
    return false;
  }
}

/** The webview folders to patch: every installed Claude Code version next to the active one. */
function targets() {
  const claude = vscode.extensions.getExtension(CLAUDE_ID);
  if (!claude) {
    return { active: undefined, all: findClaudeWebviews() };
  }
  const active = path.join(claude.extensionPath, 'webview');
  const all = findClaudeWebviews([path.dirname(claude.extensionPath)]);

  return { active, all: all.includes(active) ? all : [active, ...all] };
}

function record(webviews) {
  try {
    let known = [];
    try {
      known = JSON.parse(fs.readFileSync(RECORD, 'utf8'));
    } catch {
      known = [];
    }
    const next = [...new Set([...known, ...webviews])];
    if (next.length !== known.length) {
      fs.writeFileSync(RECORD, JSON.stringify(next, null, 2));
    }
  } catch (error) {
    output.appendLine(`could not record patched folders: ${error && error.message}`);
  }
}

/**
 * @param {{announce?: boolean}} options  announce: say what happened even when nothing changed
 * @returns {Promise<void>}
 */
async function sync(options = {}) {
  if (isSuperseded()) {
    output.appendLine('a newer version of this extension is installed; leaving the files to it');
    return;
  }
  const remove = !isEnabled();
  const { active, all } = targets();
  let activeChanged = false;
  let busy = false;

  if (!remove) {
    record(all);
  }
  for (const webview of all) {
    try {
      const result = patchWebview(webview, { remove });
      result.warnings.forEach(line => output.appendLine(`warning: ${line}`));
      busy = busy || result.busy;
      if (result.changed) {
        output.appendLine(`${remove ? 'removed from' : 'applied to'} ${webview}`);
      }
      activeChanged = activeChanged || (result.changed && webview === active);
    } catch (error) {
      const message = `${webview}: ${error && error.message}`;
      output.appendLine(`failed on ${message}`);
      if (webview === active && !shownErrors.has(message)) {
        shownErrors.add(message);
        vscode.window.showErrorMessage(`${TITLE}: ${error && error.message}`);
      }
    }
  }
  /* another window is writing the same files: look again shortly */
  if (busy) {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => sync(options), BUSY_RETRY_MS);
    return;
  }

  if (!active) {
    if (options.announce) {
      vscode.window.showWarningMessage(`${TITLE}: the Claude Code extension was not found.`);
    }
    return;
  }
  if (options.announce || (activeChanged && !reloadPrompted)) {
    reloadPrompted = true;
    const reload = 'Reload Window';
    const message = remove
      ? 'The RTL look was removed from the Claude panel.'
      : 'The RTL look was applied to the Claude panel.';
    const pick = await vscode.window.showInformationMessage(`${TITLE}: ${message} Reload the window to see it.`, reload);
    if (pick === reload) {
      await vscode.commands.executeCommand('workbench.action.reloadWindow');
    }
  }
}

async function setEnabled(value) {
  if (isEnabled() === value) {
    await sync({ announce: true });
    return;
  }
  await vscode.workspace.getConfiguration(SECTION).update('enabled', value, vscode.ConfigurationTarget.Global);
}

/** @param {vscode.ExtensionContext} context */
function activate(context) {
  output = vscode.window.createOutputChannel(TITLE);
  let timer;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(() => sync(), 3000);
  };

  context.subscriptions.push(
    output,
    vscode.commands.registerCommand(`${SECTION}.apply`, () => setEnabled(true)),
    vscode.commands.registerCommand(`${SECTION}.remove`, () => setEnabled(false)),
    vscode.workspace.onDidChangeConfiguration(event => {
      if (event.affectsConfiguration(`${SECTION}.enabled`)) {
        sync({ announce: true });
      }
    }),
    /* a Claude Code update lands in a new folder: patch it before the window is reloaded into it */
    vscode.extensions.onDidChange(later),
    { dispose: () => { clearTimeout(timer); clearTimeout(retryTimer); } },
  );

  const interval = setInterval(() => sync(), RECHECK_MS);
  context.subscriptions.push({ dispose: () => clearInterval(interval) });

  sync();
}

function deactivate() {}

module.exports = { activate, deactivate };
