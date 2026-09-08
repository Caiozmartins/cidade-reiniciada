import {LANGUAGES,commandFor} from './languages.js';

const METHODS = ['move','collect','inspect','battery','inventory','position','recharge','deposit','repair'];
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const distance = (a,b) => {
  const row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){let previous=row[0];row[0]=i;for(let j=1;j<=b.length;j++){const old=row[j];row[j]=Math.min(row[j]+1,row[j-1]+1,previous+(a[i-1]!==b[j-1]));previous=old;}}
  return row[b.length];
};

function locate(message,language,code,line,column) {
  const lines=code.split('\n');
  if(!line){
    if(language==='python')line=Number([...message.matchAll(/File "programa.py", line (\d+)/g)].at(-1)?.[1])||0;
    else if(language==='javascript'){const match=message.match(/programa\.js:(\d+):(\d+)/);if(match){line=Number(match[1])-3;column=Number(match[2]);}}
    else{const match=message.match(/(?:Programa\.java|programa\.(?:lua|go)|main\.swift):(\d+)(?::(\d+))?/);if(match){line=Number(match[1]);column=Number(match[2])||column;}}
  }
  if(line)line=Math.max(1,Math.min(lines.length,line));
  if(language==='python'&&line&&!column){
    const trace=message.split('\n');let start=-1;
    for(let i=0;i<trace.length;i++)if(trace[i].includes(`File "programa.py", line ${line}`))start=i;
    const pointer=trace[start+2]||'';
    if(start>=0&&/^\s*[~^]+\s*$/.test(pointer)&&pointer.includes('^'))column=Math.max(1,pointer.indexOf('^')-4+lines[line-1].match(/^\s*/)[0].length+1);
  }
  if(line&&column)column=Math.max(1,Math.min(lines[line-1].length+1,column));
  return {line:line||0,column:column||0,source:line?lines[line-1]:''};
}

