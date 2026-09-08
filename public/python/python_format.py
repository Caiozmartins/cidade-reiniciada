"""Normalize Python block indentation without executing the player's code."""
import ast
import io
import json
import tokenize


def syntax_tree(source):
    return compile(source, 'programa.py', 'exec',
                   flags=ast.PyCF_ONLY_AST | ast.PyCF_ALLOW_TOP_LEVEL_AWAIT)


def organize_python(source, _retry_tabs=True):
    try:
        original_tree = syntax_tree(source)
    except (SyntaxError, ValueError):
        original_tree = None

    lines = source.splitlines(keepends=True)
    depth = 0
    base = 0
    statement_start = True
    seen_statement = False
    replacements = {}
    expanded_tabs = {}
    try:
        for token in tokenize.generate_tokens(io.StringIO(source).readline):
            if token.type == tokenize.INDENT:
                depth += 1
                # A pasted fragment may have a common leading indent.
                if not seen_statement:
                    base = depth
            elif token.type == tokenize.DEDENT:
                depth -= 1
            elif token.type == tokenize.NEWLINE:
                statement_start = True
            elif token.type not in (tokenize.NL, tokenize.COMMENT, tokenize.ENDMARKER, tokenize.ENCODING):
                if statement_start:
                    row, column = token.start
                    prefix = lines[row - 1][:column]
                    if '\t' in prefix:
                        expanded_tabs[row - 1] = prefix.expandtabs(8) + lines[row - 1][column:]
                    replacements[row - 1] = ' ' * (max(0, depth - base) * 4) + lines[row - 1][column:]
                    statement_start = False
                    seen_statement = True
        result = ''.join(replacements.get(index, line) for index, line in enumerate(lines))
        result_tree = syntax_tree(result)
        # A formatter must preserve the meaning of a program that already parses.
        if original_tree is not None and ast.dump(original_tree) != ast.dump(result_tree):
            return json.dumps({'ok': False, 'message': 'Selecione as linhas e ajuste o recuo com Indentar ou Recuar.'})
        return json.dumps({'ok': True, 'code': result})
    except (SyntaxError, tokenize.TokenError, ValueError) as error:
        line = getattr(error, 'lineno', None)
        if isinstance(error, TabError) and _retry_tabs:
            # Only touch prefixes proven to be outside string literals. Python
            # interprets a tab at the next multiple of eight columns.
            if line:
                current = lines[line - 1]
                prefix = current[:len(current) - len(current.lstrip(' \t'))]
                expanded_tabs[line - 1] = prefix.expandtabs(8) + current[len(prefix):]
            expanded = ''.join(expanded_tabs.get(index, value) for index, value in enumerate(lines))
            if expanded != source:
                return organize_python(expanded, False)
        if line is None and len(error.args) > 1 and isinstance(error.args[1], tuple):
            line = error.args[1][0]
        if isinstance(error, IndentationError):
            message = 'Confira quais linhas pertencem ao bloco. Selecione-as e use Indentar ou Recuar; depois organize novamente.'
        else:
            message = 'Confira os dois-pontos, parênteses e aspas antes de organizar o código.'
        return json.dumps({'ok': False, 'line': line or 1, 'message': message})
