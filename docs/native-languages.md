# Execução local das seis linguagens

O protótipo 0.3 executa Python e JavaScript em Workers, Lua no interpretador local e Java, Go e Swift em processos compilados. Todos usam o mesmo motor das oito missões. O supervisor nativo pode ser reutilizado pelo aplicativo desktop destinado à Steam.

## Desenvolvimento

Requer Node.js 22 ou superior. A aplicação não tem dependências npm para iniciar o servidor e executar os testes:

```sh
npm run runtimes
npm start
```

Abra `http://localhost:8000`. O servidor atende somente `127.0.0.1`; não é um serviço de execução remoto. O editor habilita apenas linguagens presentes. `PORT` permite trocar a porta de desenvolvimento; mantenha o mesmo endereço/porta para continuar usando o salvamento do navegador.

Em desenvolvimento, a descoberta procura primeiro o pacote local, depois caminhos explicitamente configurados e o PATH. Lua também pode estar em `.runtimes/lua-5.5.1/src/lua`. Para obter essa cópia, `npm run setup:lua` baixa a fonte oficial, verifica o SHA-256 e compila com `make` e um compilador C. Esse comando é para preparar o projeto; a distribuição Steam deverá levar o interpretador já compilado.

| Ferramenta | Executáveis esperados | Configuração opcional |
| --- | --- | --- |
| Lua | `lua` | `CIDADE_LUA` |
| Java | `javac` e `java` da mesma instalação | `CIDADE_JAVA`, `CIDADE_JAVA_RUN` |
| Go | `go` e `gofmt` no mesmo diretório | `CIDADE_GO` |
| Swift | `swiftc` com biblioteca padrão, SDK e dependências da plataforma | `CIDADE_SWIFT` |

Os caminhos configurados devem ser absolutos. Cada ferramenta ainda precisa de sua distribuição completa; copiar somente o executável de um compilador não fornece as bibliotecas necessárias.

## Runtimes do pacote

A estrutura reconhecida por padrão é:

```text
.runtimes/<plataforma>-<arquitetura>/
  lua/bin/lua
  java/bin/javac
  java/bin/java
  go/bin/go
  go/bin/gofmt
  swift/bin/swiftc
```

No Windows, os executáveis levam `.exe`. Exemplos de identificadores de Node: `darwin-arm64`, `win32-x64`, `linux-x64`. `CIDADE_RUNTIME_DIR` aponta para o diretório que contém `lua`, `java`, `go` e `swift`, quando ele estiver em outro local.

`CIDADE_BUNDLED_ONLY=1` impede a descoberta de ferramentas no PATH e ignora as substituições de desenvolvimento. Isso permite testar se o pacote traz tudo de que precisa. A checagem estrita é:

```sh
CIDADE_BUNDLED_ONLY=1 node scripts/check-runtimes.mjs --require-all
CIDADE_BUNDLED_ONLY=1 npm test
```

Esses exemplos usam shell Unix; no Windows, configure as mesmas variáveis no ambiente de execução. O teste de descoberta não compila uma missão: a suíte seguinte é necessária. A validação de um pacote com as seis linguagens exige **zero falhas e zero testes pulados**, em uma máquina sem ferramentas de desenvolvimento instaladas.

O cache de compilação fica em `.runtime-cache` por padrão. `CIDADE_CACHE_DIR` permite movê-lo para os dados graváveis do aplicativo desktop; o diretório de instalação da Steam não deve ser usado como cache em produção. Código e executáveis de cada tentativa ficam em um diretório temporário exclusivo, removido ao terminar.

## Contrato de execução

1. `GET /api/runtimes` informa disponibilidade e fornece o token da sessão local. Os caminhos das ferramentas não são expostos.
2. O cliente cria um identificador aleatório para cada tentativa. `POST /api/runs/:id` envia linguagem, programa e identificador lógico da tentativa.
3. A resposta transmite eventos NDJSON: preparação, execução, impressão, ação, erro e conclusão.
4. Uma ação contém identificador próprio, linha visível no editor, método e argumentos. O processo aguarda a resposta enquanto o jogo anima ou pausa a ação.
5. `POST /api/runs/:id/result` entrega o resultado ou o erro do motor. Respostas antigas não liberam ações novas.
6. Interromper envia `DELETE /api/runs/:id` e cancela a conexão. A desconexão também encerra a tentativa no servidor.

As operações nativas exigem token e origem local correspondente ao Host. Não há CORS para outros sites. O servidor limita tentativas simultâneas, tamanho de código e saída; somente a pasta `dist` é servida, sem atravessar links para fora dela. Essas proteções evitam que outra página use casualmente o servidor local, mas não restringem o acesso a arquivos/rede de um programa Java, Go ou Swift que o usuário executar.

O código do editor é compilado sem adicionar linhas escondidas: Java mostra a classe `Programa` e o método `main`; Go mostra `package main` e `func main`; Swift usa instruções de nível superior. A biblioteca do robô fica em outro arquivo. Lua carrega `programa.lua` em um ambiente reduzido e acompanha a linha de origem, inclusive em chamadas de cauda.

Go usa `GOTOOLCHAIN=local`, módulos desativados, proxy e banco de checksums desativados, e não baixa dependências durante as missões. A organização usa `gofmt` sem executar o programa. A configuração segue os mecanismos documentados de [seleção da toolchain](https://go.dev/doc/toolchain).

## Validação realizada

148 testes aprovados no macOS arm64, sem falhas e sem pulos, na revalidação de 8 de setembro de 2026. Ferramentas encontradas nesta máquina: Lua 5.5.1, javac 25.0.4.1, Go 1.26.5 e Apple Swift 6.3.3. As oito missões, os rascunhos e as lições foram executados com ferramentas reais. Também foram verificados compilação inválida, diagnóstico de linha, console, consultas, pausa, avanço, interrupção, timeout, saída excessiva, processo filho e descarte de mensagens antigas. As regressões Python cobrem falta de `await` na última linha, origem de consultas guardadas em variáveis e diagnósticos consistentes entre tentativas.

Esses resultados validam a integração no ambiente de desenvolvimento. Ainda não constituem um executável Steam com runtimes redistribuídos, uma medição de instalação limpa ou uma validação Windows/Linux. A conferência visual das novas telas ficou pendente porque o navegador de automação não estava disponível na sessão.
