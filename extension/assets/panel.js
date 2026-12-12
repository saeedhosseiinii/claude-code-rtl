/* RTL for Claude Code: per-paragraph direction, mermaid diagrams and SVG pictures for the Claude Code panel.
   Appended to webview/index.js (an ES module) by the patcher, so import.meta.url points at the webview folder. */
(function rtlLookPanel(moduleUrl) {
  if (typeof document === 'undefined' || window.__rtlLookPanel) {
    return;
  }
  window.__rtlLookPanel = true;

  var BLOCKS = '.root_-a7MRw :is(p,li,ul,ol,table,h1,h2,h3,h4,h5,h6,blockquote),.userMessage_07S1Yg,.narrationSummary_o3SSrg';
  var CODE = '.root_-a7MRw code.language-mermaid,.root_-a7MRw code.language-svg';
  var SKIP = { CODE: 1, PRE: 1, KBD: 1, UL: 1, OL: 1, TABLE: 1, svg: 1, SVG: 1 };
  var OURS = 'data-rtl-look';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var XLINK_NS = 'http://www.w3.org/1999/xlink';
  var XML_NS = 'http://www.w3.org/XML/1998/namespace';

  /* ---------- direction: a line is rtl when its RTL words are at least a third of its Latin ones ---------- */
  /* Hebrew, Arabic (Persian, Urdu, Pashto, Kurdish, Sindhi, Uyghur), Syriac, Thaana, N'Ko, Samaritan, Mandaic,
     their presentation forms, and the RTL scripts outside the BMP (Adlam, Hanifi Rohingya, ...) */
  var RTL_RE = /[\u0591-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;
  /* small words that make a mostly-Latin line still read as RTL ("... را restart کنید") */
  var GLUE = {};
  [
    'و از در به را که با برای روی این آن است نیست هست شد شده بود یا تا اگر هم کن کنید می‌شود می‌کند نشده باید',
    'في من على إلى عن هذا هذه التي الذي أن إن لا ما هو هي كان مع أو ثم قد',
    'کا کی کے ہے ہیں میں سے کو نے اور یہ وہ',
    'של את על זה זו הוא היא לא עם או גם כי אם יש אין',
  ].join(' ').split(' ').forEach(function (w) { GLUE[w] = true; });
  var FLOW_SPLIT = /(?:\s*[→⇒⟶➜➔]\s*|\s+(?:->|=>)\s+)/;

  function hasRTL(s) {
    return RTL_RE.test(s);
  }

  function textDir(s) {
    var rtl = 0;
    var ltr = 0;
    var glue = false;
    var flow = s.split(FLOW_SPLIT);

    if (flow.length > 1 && !hasRTL(s) && flow.every(function (part) { return part.trim().split(/\s+/).length <= 4; })) {
      return '';
    }
    if (hasRTL(s) && s.indexOf('←') >= 0) {
      return 'rtl';
    }
    s.replace(/https?:\/\/\S+/g, ' ').split(/\s+/).forEach(function (w) {
      if (hasRTL(w)) {
        rtl++;
        if (GLUE[w.replace(/[^\u0591-\u08FF\u200C]/g, '')]) {
          glue = true;
        }
      } else if (/[A-Za-z]/.test(w)) {
        ltr++;
      }
    });
    if (!rtl && !ltr) {
      return '';
    }

    return glue || rtl * 3 >= ltr ? 'rtl' : 'ltr';
  }

  /* The block's own words: code, nested lists, math and our own figures do not vote. */
  function ownText(el) {
    var out = '';
    for (var node = el.firstChild; node; node = node.nextSibling) {
      if (node.nodeType === 3) {
        out += node.nodeValue;
      } else if (node.nodeType === 1 && !SKIP[node.nodeName] && !node.hasAttribute(OURS)
        && !(node.classList && node.classList.contains('katex'))) {
        out += ' ' + ownText(node) + ' ';
      }
    }

    return out;
  }

  /* numbered lists count in the digits their script uses */
  var DIGITS = 'data-rtl-look-digits';
  function digitsFor(s) {
    var hebrew = (s.match(/[\u0591-\u05FF\uFB1D-\uFB4F]/g) || []).length;
    var arabic = (s.match(/[\u0600-\u08FF\uFB50-\uFDFF\uFE70-\uFEFC]/g) || []).length;
    if (!arabic || hebrew > arabic) {
      return 'decimal';
    }

    /* Persian and Urdu letters (پ چ ژ گ ک ی ہ ے ٹ ڈ ڑ) mean Extended Arabic-Indic digits */
    return /[\u067E\u0686\u0698\u06AF\u06A9\u06CC\u06C1\u06D2\u0679\u0688\u0691]/.test(s) ? 'persian' : 'arabic-indic';
  }

  function markDirection(el) {
    if (el.nodeName === 'OL' && el.hasAttribute('start')) {
      var start = parseInt(el.getAttribute('start'), 10);
      el.style.counterReset = isNaN(start) ? '' : 'dcol ' + (start - 1);
    }
    var text = ownText(el);
    var dir = textDir(text);
    if (el.nodeName === 'OL') {
      var digits = dir === 'rtl' ? digitsFor(text) : 'decimal';
      if (el.getAttribute(DIGITS) !== digits) {
        el.setAttribute(DIGITS, digits);
      }
    }
    if (dir) {
      if (el.getAttribute('dir') !== dir) {
        el.setAttribute('dir', dir);
      }
    } else if (el.hasAttribute('dir')) {
      el.removeAttribute('dir');
    }
  }

  /* ---------- theme ---------- */
  function isDark() {
    var list = document.body.classList;

    return list.contains('vscode-dark') || (list.contains('vscode-high-contrast') && !list.contains('vscode-high-contrast-light'));
  }

  /* ---------- mermaid: loaded once, on the first diagram, with the page's own script nonce ---------- */
  var mermaidLoading = null;
  var mermaidTheme = null;
  var mermaidQueue = Promise.resolve();
  var renderCount = 0;

  function loadMermaid() {
    if (window.mermaid) {
      return Promise.resolve(window.mermaid);
    }
    if (!mermaidLoading) {
      mermaidLoading = new Promise(function (resolve, reject) {
        var host = document.querySelector('script[nonce]');
        var script = document.createElement('script');
        script.nonce = host ? host.nonce : '';
        script.src = new URL('rtl-look-mermaid.min.js', moduleUrl).href;
        script.onload = function () { window.mermaid ? resolve(window.mermaid) : reject(new Error('mermaid missing')); };
        script.onerror = function () { reject(new Error('mermaid did not load')); };
        document.head.appendChild(script);
      });
      mermaidLoading.catch(function () { mermaidLoading = null; });
    }

    return mermaidLoading;
  }

  function mix(a, b, t) {
    var x = parseInt(a.slice(1), 16);
    var y = parseInt(b.slice(1), 16);
    var out = '#';
    [16, 8, 0].forEach(function (s) {
      var c = Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
      out += (c < 16 ? '0' : '') + c.toString(16);
    });

    return out;
  }

  /* The panel's own colours and spacing; a diagram cannot change the theme or CSS. */
  function mermaidOptions(dark) {
    var accent = '#6d5efc';
    var bg = dark ? '#282a36' : '#ffffff';
    var ink = dark ? '#f8f8f2' : '#222222';
    var node = dark ? '#21222c' : '#ffffff';
    var edge = dark ? '#44475a' : '#d9dce3';
    var cluster = mix(bg, accent, dark ? 0.10 : 0.08);
    var font = '"DC Vazirmatn","Vazirmatn","DC Inter",Tahoma,sans-serif';

    return {
      startOnLoad: false,
      securityLevel: 'strict',
      secure: ['secure', 'securityLevel', 'startOnLoad', 'maxTextSize', 'suppressErrorRendering', 'maxEdges',
        'theme', 'themeCSS', 'themeVariables', 'fontFamily', 'htmlLabels', 'darkMode'],
      suppressErrorRendering: true,
      theme: 'base',
      darkMode: dark,
      fontFamily: font,
      themeVariables: {
        darkMode: dark, fontFamily: font, fontSize: '15px', background: bg,
        primaryColor: node, mainBkg: node, primaryBorderColor: edge, nodeBorder: edge, primaryTextColor: ink,
        secondaryColor: dark ? '#44475a' : '#eeeef1', tertiaryColor: cluster,
        clusterBkg: cluster, clusterBorder: accent, titleColor: ink,
        textColor: ink, lineColor: accent,
        edgeLabelBackground: bg, labelBackground: 'transparent', edgeLabelColor: ink,
      },
      flowchart: { useMaxWidth: false, wrappingWidth: 380, padding: 16, nodeSpacing: 40, rankSpacing: 46, subGraphTitleMargin: { top: 6, bottom: 6 } },
    };
  }

  /* Each line of a label reads in its own direction. */
  function mermaidBidi(root) {
    root.querySelectorAll('foreignObject .nodeLabel, foreignObject .edgeLabel').forEach(function (label) {
      var host = label.querySelector('p') || label;
      var lines = [[]];
      Array.prototype.slice.call(host.childNodes).forEach(function (n) {
        if (n.nodeName === 'BR') {
          lines.push([]);
        } else {
          lines[lines.length - 1].push(n);
        }
      });
      lines.forEach(function (group) {
        var text = group.map(function (n) { return n.textContent; }).join('');
        if (!group.length || !text.trim()) {
          return;
        }
        var bdi = document.createElement('bdi');
        bdi.dir = hasRTL(text) ? 'rtl' : 'ltr';
        host.insertBefore(bdi, group[0]);
        group.forEach(function (n) { bdi.appendChild(n); });
      });
    });
  }

  /* A flowchart whose labels are Persian reads right to left: LR becomes RL (the code block itself is not changed). */
  function rightToLeftFlow(source) {
    var labels = [];
    source.replace(/"([^"]*)"|\[([^\]]*)\]|\{([^}]*)\}|\(([^)]*)\)|\|([^|]*)\|/g, function (all, a, b, c, d, e) {
      labels.push(a || b || c || d || e || '');
      return all;
    });
    if (textDir(labels.join(' ')) !== 'rtl') {
      return source;
    }

    return source
      .replace(/^(\s*(?:flowchart|graph)\s+)LR\b/m, '$1RL')
      .replace(/^(\s*direction\s+)LR\b/gm, '$1RL');
  }

  /* One diagram at a time: initialize() is global, so a theme switch mid-render cannot mix colours. */
  function drawMermaid(source, picture, dark) {
    var flowed = rightToLeftFlow(source);
    var startsRight = flowed !== source;
    source = flowed;
    var job = mermaidQueue.then(function () {
      return loadMermaid();
    }).then(function (mermaid) {
      if (mermaidTheme !== dark) {
        mermaid.initialize(mermaidOptions(dark));
        mermaidTheme = dark;
      }

      return mermaid.parse(source, { suppressErrors: true }).then(function (ok) {
        if (!ok) {
          return false;
        }

        /* measured inside the figure itself (laid out but invisible), so the reply's own type gives the drawn sizes */
        return mermaid.render('rtl-look-mermaid-' + (++renderCount), source, picture).then(function (result) {
          picture.innerHTML = result.svg;
          mermaidBidi(picture);
          /* a right-to-left flow wider than the panel scrolls from its first node, on the right */
          if (picture.parentElement) {
            picture.parentElement.toggleAttribute('data-rtl-look-flow', startsRight);
          }

          return true;
        });
      });
    });
    mermaidQueue = job.catch(function () {});

    return job;
  }

  /* ---------- svg: allow-listed tags and attributes; the cleaned tree is adopted, never re-parsed ---------- */
  var SVG_TAGS = { svg: 1, g: 1, defs: 1, symbol: 1, use: 1, rect: 1, circle: 1, ellipse: 1, line: 1, polyline: 1, polygon: 1, path: 1,
    text: 1, tspan: 1, textPath: 1, title: 1, desc: 1, linearGradient: 1, radialGradient: 1, stop: 1, marker: 1, clipPath: 1, mask: 1, pattern: 1, image: 1 };
  var MAX_DEPTH = 64;

  function cleanSvg(root, prefix) {
    (function clean(el, depth) {
      if (depth > MAX_DEPTH) {
        throw new Error('svg nested too deep');
      }
      Array.prototype.slice.call(el.children).forEach(function (child) {
        if (SVG_TAGS[child.localName] && child.namespaceURI === SVG_NS) {
          clean(child, depth + 1);
        } else {
          child.remove();
        }
      });
      Array.prototype.slice.call(el.attributes).forEach(function (a) {
        var name = a.localName.toLowerCase();
        var value = a.value;
        if (a.namespaceURI && a.namespaceURI !== XLINK_NS && a.namespaceURI !== XML_NS) {
          el.removeAttributeNode(a);
          return;
        }
        /* style and class could lift the picture out of its box (position:fixed) or restyle the panel */
        if (/^on/.test(name) || name === 'style' || name === 'class') {
          el.removeAttributeNode(a);
          return;
        }
        if (name === 'href') {
          if (value.charAt(0) === '#') {
            a.value = '#' + prefix + value.slice(1);
          } else if (!(el.localName === 'image' && /^data:image\/(png|jpe?g|gif|webp);/i.test(value))) {
            el.removeAttributeNode(a);
          }
          return;
        }
        if (name === 'id') {
          a.value = prefix + value;
          return;
        }
        if (/\\|image-set|url\(/i.test(value)) {
          if (/\\|image-set/i.test(value) || /url\(\s*['"]?(?!#)/i.test(value)) {
            el.removeAttributeNode(a);
          } else {
            a.value = value.replace(/url\(\s*(['"]?)#/g, 'url($1#' + prefix);
          }
        }
      });
    })(root, 0);
  }

  function drawSvg(source, picture) {
    var text = String(source).trim().replace(/^<\?xml[^>]*\?>\s*/i, '');
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) {
      return false;
    }
    if (!/\sxmlns=/.test(text.slice(0, 400))) {
      text = text.replace(/^<svg\b/, '<svg xmlns="' + SVG_NS + '"');
    }
    var doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    var root = doc.documentElement;
    if (doc.getElementsByTagName('parsererror')[0] || !root || root.localName !== 'svg' || root.namespaceURI !== SVG_NS) {
      return false;
    }
    cleanSvg(root, 'rtl-look-svg' + (++renderCount) + '-');
    var viewBox = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
    var width = viewBox.length === 4 && viewBox[2] > 0 ? viewBox[2] : parseFloat(root.getAttribute('width')) || 0;
    var height = viewBox.length === 4 && viewBox[3] > 0 ? viewBox[3] : parseFloat(root.getAttribute('height')) || 0;
    if (!root.getAttribute('viewBox') && width && height) {
      root.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    }
    root.removeAttribute('width');
    root.removeAttribute('height');
    var adopted = document.importNode(root, true);
    if (width) {
      adopted.style.width = '100%';
      adopted.style.maxWidth = Math.round(width * 1.4) + 'px';
    }
    picture.replaceChildren(adopted);

    return true;
  }

  /* ---------- figures under code blocks ---------- */
  var STABLE_MS = 400;

  /* Claude Code's own diagram view puts more than its copy button and <pre> in the wrapper: leave those alone. */
  function isClaudeDrawing(wrapper) {
    for (var child = wrapper.firstElementChild; child; child = child.nextElementSibling) {
      if (child.nodeName !== 'BUTTON' && child.nodeName !== 'PRE' && !child.hasAttribute(OURS)) {
        return true;
      }
    }

    return false;
  }

  function figureFor(wrapper) {
    var figure = wrapper.querySelector(':scope > [' + OURS + '="figure"]');
    if (!figure) {
      figure = document.createElement('div');
      figure.setAttribute(OURS, 'figure');
      figure.setAttribute('role', 'img');
      figure.hidden = true;
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.setAttribute(OURS, 'toggle');
      toggle.textContent = 'Code';
      toggle.title = 'Show or hide the code';
      toggle.addEventListener('click', function (event) {
        event.stopPropagation();
        wrapper.toggleAttribute('data-rtl-look-code');
      });
      var picture = document.createElement('div');
      picture.setAttribute(OURS, 'picture');
      figure.appendChild(toggle);
      figure.appendChild(picture);
      wrapper.appendChild(figure);
    }

    return figure;
  }

  function forget(wrapper) {
    var figure = wrapper.querySelector(':scope > [' + OURS + '="figure"]');
    if (figure) {
      figure.remove();
    }
    wrapper.removeAttribute('data-rtl-look-drawn');
    wrapper.removeAttribute('data-rtl-look-code');
    clearTimeout(wrapper.__rtlLookTimer);
    wrapper.__rtlLookKey = undefined;
  }

  function considerCode(code) {
    var pre = code.parentElement;
    var wrapper = pre && pre.parentElement;
    if (!pre || pre.nodeName !== 'PRE' || !wrapper) {
      return;
    }
    if (pre.hidden || isClaudeDrawing(wrapper)) {
      forget(wrapper);
      return;
    }
    var source = code.textContent;
    var kind = code.classList.contains('language-mermaid') ? 'mermaid' : 'svg';
    var dark = isDark();
    var key = kind + '|' + (kind === 'mermaid' ? dark : '') + '|' + source;
    if (wrapper.__rtlLookKey === key) {
      return;
    }
    clearTimeout(wrapper.__rtlLookTimer);
    wrapper.__rtlLookTimer = setTimeout(function () {
      if (!code.isConnected || code.textContent !== source) {
        return;
      }
      wrapper.__rtlLookKey = key;
      var figure = figureFor(wrapper);
      var picture = figure.querySelector('[' + OURS + '="picture"]');
      figure.hidden = false;
      figure.setAttribute('data-rtl-look-pending', '');
      Promise.resolve().then(function () {
        return kind === 'mermaid' ? drawMermaid(source, picture, dark) : drawSvg(source, picture);
      }).then(function (drawn) {
        if (wrapper.__rtlLookKey !== key) {
          return;
        }
        figure.removeAttribute('data-rtl-look-pending');
        wrapper.toggleAttribute('data-rtl-look-drawn', drawn);
        figure.hidden = !drawn;
      }, function (error) {
        if (wrapper.__rtlLookKey !== key) {
          return;
        }
        figure.removeAttribute('data-rtl-look-pending');
        wrapper.removeAttribute('data-rtl-look-drawn');
        figure.hidden = true;
        console.warn('[claude-code-rtl]', error);
      });
    }, STABLE_MS);
  }

  /* A wrapper React reused for something that is no longer a diagram gets its code back. */
  function sweepFigures() {
    document.querySelectorAll('[' + OURS + '="figure"]').forEach(function (figure) {
      var wrapper = figure.parentElement;
      var pre = wrapper && wrapper.querySelector(':scope > pre');
      var code = pre && pre.querySelector(':scope > code');
      if (!wrapper || !code || !code.matches(CODE)) {
        if (wrapper) {
          forget(wrapper);
        } else {
          figure.remove();
        }
      }
    });
  }

  /* ---------- watching the page ---------- */
  var dirtyBlocks = new Set();
  var dirtyCode = new Set();
  var scheduled = false;

  function flush() {
    scheduled = false;
    dirtyBlocks.forEach(function (el) {
      if (el.isConnected && !el.closest('[' + OURS + ']')) {
        markDirection(el);
      }
    });
    dirtyBlocks.clear();
    dirtyCode.forEach(function (el) {
      if (el.isConnected) {
        considerCode(el);
      }
    });
    dirtyCode.clear();
    sweepFigures();
  }

  /* A changed node: its own block and the blocks around it. */
  function collectUp(node) {
    var el = node.nodeType === 1 ? node : node.parentElement;
    if (!el || el.closest('[' + OURS + ']')) {
      return null;
    }
    var block = el.closest(BLOCKS);
    while (block) {
      dirtyBlocks.add(block);
      block = block.parentElement && block.parentElement.closest(BLOCKS);
    }
    var code = el.closest(CODE);
    if (code) {
      dirtyCode.add(code);
    }

    return el;
  }

  /* An added node: also everything inside it. */
  function collectDown(node) {
    var el = collectUp(node);
    if (el && el.querySelectorAll) {
      if (el.matches(BLOCKS)) {
        dirtyBlocks.add(el);
      }
      if (el.matches(CODE)) {
        dirtyCode.add(el);
      }
      el.querySelectorAll(BLOCKS).forEach(function (inner) { dirtyBlocks.add(inner); });
      el.querySelectorAll(CODE).forEach(function (inner) { dirtyCode.add(inner); });
    }
  }

  function schedule() {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(flush);
    }
  }

  function start() {
    collectDown(document.body);
    flush();
    new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        collectUp(records[i].target);
        var added = records[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          collectDown(added[j]);
        }
      }
      schedule();
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
    /* light/dark switch: redraw the diagrams in the other colours */
    new MutationObserver(function () {
      document.querySelectorAll(CODE).forEach(function (code) { dirtyCode.add(code); });
      schedule();
    }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  if (document.body) {
    start();
  } else {
    document.addEventListener('DOMContentLoaded', start);
  }
})(import.meta.url);
