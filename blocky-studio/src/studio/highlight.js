// A small Lua tokenizer that turns source text into highlighted HTML for the editor's backdrop layer.
const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'for', 'function', 'goto', 'if', 'in', 'local', 'not', 'or', 'repeat', 'return', 'then', 'until', 'while']);
const CONSTS = new Set(['true', 'false', 'nil']);
export const API_WORDS = new Set(['game', 'part', 'player', 'coin', 'gem', 'checkpoint', 'spawn', 'goal', 'zone', 'decor', 'label', 'sound', 'fx', 'random',
  'pick', 'color', 'colour', 'print', 'vec', 'lerp', 'clamp', 'distance', 'round', 'task', 'wait', 'find', 'findAll']);
const BUILTINS = new Set(['math', 'string', 'table', 'pairs', 'ipairs', 'tostring', 'tonumber', 'type', 'select', 'unpack', 'next', 'error', 'assert', 'pcall',
  'setmetatable', 'getmetatable', 'coroutine', 'utf8', 'self']);

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
function esc(s) { return s.replace(/[&<>]/g, (c) => ESC[c]); }

function longBracket(src, i) {
  // at src[i] === '[': returns the end index (exclusive) of a long bracket string, or -1 if this is not one
  let j = i + 1, level = 0;
  while (src[j] === '=') { level++; j++; }
  if (src[j] !== '[') return -1;
  const close = ']' + '='.repeat(level) + ']';
  const end = src.indexOf(close, j + 1);
  return end < 0 ? src.length : end + close.length;
}

export function highlightLua(src) {
  let out = '';
  let i = 0;
  const n = src.length;
  const span = (cls, text) => { out += `<span class="tk-${cls}">${esc(text)}</span>`; };
  while (i < n) {
    const c = src[i];
    // comments
    if (c === '-' && src[i + 1] === '-') {
      let end;
      if (src[i + 2] === '[') { const lb = longBracket(src, i + 2); end = lb >= 0 ? lb : -1; }
      if (end === undefined || end < 0) { end = src.indexOf('\n', i); if (end < 0) end = n; }
      span('com', src.slice(i, end));
      i = end;
      continue;
    }
    // strings
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n && src[j] !== c && src[j] !== '\n') { if (src[j] === '\\') j++; j++; }
      j = Math.min(n, j + 1);
      span('str', src.slice(i, j));
      i = j;
      continue;
    }
    if (c === '[') {
      const lb = longBracket(src, i);
      if (lb >= 0) { span('str', src.slice(i, lb)); i = lb; continue; }
    }
    // numbers
    if ((c >= '0' && c <= '9') || (c === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
      const m = /^(0[xX][0-9a-fA-F.]+(?:[pP][+-]?\d+)?|\d*\.?\d*(?:[eE][+-]?\d+)?)/.exec(src.slice(i, i + 40));
      const len = Math.max(1, m ? m[0].length : 1);
      span('num', src.slice(i, i + len));
      i += len;
      continue;
    }
    // identifiers
    if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_') {
      let j = i + 1;
      while (j < n) { const d = src.charCodeAt(j); if ((d >= 48 && d <= 57) || (d >= 65 && d <= 90) || (d >= 97 && d <= 122) || d === 95) j++; else break; }
      const word = src.slice(i, j);
      const prev = out.length ? src[i - 1] : '';
      if (KEYWORDS.has(word)) span('kw', word);
      else if (CONSTS.has(word)) span('const', word);
      else if (prev !== '.' && prev !== ':' && API_WORDS.has(word)) span('api', word);
      else if (prev !== '.' && prev !== ':' && BUILTINS.has(word)) span('lib', word);
      else {
        // function call or table-call?  name(  name{  name"
        let k = j;
        while (k < n && (src[k] === ' ' || src[k] === '\t')) k++;
        const nx = src[k];
        if (nx === '(' || nx === '{' || nx === '"' || nx === "'") span(prev === '.' || prev === ':' ? 'meth' : 'fn', word);
        else if (nx === '=' && src[k + 1] !== '=' && isTableKey(src, i)) span('key', word);
        else out += esc(word);
      }
      i = j;
      continue;
    }
    // everything else
    if ('{}()[]'.includes(c)) span('br', c);
    else if ('+-*/%^#=~<>.,;:'.includes(c)) span('op', c);
    else out += esc(c);
    i++;
  }
  return out;
}

// crude: an identifier followed by '=' is a table key when the nearest unclosed bracket before it is '{'
function isTableKey(src, i) {
  let depth = 0;
  for (let k = i - 1, steps = 0; k >= 0 && steps < 400; k--, steps++) {
    const ch = src[k];
    if (ch === '}' || ch === ')') depth++;
    else if (ch === '{') { if (depth === 0) return true; depth--; }
    else if (ch === '(') { if (depth === 0) return false; depth--; }
  }
  return false;
}
