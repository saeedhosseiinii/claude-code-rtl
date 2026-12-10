# RTL for Claude Code

Right-to-left support for the Claude Code chat panel in VS Code: Persian (Farsi), Arabic, Hebrew, Urdu and every other RTL language. Each paragraph, list and table gets its own direction, so mixed RTL and English replies stay readable.

| Dark | Light |
| --- | --- |
| ![dark theme](extension/images/screenshot-dark.png) | ![light theme](extension/images/screenshot-light.png) |

**Install:** [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=saeedhosseini.claude-code-persian-arabic-rtl), or search for *RTL for Claude Code* in the Extensions view.

The extension itself, its full description and its license are in [`extension/`](extension/README.md).

## Development

| Path | What it is |
| --- | --- |
| `extension/` | The VS Code extension (what the VSIX contains) |
| `extension/lib/patcher.js` | Adds or removes the look in a Claude Code webview folder |
| `extension/assets/` | `look.css`, `panel.js`, bundled mermaid and fonts |
| `apply.js` | Applies the look to the local VS Code installs without the extension (`node apply.js`, `node apply.js --remove`) |
| `build.py` | Builds `dist/claude-code-rtl-<version>.vsix` with the official `vsce` |
| `art/` | Icon source |

```bash
npm install          # once: installs vsce
python3 build.py     # builds dist/claude-code-rtl-<version>.vsix
```

This is an independent community project, not made or endorsed by Anthropic.
