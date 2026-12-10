#!/usr/bin/env python3
"""Packs extension/ into dist/<name>-<version>.vsix with the official vsce (npm install once in this folder)."""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'extension')
pkg = json.load(open(os.path.join(SRC, 'package.json'), encoding='utf-8'))
out_dir = os.path.join(HERE, 'dist')
os.makedirs(out_dir, exist_ok=True)
out = os.path.join(out_dir, f"{pkg['name']}-{pkg['version']}.vsix")

args = [os.path.join(HERE, 'node_modules', '.bin', 'vsce'), 'package', '--no-dependencies', '--out', out]
repo = (pkg.get('repository') or {}).get('url', '').removesuffix('.git')
if repo:
    # the extension lives in extension/ of the repository: point README links and images there
    args += ['--baseContentUrl', f'{repo}/blob/HEAD/extension', '--baseImagesUrl', f'{repo}/raw/HEAD/extension']
else:
    args += ['--allow-missing-repository', '--no-rewrite-relative-links']
sys.exit(subprocess.call(args, cwd=SRC))
