const INDENT = '    ';
const LIMIT = 20000;

// The last line is excluded when the selection ends at its first character.
export function indentLines(code, start, end, direction = 1, indentUnit = INDENT) {
  const first = start === 0 ? 0 : code.lastIndexOf('\n', start - 1) + 1;
  const last = end > start && code[end - 1] === '\n' ? end - 1 : end;
  const next = code.indexOf('\n', last);
  const stop = next === -1 ? code.length : next;
  const edits = [];
  let offset = first;
  const replacement = code.slice(first, stop).split('\n').map(line => {
    const removed = direction < 0 ? (line.match(/^(?:\t| {1,4})/)?.[0].length || 0) : 0;
    const added = direction > 0 ? indentUnit : '';
    edits.push({ offset, removed, added: added.length });
    offset += line.length + 1;
    return added + line.slice(removed);
  }).join('\n');
  const map = position => position + edits.reduce((shift, edit) => {
    if (position < edit.offset) return shift;
    return shift + edit.added - Math.min(edit.removed, position - edit.offset);
  }, 0);
  return { code: code.slice(0, first) + replacement + code.slice(stop), start: map(start), end: map(end) };
}

export function createHistory(initial, limit = 100) {
  let entries = [{ ...initial }], index = 0;
  return {
    reset(value) { entries = [{ ...value }]; index = 0; },
    record(value) {
      if (entries[index].code === value.code) { entries[index] = { ...value }; return; }
      entries.splice(index + 1);
      entries.push({ ...value });
      if (entries.length > limit) entries.shift();
      index = entries.length - 1;
    },
    undo() { return index > 0 ? { ...entries[--index] } : null; },
    redo() { return index < entries.length - 1 ? { ...entries[++index] } : null; },
    get canUndo() { return index > 0; },
    get canRedo() { return index < entries.length - 1; }
  };
}

export function nextLineIndent(line, language = 'python') {
  const unit = language === 'go' ? '\t' : INDENT;
  const whitespace = line.match(/^[ \t]*/)[0];
  const base = language === 'go' ? whitespace : whitespace.replace(/\t/g, INDENT);
  const opens = language === 'lua'
    ? !line.trimStart().startsWith('--') && /(?:\b(?:do|then|repeat)\s*|\bfunction\b[^\n]*\)\s*)(?:--.*)?$/.test(line)
    : (language === 'python' ? /:\s*$/ : /\{\s*$/).test(line);
  return base + (opens ? unit : '');
}

export function setupEditor({ element, indent, outdent, undo, redo, organize, message, getLanguage = () => 'python', isBusy, onChange, onScroll, onOrganize }) {
  const snapshot = () => ({ code: element.value, start: element.selectionStart, end: element.selectionEnd });
  const history = createHistory(snapshot());
  let releaseTab = false;
  const announce = text => { message.textContent = text; };
  function update() {
    const busy = isBusy();
    indent.disabled = outdent.disabled = busy;
    undo.disabled = busy || !history.canUndo;
    redo.disabled = busy || !history.canRedo;
  }
  function restore(value) {
    const scrollTop = element.scrollTop, scrollLeft = element.scrollLeft;
    element.value = value.code;
    element.focus();
    element.setSelectionRange(value.start, value.end);
    element.scrollTop = scrollTop;
    element.scrollLeft = scrollLeft;
    onChange();
    update();
  }
  function commit(value) {
    if (isBusy()) return false;
    if (value.code.length > LIMIT) { announce('O código chegou ao limite de 20.000 caracteres.'); return false; }
    if (value.code === element.value) return false;
    history.record(snapshot());
    history.record(value);
    restore(value);
    return true;
  }
  function shift(direction) {
    if (isBusy()) return;
    const go = getLanguage() === 'go';
    if (commit(indentLines(element.value, element.selectionStart, element.selectionEnd, direction, go ? '\t' : INDENT))) {
      announce(direction > 0 ? (go ? 'Linhas indentadas com tabulação.' : 'Linhas indentadas com quatro espaços.') : 'Recuo das linhas reduzido.');
    }
  }
  function travel(forward) {
    if (isBusy()) return;
    history.record(snapshot());
    const value = forward ? history.redo() : history.undo();
    if (value) { restore(value); announce(forward ? 'Alteração refeita.' : 'Alteração desfeita.'); }
  }
  element.addEventListener('beforeinput', event => {
    if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
      event.preventDefault();
      travel(event.inputType === 'historyRedo');
    } else history.record(snapshot());
  });
  element.addEventListener('input', () => {
    if (element.value.length > LIMIT) element.value = element.value.slice(0, LIMIT);
    history.record(snapshot());
    onChange();
    update();
    announce('');
  });
  element.addEventListener('scroll', onScroll);
  element.addEventListener('blur', () => { releaseTab = false; });
  element.addEventListener('keydown', event => {
    if (isBusy() || event.isComposing) return;
    const command = event.metaKey || event.ctrlKey;
    if (command && ['z', 'y'].includes(event.key.toLowerCase())) {
      event.preventDefault();
      travel(event.key.toLowerCase() === 'y' || event.shiftKey);
      return;
    }
    if (event.key === 'Escape') { releaseTab = true; announce('Pressione Tab para sair do editor.'); return; }
    if (event.key === 'Tab' && releaseTab) { releaseTab = false; return; }
    releaseTab = false;
    if (event.key === 'Tab' && !command && !event.altKey) {
      event.preventDefault();
      shift(event.shiftKey ? -1 : 1);
    } else if (event.key === 'Enter' && !command && !event.altKey) {
      event.preventDefault();
      const before = element.value.slice(0, element.selectionStart);
      const line = before.split('\n').at(-1);
      const insertion = '\n' + nextLineIndent(line, getLanguage());
      const cursor = before.length + insertion.length;
      commit({ code: before + insertion + element.value.slice(element.selectionEnd), start: cursor, end: cursor });
    }
  });
  indent.onclick = () => shift(1);
  outdent.onclick = () => shift(-1);
  undo.onclick = () => travel(false);
  redo.onclick = () => travel(true);
  organize.onclick = onOrganize;
  update();
  return {
    update, announce,
    reset() { history.reset(snapshot()); releaseTab = false; announce(''); update(); },
    replace(code) {
      return commit({ code, start: Math.min(element.selectionStart, code.length), end: Math.min(element.selectionEnd, code.length) });
    },
    selectLine(number, column = 0) {
      const lines = element.value.split('\n');
      const index = Math.max(0, Math.min(lines.length - 1, number - 1));
      const start = lines.slice(0, index).reduce((count, line) => count + line.length + 1, 0);
      element.focus();
      const cursor=start+Math.min(lines[index].length,Math.max(0,column-1));
      element.setSelectionRange(column?cursor:start, column?Math.min(start+lines[index].length,cursor+1):start+lines[index].length);
      element.scrollTop = Math.max(0, (index - 2) * parseFloat(getComputedStyle(element).lineHeight));
      onScroll();
    }
  };
}
