const escapeHTML = text => text.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

const patterns = {
  python: /(#[^\n]*|"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:\\.|[^"\\\n])*(?:"|(?=\n)|$)|'(?:\\.|[^'\\\n])*(?:'|(?=\n)|$)|\b(?:async|await|for|in|range|while|if|else|elif|def|return|True|False|None|and|or|not|break|continue|import|from|as)\b|\b\d+(?:\.\d+)?\b|\b(?:robot|print)\b)/g,
  javascript: /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*(?:"|(?=\n)|$)|'(?:\\.|[^'\\\n])*(?:'|(?=\n)|$)|`(?:\\[\s\S]|[^`\\])*(?:`|$)|\b(?:let|const|var|async|await|for|of|in|while|if|else|function|return|true|false|null|undefined|break|continue|new|throw|try|catch)\b|\b\d+(?:\.\d+)?\b|\b(?:robot|console|log)\b)/g
};

patterns.lua = /(?:--\[(=*)\[[\s\S]*?(?:\]\1\]|$)|--[^\n]*|\[(=*)\[[\s\S]*?(?:\]\2\]|$)|"(?:\\.|[^"\\\n])*(?:"|(?=\n)|$)|'(?:\\.|[^'\\\n])*(?:'|(?=\n)|$)|\b(?:local|function|end|for|in|do|while|repeat|until|if|then|else|elseif|return|true|false|nil|and|or|not|break)\b|\b\d+(?:\.\d+)?\b|\b(?:robot|print|ipairs|pairs|tonumber|tostring)\b)/g;
patterns.java = /(?:\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*(?:"|(?=\n)|$)|'(?:\\.|[^'\\\n])*(?:'|(?=\n)|$)|\b(?:public|private|protected|class|static|void|int|double|boolean|String|for|while|if|else|return|new|throws|throw|try|catch|finally|true|false|null|break|continue|import|final|var)\b|\b\d+(?:\.\d+)?\b|\b(?:Robot|System|out|println|equals)\b)/g;
patterns.go = /(?:\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|`[^`]*(?:`|$)|"(?:\\.|[^"\\\n])*(?:"|(?=\n)|$)|'(?:\\.|[^'\\\n])*(?:'|(?=\n)|$)|\b(?:package|import|func|var|const|type|struct|int|float64|bool|string|for|range|if|else|return|true|false|nil|break|continue|defer|go|chan|select|switch|case|default|map)\b|\b\d+(?:\.\d+)?\b|\b(?:robot|fmt|Println|Move|Collect|Inspect|Battery|Inventory|Position|Recharge|Deposit|Repair)\b)/g;
patterns.swift = /(?:\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"""[\s\S]*?(?:"""|$)|"(?:\\.|[^"\\\n])*(?:"|(?=\n)|$)|\b(?:let|var|func|throws|throw|try|catch|do|for|in|while|repeat|if|else|guard|return|true|false|nil|break|continue|import|struct|class|Int|String|Double|Bool)\b|\b\d+(?:\.\d+)?\b|\b(?:robot|print)\b)/g;

// Wrap tokens without inserting, removing, or reformatting any source characters.
export function highlightCode(code, language) {
  let html = '', last = 0;
  for (const match of code.matchAll(patterns[language] || patterns.javascript)) {
    html += escapeHTML(code.slice(last, match.index));
    const token = match[0];
    const type = token.startsWith('#') || token.startsWith('//') || token.startsWith('/*') || (language === 'lua' && token.startsWith('--'))
      ? 'comment' : /^["'`]/.test(token) || (language === 'lua' && /^\[=*\[/.test(token)) ? 'string' : /^\d/.test(token) ? 'number'
        : ['robot', 'Robot', 'print', 'console', 'log', 'fmt', 'Println', 'System', 'out', 'println', 'equals', 'Move', 'Collect', 'Inspect', 'Battery', 'Inventory', 'Position', 'Recharge', 'Deposit', 'Repair', 'pairs', 'ipairs', 'tonumber', 'tostring'].includes(token) ? 'method' : 'keyword';
    html += `<span class="token-${type}">${escapeHTML(token)}</span>`;
    last = match.index + token.length;
  }
  return html + escapeHTML(code.slice(last)) + '\n';
}

export function syncCodeLayers(input, highlight, viewport, numbers, gutter) {
  // The textarea is the only scroll container. Translating the display avoids
  // independent scroll ranges (and their scrollbar-width/clamping differences).
  const x = input.scrollLeft, y = input.scrollTop;
  highlight.style.transform = `translate(${-x}px, ${-y}px)`;
  numbers.style.transform = `translateY(${-y}px)`;
  viewport.style.width = `${input.clientWidth}px`;
  viewport.style.height = `${input.clientHeight}px`;
  gutter.style.height = `${input.clientHeight}px`;
}
