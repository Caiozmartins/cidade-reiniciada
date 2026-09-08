# Bibliotecas distribuídas

## Three.js 0.180.0

Licença MIT. Texto em `dist/vendor/three/LICENSE`.
Fonte: https://github.com/mrdoob/three/tree/r180
Arquivos de distribuição obtidos do pacote npm `three@0.180.0`, sem alteração.

## Pyodide 0.28.2

Pyodide é distribuído sob Mozilla Public License 2.0, com componentes sob suas licenças próprias, incluindo CPython e a biblioteca padrão Python. Os binários e JavaScript foram obtidos do pacote npm `pyodide@0.28.2`, sem alteração.

Textos de licença incluídos em `dist/vendor/pyodide/LICENSE` e `dist/vendor/pyodide/LICENSE-PYTHON`.

Código-fonte e avisos da versão: https://github.com/pyodide/pyodide/tree/0.28.2
Texto da MPL 2.0: https://www.mozilla.org/MPL/2.0/
Licença do Python: https://docs.python.org/3/license.html

## Acorn 8.15.0

Analisador de sintaxe JavaScript sob licença MIT. `dist/vendor/acorn/acorn.mjs` e `dist/vendor/acorn/LICENSE` foram extraídos do pacote npm `acorn@8.15.0`, sem alterações. A análise de sintaxe funciona com esses arquivos locais, sem download durante o jogo.

Fonte: https://github.com/acornjs/acorn

## Lua 5.5.1 — cópia de desenvolvimento

O script `scripts/setup-lua.mjs` obtém a fonte oficial de https://www.lua.org/ftp/lua-5.5.1.tar.gz, verifica o SHA-256 e compila dentro de `.runtimes`. O arquivo original e os avisos de copyright/licença são preservados na árvore baixada. Lua não é colocado em `dist` nem baixado durante uma missão.

Java, Go e Swift são ferramentas encontradas na máquina de desenvolvimento ou em `CIDADE_RUNTIME_DIR`; esta etapa não copiou suas distribuições para um pacote comercial. As pontes em `server/bridges` são código do projeto.

Antes da distribuição comercial, consolidar o pacote de avisos e licenças de todos os componentes nativos/WASM e do aplicativo desktop. A escolha de licenças para o código original e o nome comercial do jogo permanece com o titular do projeto.
