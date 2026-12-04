// A lightweight code editor: a textarea layered over a highlighted <pre>, with a line-number gutter,
// tab / auto indent, an error-line marker and its own undo stack. No dependencies.
import { highlightLua } from './highlight.js';

const INDENT = '  ';
const OPENERS = /(?:\b(?:then|do|else|repeat)|\bfunction\b[^)]*\)|[{(])\s*$/;

function stripComment(line) {
  // good enough for indentation purposes
  const i = line.indexOf('--');
  return i >= 0 ? line.slice(0, i) : line;
}

export class CodeEditor {
  constructor(container, { onChange, onRun, onSave } = {}) {
    this.onChange = onChange;
    this.onRun = onRun;
    this.onSave = onSave;
    this.errorLine = null;
    this.undoStack = [];
    this.undoIndex = -1;
    this.lastPush = 0;
    this.lastKind = '';
    this.lineCount = 0;

    const root = (this.root = document.createElement('div'));
    root.className = 'ed';
    this.gutter = document.createElement('div'); this.gutter.className = 'ed-gutter';
    this.gutterInner = document.createElement('div'); this.gutterInner.className = 'ed-gutter-inner';
    this.gutter.append(this.gutterInner);
    this.view = document.createElement('div'); this.view.className = 'ed-view';
    this.back = document.createElement('div'); this.back.className = 'ed-back';
    this.lineMark = document.createElement('div'); this.lineMark.className = 'ed-line-active';
    this.errMark = document.createElement('div'); this.errMark.className = 'ed-line-error'; this.errMark.hidden = true;
    this.pre = document.createElement('pre'); this.pre.className = 'ed-pre'; this.pre.setAttribute('aria-hidden', 'true');
    this.back.append(this.lineMark, this.errMark, this.pre);
    const ta = (this.ta = document.createElement('textarea'));
    ta.className = 'ed-ta';
    ta.spellcheck = false;
    ta.setAttribute('autocomplete', 'off'); ta.setAttribute('autocorrect', 'off'); ta.setAttribute('autocapitalize', 'off');
    ta.setAttribute('aria-label', 'Lua code editor');
    ta.wrap = 'off';
    this.view.append(this.back, ta);
    root.append(this.gutter, this.view);
    container.append(root);

    ta.addEventListener('input', (e) => this._onInput(e));
    ta.addEventListener('scroll', () => this._syncScroll());
    ta.addEventListener('keydown', (e) => this._onKey(e));
    ta.addEventListener('beforeinput', (e) => {
      if (e.inputType === 'historyUndo') { e.preventDefault(); this.undo(); }
      else if (e.inputType === 'historyRedo') { e.preventDefault(); this.redo(); }
    });
    const caret = () => this._updateActiveLine();
    ta.addEventListener('keyup', caret); ta.addEventListener('click', caret); ta.addEventListener('focus', caret);
    document.addEventListener('selectionchange', () => { if (document.activeElement === ta) caret(); });
    this.gutter.addEventListener('mousedown', (e) => {
      const line = e.target && e.target.dataset && e.target.dataset.line;
      if (line) { e.preventDefault(); this.goToLine(Number(line)); }
    });
    this.lineHeight = 22;
    requestAnimationFrame(() => this._measure());
    this.setValue('', { resetUndo: true });
  }

  _measure() {
    const lh = parseFloat(getComputedStyle(this.ta).lineHeight);
    if (lh > 0) this.lineHeight = lh;
    this.padTop = parseFloat(getComputedStyle(this.ta).paddingTop) || 0;
    this._updateActiveLine();
    this._placeError();
  }

  /* ------------------------------------------------------------------ value */

  getValue() { return this.ta.value; }

  setValue(v, { resetUndo = false, keepCaret = false } = {}) {
    const ta = this.ta;
    const s = keepCaret ? ta.selectionStart : 0;
    ta.value = v;
    if (keepCaret) { ta.selectionStart = ta.selectionEnd = Math.min(s, v.length); } else { ta.selectionStart = ta.selectionEnd = 0; ta.scrollTop = 0; ta.scrollLeft = 0; }
    if (resetUndo) { this.undoStack = []; this.undoIndex = -1; }
    this._push('set', true);
    this._render();
    this.setErrorLine(null);
  }

  // Replace the text while a script is being streamed in (many times a second). Cheap and polite:
  // no focus change, the view follows the last line, and the whole stream is ONE undo step.
  streamValue(v) {
    const ta = this.ta;
    if (ta.value === v) return;
    const streaming = this.lastKind === 'stream' && this.undoIndex === this.undoStack.length - 1 && this.undoIndex > 0;
    const left = ta.scrollLeft;
    ta.value = v;
    if (document.activeElement !== ta) ta.selectionStart = ta.selectionEnd = v.length;
    const state = { v, s: v.length, e: v.length };
    if (streaming) this.undoStack[this.undoIndex] = state;
    else {
      this.undoStack.length = this.undoIndex + 1;
      this.undoStack.push(state);
      this.undoIndex = this.undoStack.length - 1;
    }
    this.lastKind = 'stream';
    this.lastPush = performance.now();
    if (this.errorLine) this.setErrorLine(null);
    this._render();
    // keep the newest line in view
    ta.scrollLeft = left;
    const bottom = ta.scrollHeight - ta.clientHeight;
    if (bottom > ta.scrollTop) ta.scrollTop = bottom;
    this._syncScroll();
  }

  // The stream is over: the next stream starts a fresh undo step.
  endStream() { if (this.lastKind === 'stream') this.lastKind = 'set'; }
  get streaming() { return this.lastKind === 'stream'; }

  _apply(value, selStart, selEnd, kind = 'edit') {
    const ta = this.ta;
    const top = ta.scrollTop, left = ta.scrollLeft;
    ta.value = value;
    ta.selectionStart = selStart; ta.selectionEnd = selEnd === undefined ? selStart : selEnd;
    ta.scrollTop = top; ta.scrollLeft = left;
    this._push(kind, true);
    this._render();
    this._ensureCaretVisible();
    if (this.onChange) this.onChange(value);
  }

  insertAtCursor(text) {
    const ta = this.ta;
    const v = ta.value;
    let s = ta.selectionStart, e = ta.selectionEnd;
    // snippets go on their own lines, matching the current indentation
    const lineStart = v.lastIndexOf('\n', s - 1) + 1;
    const before = v.slice(lineStart, s);
    const indent = /^\s*/.exec(before)[0];
    let ins = text.replace(/\n/g, '\n' + indent);
    if (before.trim() !== '') ins = '\n' + indent + ins;
    const lineEnd = v.indexOf('\n', e);
    const after = v.slice(e, lineEnd < 0 ? v.length : lineEnd);
    if (after.trim() !== '') ins += '\n' + indent;
    const nv = v.slice(0, s) + ins + v.slice(e);
    this._apply(nv, s + ins.length, undefined, 'insert');
    ta.focus();
  }

  // insert text inline at the caret (replacing the selection)
  insertText(text) {
    const ta = this.ta;
    const v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    this._apply(v.slice(0, s) + text + v.slice(e), s + text.length, undefined, 'insert');
    ta.focus();
  }

  focus() { this.ta.focus(); }

  goToLine(line) {
    const v = this.ta.value;
    let idx = 0;
    for (let i = 1; i < line; i++) { const n = v.indexOf('\n', idx); if (n < 0) break; idx = n + 1; }
    const end = v.indexOf('\n', idx);
    this.ta.focus();
    this.ta.selectionStart = idx; this.ta.selectionEnd = end < 0 ? v.length : end;
    const y = (line - 1) * this.lineHeight;
    if (y < this.ta.scrollTop + 20 || y > this.ta.scrollTop + this.ta.clientHeight - 60) this.ta.scrollTop = Math.max(0, y - this.ta.clientHeight / 3);
    this._updateActiveLine();
  }

  setErrorLine(line) {
    this.errorLine = line && line > 0 ? line : null;
    this._placeError();
    const prev = this.gutterInner.querySelector('.err');
    if (prev) prev.classList.remove('err');
    if (this.errorLine) {
      const el = this.gutterInner.children[this.errorLine - 1];
      if (el) el.classList.add('err');
    }
  }

  _placeError() {
    if (!this.errorLine) { this.errMark.hidden = true; return; }
    this.errMark.hidden = false;
    this.errMark.style.transform = `translateY(${(this.errorLine - 1) * this.lineHeight}px)`;
    this.errMark.style.height = this.lineHeight + 'px';
  }

  /* ------------------------------------------------------------------ rendering */

  _render() {
    const v = this.ta.value;
    // a trailing newline needs a visible extra line in the backdrop
    this.pre.innerHTML = highlightLua(v) + '\n';
    let lines = 1;
    for (let i = 0; i < v.length; i++) if (v.charCodeAt(i) === 10) lines++;
    if (lines !== this.lineCount) {
      const gi = this.gutterInner;
      if (lines > this.lineCount) {
        const frag = document.createDocumentFragment();
        for (let i = this.lineCount + 1; i <= lines; i++) { const d = document.createElement('div'); d.textContent = i; d.dataset.line = i; frag.append(d); }
        gi.append(frag);
      } else {
        while (gi.children.length > lines) gi.lastChild.remove();
      }
      this.lineCount = lines;
      this.gutter.style.setProperty('--digits', String(Math.max(2, String(lines).length)));
    }
    if (this.errorLine) this.setErrorLine(this.errorLine > lines ? null : this.errorLine);
    this._syncScroll();
    this._updateActiveLine();
  }

  _syncScroll() {
    const ta = this.ta;
    this.back.style.transform = `translate(${-ta.scrollLeft}px, ${-ta.scrollTop}px)`;
    this.gutterInner.style.transform = `translateY(${-ta.scrollTop}px)`;
  }

  _updateActiveLine() {
    const ta = this.ta;
    const v = ta.value;
    let line = 0;
    const s = ta.selectionStart;
    for (let i = 0; i < s; i++) if (v.charCodeAt(i) === 10) line++;
    if (line !== this.activeLine) {
      const gi = this.gutterInner;
      if (gi.children[this.activeLine]) gi.children[this.activeLine].classList.remove('on');
      if (gi.children[line]) gi.children[line].classList.add('on');
      this.activeLine = line;
    }
    this.lineMark.style.transform = `translateY(${line * this.lineHeight}px)`;
    this.lineMark.style.height = this.lineHeight + 'px';
  }

  _ensureCaretVisible() {
    const ta = this.ta;
    const v = ta.value;
    let line = 0;
    for (let i = 0; i < ta.selectionStart; i++) if (v.charCodeAt(i) === 10) line++;
    const y = line * this.lineHeight;
    if (y < ta.scrollTop) ta.scrollTop = y;
    else if (y + this.lineHeight * 2 > ta.scrollTop + ta.clientHeight) ta.scrollTop = y + this.lineHeight * 2 - ta.clientHeight;
    this._syncScroll();
  }

  /* ------------------------------------------------------------------ undo */

  _push(kind, force) {
    const ta = this.ta;
    const state = { v: ta.value, s: ta.selectionStart, e: ta.selectionEnd };
    const now = performance.now();
    const top = this.undoStack[this.undoIndex];
    if (top && top.v === state.v) { top.s = state.s; top.e = state.e; return; }
    // typing bursts collapse into one step
    const merge = !force && top && this.undoIndex > 0 && kind === this.lastKind && now - this.lastPush < 700 && this.undoIndex === this.undoStack.length - 1;
    if (merge) this.undoStack[this.undoIndex] = state;
    else {
      this.undoStack.length = this.undoIndex + 1;
      this.undoStack.push(state);
      if (this.undoStack.length > 400) this.undoStack.shift();
      this.undoIndex = this.undoStack.length - 1;
    }
    this.lastPush = now;
    this.lastKind = kind;
  }

  _restore(state) {
    const ta = this.ta;
    ta.value = state.v;
    ta.selectionStart = state.s; ta.selectionEnd = state.e;
    this.lastKind = 'history';
    this._render();
    this._ensureCaretVisible();
    if (this.onChange) this.onChange(state.v);
  }
  undo() { if (this.undoIndex > 0) { this.undoIndex--; this._restore(this.undoStack[this.undoIndex]); } }
  redo() { if (this.undoIndex < this.undoStack.length - 1) { this.undoIndex++; this._restore(this.undoStack[this.undoIndex]); } }

  /* ------------------------------------------------------------------ typing */

  _onInput(e) {
    const kind = e && e.inputType ? (e.inputType.startsWith('delete') ? 'delete' : e.inputType === 'insertText' ? (/\s/.test(e.data || '') ? 'space' : 'type') : e.inputType) : 'type';
    this._autoDedent(e);
    this._push(kind, kind !== 'type' && kind !== 'delete');
    this._render();
    if (this.onChange) this.onChange(this.ta.value);
  }

  // typing "end", "else", "until" or "}" on a fresh line pulls it back one level
  _autoDedent(e) {
    if (!e || e.inputType !== 'insertText') return;
    const ta = this.ta;
    if (ta.selectionStart !== ta.selectionEnd) return;
    const v = ta.value, s = ta.selectionStart;
    const lineStart = v.lastIndexOf('\n', s - 1) + 1;
    const line = v.slice(lineStart, s);
    const m = /^(\s+)(end|else|elseif|until|\})$/.exec(line);
    if (!m) return;
    const nextCh = v[s];
    if (nextCh && /[\w]/.test(nextCh)) return;
    // expected indentation of the block body, from the previous non-blank line
    let p = lineStart - 1, prevLine = '';
    while (p > 0) {
      const ps = v.lastIndexOf('\n', p - 1) + 1;
      prevLine = v.slice(ps, p);
      if (prevLine.trim() !== '') break;
      p = ps - 1;
    }
    const prevIndent = /^\s*/.exec(prevLine)[0].length;
    const expected = prevIndent + (OPENERS.test(stripComment(prevLine)) ? INDENT.length : 0);
    if (m[1].length !== expected || expected < INDENT.length) return;
    const ni = ' '.repeat(expected - INDENT.length);
    ta.value = v.slice(0, lineStart) + ni + m[2] + v.slice(s);
    ta.selectionStart = ta.selectionEnd = lineStart + ni.length + m[2].length;
  }

  _onKey(e) {
    const ta = this.ta;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key === 'Enter') { e.preventDefault(); if (this.onRun) this.onRun(); return; }
    if (mod && (e.key === 's' || e.key === 'S')) { e.preventDefault(); if (this.onSave) this.onSave(); return; }
    if (mod && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
    if (mod && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); this.redo(); return; }
    if (mod && e.key === '/') { e.preventDefault(); this._toggleComment(); return; }
    const v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;
    if (e.key === 'Tab') {
      e.preventDefault();
      if (s === en && !e.shiftKey) { this._apply(v.slice(0, s) + INDENT + v.slice(en), s + INDENT.length, undefined, 'indent'); return; }
      // indent / outdent the selected lines
      const ls = v.lastIndexOf('\n', s - 1) + 1;
      let le = v.indexOf('\n', en > s && v[en - 1] === '\n' ? en - 1 : en);
      if (le < 0) le = v.length;
      const lines = v.slice(ls, le).split('\n');
      let ds = 0, total = 0;
      const out = lines.map((ln, i) => {
        if (e.shiftKey) {
          const m = /^( {1,2}|\t)/.exec(ln);
          const cut = m ? m[0].length : 0;
          if (i === 0) ds = -Math.min(cut, s - ls);
          total -= cut;
          return ln.slice(cut);
        }
        if (i === 0) ds = INDENT.length;
        total += INDENT.length;
        return INDENT + ln;
      });
      this._apply(v.slice(0, ls) + out.join('\n') + v.slice(le), s + ds, Math.max(s + ds, en + total), 'indent');
      return;
    }
    if (e.key === 'Enter' && !mod && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      const ls = v.lastIndexOf('\n', s - 1) + 1;
      const line = v.slice(ls, s);
      let indent = /^\s*/.exec(line)[0];
      if (OPENERS.test(stripComment(line))) indent += INDENT;
      let tail = '';
      // pressing Enter between {} or () opens the pair up
      const before = v[s - 1], after = v[en];
      if ((before === '{' && after === '}') || (before === '(' && after === ')')) tail = '\n' + indent.slice(0, Math.max(0, indent.length - INDENT.length));
      this._apply(v.slice(0, s) + '\n' + indent + tail + v.slice(en), s + 1 + indent.length, undefined, 'enter');
      return;
    }
    if (e.key === 'Backspace' && s === en && !mod && !e.altKey) {
      // backspace through indentation one level at a time
      const ls = v.lastIndexOf('\n', s - 1) + 1;
      const before = v.slice(ls, s);
      if (before.length >= 2 && /^ +$/.test(before) && before.length % 2 === 0) {
        e.preventDefault();
        this._apply(v.slice(0, s - 2) + v.slice(s), s - 2, undefined, 'delete');
      }
    }
  }

  _toggleComment() {
    const ta = this.ta;
    const v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;
    const ls = v.lastIndexOf('\n', s - 1) + 1;
    let le = v.indexOf('\n', en > s && v[en - 1] === '\n' ? en - 1 : en);
    if (le < 0) le = v.length;
    const lines = v.slice(ls, le).split('\n');
    const all = lines.every((ln) => ln.trim() === '' || /^\s*--/.test(ln));
    let delta = 0, first = 0;
    const out = lines.map((ln, i) => {
      if (ln.trim() === '') return ln;
      let r;
      if (all) r = ln.replace(/^(\s*)-- ?/, '$1');
      else r = ln.replace(/^(\s*)/, '$1-- ');
      if (i === 0) first = r.length - ln.length;
      delta += r.length - ln.length;
      return r;
    });
    this._apply(v.slice(0, ls) + out.join('\n') + v.slice(le), Math.max(ls, s + first), Math.max(ls, en + delta), 'comment');
  }
}
