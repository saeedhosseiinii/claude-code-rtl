# RTL for Claude Code

**Right-to-left support for the Claude Code chat panel in VS Code.** Persian (Farsi), Arabic, Hebrew, Urdu and every other RTL language read the way they should: each paragraph, list and table gets its own direction, so mixed RTL and English replies stay readable.

| Dark | Light |
| --- | --- |
| ![Claude Code panel with RTL replies, dark theme](images/screenshot-dark.png) | ![Claude Code panel with RTL replies, light theme](images/screenshot-light.png) |

## Features

- **Per-paragraph direction.** Every paragraph, list item, heading, quote and table picks its own direction from its words, not from its first letter. A Persian sentence that starts with `uptime:` or `Redis` still reads right to left, and an English paragraph in the same reply stays left to right.
- **Lists and tables on the correct side.** RTL lists put their bullets and numbers on the right. RTL tables sit on the right, and their cells follow the table's direction.
- **Native digits in numbered lists.** Persian and Urdu lists count ۱ ۲ ۳, Arabic lists count ١ ٢ ٣, and Hebrew and English lists count 1 2 3.
- **Your messages too.** Your own messages in the chat get the same treatment.
- **RTL-friendly typography.** Vazirmatn for Arabic-script text, Inter for Latin, JetBrains Mono for code, with a clean article layout in light and dark themes.
- **Mermaid diagrams and SVG previews.** ` ```mermaid ` and ` ```svg ` blocks are drawn under their code. Flowcharts with RTL labels flow right to left, and the **Code** button shows the source again. SVGs are sanitized before they are shown.
- **Nicer copy button** on code blocks.
- **Offline and private.** No network requests, no telemetry. Mermaid and the fonts ship inside the extension.

## Supported languages

Any language written in a right-to-left script, including:

- **Arabic script:** Arabic, Persian (Farsi), Dari, Urdu, Pashto, Sindhi, Kurdish (Sorani), Uyghur, Balochi, Kashmiri, Punjabi (Shahmukhi), Saraiki, South Azerbaijani, Malay (Jawi)
- **Hebrew script:** Hebrew, Yiddish, Ladino
- **Other RTL scripts:** Dhivehi (Thaana), Syriac and Aramaic, N'Ko, Adlam (Fulani), Hanifi Rohingya, Mandaic, Samaritan

English and other left-to-right languages keep working as before, even inside the same reply.

## Usage

1. Install the extension. The official **Claude Code** extension must already be installed.
2. When the notification says the RTL look was applied, click **Reload Window**.

After each Claude Code update, the extension applies the look again and asks for one more reload.

It works in local windows and in remote ones (WSL, SSH, Dev Containers). In a remote window it is installed next to Claude Code, on the remote side.

## Commands and settings

| Command or setting | What it does |
| --- | --- |
| `RTL for Claude Code: Apply the RTL look to the Claude panel` | Turns the look on. |
| `RTL for Claude Code: Remove the RTL look from the Claude panel` | Turns it off and gives Claude Code its original files back. |
| `claudeCodeRtl.enabled` | The same switch as a setting (default `true`). |

**To remove the look, use the Remove command or uninstall the extension.** Only *disabling* the extension leaves the look in place, because VS Code does not tell a disabled extension to clean up.

## How it works

Claude Code's chat panel is a webview that other extensions cannot style. This extension appends a small stylesheet and script to the panel's files inside the installed Claude Code extension, between `rtl-look:start` and `rtl-look:end` markers, and removes exactly that block when it is turned off or uninstalled. Claude Code itself is not modified otherwise.

A new Claude Code version can change the panel's structure. If that happens, the look may be off until this extension is updated, but Claude Code keeps working normally.

## Notes

- This is an independent community extension. It is not made or endorsed by Anthropic. "Claude" and "Claude Code" are trademarks of Anthropic.
- Bundled third-party files: Vazirmatn, Inter and JetBrains Mono fonts (SIL Open Font License) and mermaid (MIT). Their licenses are in the `licenses` folder.