// Explain actual interpreter/compiler diagnostics. Never rewrite or run the code.
export function diagnose({language,message,code='',line=0,column=0,phase,origin,errorCode,state}) {
  message=String(message||'A execução foi interrompida.');
  if(origin==='transport'||origin==='infrastructure'||(!line&&/Failed to execute 'fetch' on 'Window': Illegal invocation/.test(message))) {
    let title='O jogo não conseguiu iniciar a execução';
    let detail='Houve uma falha na comunicação com o executor local. Ela não indica um erro no seu código.';
    let hint='Tente executar novamente. Se continuar, recarregue a página e confira se o servidor local está aberto. Seu código foi preservado.';
    if(errorCode==='compile_timeout') {
      title='A preparação da linguagem demorou demais';
      detail='O compilador não terminou a preparação dentro do tempo disponível. O programa ainda não começou a executar.';
      hint='Tente executar novamente. Se a demora continuar, reinicie o servidor local. Seu código foi preservado.';
    } else if(origin==='infrastructure') {
      title='Não foi possível preparar a linguagem';
      detail='O executor local não conseguiu preparar ou iniciar a ferramenta da linguagem. Isso não indica um erro no seu código.';
      hint='Confira as ferramentas disponíveis com npm run runtimes e reinicie o servidor local. Depois, recarregue a página. Seu código foi preservado.';
    } else if(phase==='streaming'||phase==='replying') {
      title='A comunicação com a execução foi interrompida';
      detail='O jogo perdeu a comunicação com o programa antes de receber sua conclusão. A tentativa não foi concluída.';
    }
    return {line:0,column:0,source:'',language,kind:'infrastructure',title,detail,hint,raw:message};
  }
  const location=locate(message,language,code,line,column),source=location.source;
  const syntax=phase==='compiling'||/SyntaxError|IndentationError|TabError|syntax error|error: .*expected|expected .* after|unexpected .*EOF/.test(message);
  let title=syntax?'Não foi possível ler esta instrução':'Não foi possível executar esta instrução';
  let detail=syntax?'O programa contém uma instrução que a linguagem não consegue interpretar.':'A execução parou antes de terminar o programa.';
  let hint='Revise o trecho indicado e consulte os comandos no Manual. A mensagem original está disponível abaixo.';
  let kind=syntax?'syntax':'runtime';
  const set=(nextTitle,nextDetail,nextHint)=>{title=nextTitle;detail=nextDetail;hint=nextHint;};
  const call=source.match(/\b(?:robot|Robot)\.(\w+)\s*\(/);
  const apiError=/has no attribute|is not a function|cannot find symbol|no field or method|has no member|attempt to call a nil value|attempt to call.*nil/.test(message);
  const undefinedName=message.match(/name ['"]([^'"]+)['"] is not defined|ReferenceError: (\w+) is not defined|cannot find ['"]([^'"]+)['"] in scope|undefined: ([\w.]+)|symbol:\s+variable (\w+)|attempt to (?:call|index).*\(global ['"]([^'"]+)['"]\)/);
  const missingName=undefinedName?.slice(1).find(Boolean);
  if(/Não há sucata/.test(message)) {
    kind='action';set('Não há peça para coletar',state?`Nilo está na coluna ${state.x}, linha ${state.z}, e essa posição está vazia.`:'O coletor foi acionado em uma posição sem sucata.',`Consulte ${commandFor('inspect',language)} para verificar a posição antes de coletar.`);
  } else if(/caminho está bloqueado/.test(message)) {
    kind='action';set('O movimento encontra um obstáculo',state?`Nilo continua na coluna ${state.x}, linha ${state.z}. A posição solicitada está bloqueada ou fora do mapa.`:'A posição solicitada está bloqueada ou fora dos limites do mapa.','Clique nas posições do mapa e escolha uma direção com passagem livre.');
  } else if(/Energia insuficiente/.test(message)) {
    kind='action';set('Bateria insuficiente',state?`Nilo tem ${state.battery}% de bateria. Mover custa 4% e coletar custa 2%.`:'A ação pede mais energia do que Nilo tem disponível.','Revise o trajeto para passar pelo carregador na coluna 1, linha 4.');
  } else if(/Direção desconhecida/.test(message)) {
    kind='action';const value=source.match(/\.(?:move|Move)\(([^)]*)\)/)?.[1]?.trim();
    set('A direção do movimento é inválida',value?`A chamada usa ${value} como argumento. As direções aceitas são "east", "west", "north" e "south".`:'O comando de movimento precisa receber uma direção entre aspas.',`A chamada tem esta forma: ${commandFor('move',language)}`);
  } else if(/depósito está|recarga precisa|base do gerador/.test(message)) {
    kind='action';const target=/depósito/.test(message)?'depósito (coluna 3, linha 6)':/recarga/.test(message)?'carregador (coluna 1, linha 4)':'gerador (coluna 7, linha 4)';
    set('Nilo está fora da estação necessária',`Esta ação só funciona no ${target}.`+(state?` Nilo está na coluna ${state.x}, linha ${state.z}.`:''),'Chegue à estação antes de chamar essa ação.');
  } else if(/inventário está vazio|reparo precisa de 3 peças/.test(message)) {
    kind='action';set('Faltam peças no inventário',/reparo/.test(message)?'O reparo consome três peças.':'Não há peças carregadas para entregar.','Consulte o inventário e recupere os materiais necessários antes dessa ação.');
  } else if(/15\.000|1\.500|demorou demais|ocupado por tempo|saída demais/.test(message)) {
    kind='limit';set('O programa atingiu um limite',/saída demais/.test(message)?'O programa imprimiu mensagens demais.':'A tentativa ultrapassou o limite de tempo ou de repetições.','Confira se a condição do laço pode ficar falsa. Reduza mensagens repetidas no console.');
  } else if(language==='python'&&/TypeError:.*coroutine/.test(message)) {
    set('Uma consulta ficou sem await','O programa usou uma consulta que ainda não havia retornado seu valor.','Aguarde o resultado antes de usá-lo. Por exemplo: energia = await robot.battery().');
  } else if(/sem espera|was never awaited/.test(message)) {
    set('Uma ação ficou sem await','A chamada criou uma ação, mas o programa não aguardou sua conclusão.',`Use await ao aguardar a ação, como em ${commandFor('move',language)}. Em funções auxiliares, aguarde ou retorne a chamada para quem a aguarda.`);
  } else if(/\bawait\s+(?:robot|Robot)\./.test(source)&&!['python','javascript'].includes(language)&&syntax) {
    set(`Essa chamada está na sintaxe de outra linguagem`,`${LANGUAGES[language].name} não usa await para os comandos de Nilo.`,`Nesta linguagem, a chamada tem esta forma: ${commandFor(call?.[1]?.toLowerCase()||'move',language)}`);
  } else if(language==='swift'&&/not marked with 'try'|call can throw/.test(message)) {
    set('Falta try antes da ação','Esta chamada pode falhar, por exemplo se o caminho estiver bloqueado.',`Em Swift, use ${commandFor(call?.[1]||'move',language)}. Se estiver dentro de uma função, declare essa função com throws ou trate o erro com do/catch.`);
  } else if(/TabError|inconsistent use of tabs/.test(message)) {
    set('Tabs e espaços estão misturados','O Python encontrou duas formas diferentes de recuo no mesmo bloco.','Use Organizar código para padronizar recuos equivalentes ou selecione o bloco e ajuste com Indentar/Recuar.');
  } else if(/expected an indented block/.test(message)) {
    const opener=message.match(/after ['"]?(\w+)['"]? statement on line (\d+)/);
    set('Falta recuo dentro do bloco',opener?`O bloco ${opener[1]} da linha ${opener[2]} precisa conter instruções com recuo.`:'Uma linha abriu um bloco, mas a instrução seguinte não foi indentada.','Selecione as instruções que pertencem ao bloco e clique em Indentar. Em Python, use quatro espaços por nível.');
  } else if(/unexpected indent|unindent does not match/.test(message)) {
    set('O recuo não corresponde ao bloco',/unexpected indent/.test(message)?'Esta linha está recuada sem um bloco que exija esse recuo.':'Esta linha voltou para um nível de recuo que não existe no bloco atual.','Alinhe-a às instruções do mesmo bloco. Use Recuar ou Organizar código para ajustar.');
  } else if(/expected ':'/.test(message)) {
    set('Faltam dois-pontos no fim do bloco','Em Python, linhas que abrem if, for, while ou uma função terminam com : .','Adicione : no fim dessa linha e indente as instruções que pertencem ao bloco.');
  } else if(/';' expected|expected ';'/.test(message)&&language==='java') {
    set('Falta ponto e vírgula','Esta instrução Java precisa terminar com ; .','Adicione ; depois da instrução indicada. As linhas que abrem blocos com { não recebem esse ponto e vírgula.');
  } else if(/unterminated string|unclosed string|string literal is not terminated|unfinished string|EOL while scanning/i.test(message)) {
    set('O texto ficou com aspas abertas','O interpretador encontrou o começo de um texto sem as aspas de fechamento.','Feche o texto com o mesmo tipo de aspas usado para abri-lo. Para direções, escreva por exemplo "east".');
  } else if(/was never closed|expected '\)'|'\)' expected/.test(message)) {
    set('Há um delimitador sem fechamento','Um parêntese, colchete ou chave foi aberto e não foi fechado corretamente.','Confira os pares ( ), [ ] e { } no trecho indicado, inclusive nas linhas anteriores.');
  } else if(/'end' expected|expected '}'|'}' expected|reached end of file|unexpected EOF|expected declaration or statement at end/i.test(message)) {
    const block=message.match(/to close ['"]([^'"]+)['"] at line (\d+)/);
    set('Um bloco ficou aberto',block?`O bloco ${block[1]} iniciado na linha ${block[2]} ainda precisa de fechamento.`:'O programa chegou ao final de um bloco sem encontrar seu fechamento.',language==='lua'?'Use end para fechar os blocos de for, while, if e function.':'Confira se cada chave { tem uma chave } correspondente.');
  } else if(apiError&&call&&!missingName) {
    const typed=call[1],closest=METHODS.map(method=>({method,cost:distance(typed.toLowerCase(),method)})).sort((a,b)=>a.cost-b.cost)[0];
    set('Esse comando de Nilo não existe',`O comando ${call[0].slice(0,-1)} não foi encontrado nesta linguagem.`,closest.cost<=2?`Confira a grafia e as maiúsculas. O comando mais próximo é ${commandFor(closest.method,language)}.`:'Consulte a lista de comandos no Manual e confira a grafia, incluindo maiúsculas e minúsculas.');
  } else if(missingName) {
    set(`O nome “${missingName}” não foi definido`,`O programa tentou usar ${missingName} antes de encontrar sua definição.`,['east','west','north','south','scrap','empty'].includes(missingName)?`Esse valor é um texto: escreva "${missingName}" entre aspas.`:missingName==='fmt'&&language==='go'?'Inclua import "fmt" depois de package main para usar fmt.Println.':/^(?:robot|Robot)$/.test(missingName)?`Confira as maiúsculas. Em ${LANGUAGES[language].name}, a chamada tem esta forma: ${commandFor('move',language)}`:'Confira a grafia e as maiúsculas ou declare a variável antes de usá-la.');
  } else if(/Argumentos inválidos|missing.*required.*argument|not enough arguments|missing argument|cannot be applied to given types|too many arguments/.test(message)) {
    set('Os argumentos da chamada não conferem','A chamada recebeu uma quantidade ou um tipo de argumento diferente do esperado.',call&&/move/i.test(call[1])?`O movimento recebe uma direção entre aspas: ${commandFor('move',language)}`:'Confira no Manual os valores que esse comando recebe. Consultas e coleta não recebem argumentos.');
  } else if(/incompatible types|cannot convert value of type|cannot use .* as .* value|TypeError:|unsupported operand|attempt to .* a .* value|attempt to .* a '(?:string|number|nil)'/.test(message)) {
    const conversion=message.match(/(\w+) cannot be converted to (\w+)|cannot convert value of type '([^']+)' to expected argument type '([^']+)'/);
    set('Os tipos dos valores são incompatíveis',conversion?`Foi usado ${conversion[1]||conversion[3]} onde era esperado ${conversion[2]||conversion[4]}.`:'Esta operação recebeu um valor de tipo incompatível, como texto onde era esperado um número.','Confira os valores usados na operação e os tipos retornados pelas consultas do robô.');
  } else if(/ZeroDivisionError|divide by zero|division by zero/.test(message)) {
    set('Não é possível dividir por zero','O divisor desta operação vale zero.','Verifique o divisor antes de fazer a divisão.');
  } else if(/IndexError|index out of range|IndexOutOfBounds/.test(message)) {
    set('Essa posição não existe na lista','O índice usado está fora dos limites da lista.',`Para a posição do robô, use os índices ${language==='lua'?'1 (coluna) e 2 (linha)':'0 (coluna) e 1 (linha)'}. Confira o tamanho de outras listas antes de acessar seus itens.`);
  } else if(/declared and not used|imported and not used/.test(message)) {
    set('Há uma declaração sem uso','Go exige que variáveis locais e importações declaradas sejam usadas.','Use o valor no programa ou remova a declaração/importação que ficou sem uso.');
  } else if(/already been declared|already defined|invalid redeclaration/.test(message)) {
    set('Esse nome foi declarado duas vezes','Duas declarações usam o mesmo nome no mesmo escopo.','Use um nome diferente ou atribua um novo valor à variável que já existe.');
  } else if(/conexão|Sessão local|indisponível|not available/i.test(message)) {
    kind='connection';set('A execução local não está disponível',message.split('\n')[0],'Reabra a versão local do jogo e tente novamente. Seu código foi preservado.');
  } else if(syntax) {
    const token=location.column?source[location.column-1]:null;
    detail=token?`O interpretador não esperava “${token}” nesta posição.`:'O interpretador encontrou uma instrução incompleta ou fora da estrutura esperada.';
    hint='Confira a pontuação e a estrutura dessa linha e da linha anterior. O exemplo da linguagem e o Manual mostram a sintaxe.';
  } else {
    const original=message.split('\n').find(text=>/^(?:\w*Error:|panic:|Exception in thread|Swift\/ErrorType)/.test(text));
    if(original)detail=original.replace(/^.*(?:Error:|panic:)\s*/,'').slice(0,400);
  }
  return {...location,language,kind,title,detail,hint,raw:message};
}

export function diagnosticHTML(diagnostic) {
  const d=diagnostic,location=d.kind==='infrastructure'||d.kind==='connection'?'Falha na execução local':d.line?`Linha ${d.line}${d.column?' · coluna '+d.column:''}`:'Local não informado pelo executor';
  const marker=d.column?'\n'+d.source.slice(0,d.column-1).replace(/[^\t]/g,' ')+'^':'';
  return `<div class="diagnostic-heading"><strong>${escape(d.title)}</strong><span>${escape(LANGUAGES[d.language].name)} · ${escape(location)}</span></div><p>${escape(d.detail)}</p>${d.line?`<pre class="diagnostic-code">${escape(d.source+marker||'(linha vazia)')}</pre>`:''}<p class="diagnostic-hint">${escape(d.hint)}</p>${d.line?`<button type="button" class="diagnostic-jump" data-error-line="${d.line}" data-error-column="${d.column}">Ir para a linha ${d.line} →</button>`:''}<details><summary>Mensagem original</summary><pre>${escape(d.raw)}</pre></details>`;
}
