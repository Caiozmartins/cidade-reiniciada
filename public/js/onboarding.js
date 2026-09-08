import {LANGUAGES,lessonFor,commandFor,isLanguageAvailable} from './languages.js';
import {MISSIONS} from './engine.js';
const $=id=>document.getElementById(id),escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function setupOnboarding({runtimes={},getLanguage,getMission,getSaved,save,changeLanguage,startMusic,showMission,isBusy}){
 const dialog=$('welcome-dialog'),coach=$('guide-card'),lesson=$('lesson-dialog');let page=0,selected=getLanguage(),guideStep=-1,highlighted=null,wasError=false;
 const options=$('language-options');
 options.innerHTML='<legend>Linguagens para jogar</legend>'+Object.entries(LANGUAGES).map(([id,lang])=>{const available=isLanguageAvailable(id,runtimes);return `<label><input type="radio" name="start-language" value="${id}" ${available?'':'disabled'}><span><strong>${lang.name}${id==='python'?'<small>PARA COMEÇAR</small>':''}</strong><span>${escape(available?lang.description:Object.keys(runtimes).length?'Indisponível nesta instalação.':'Disponível na versão local do jogo.')}</span><code>${escape(commandFor('move',id))}</code></span></label>`;}).join('');
 function renderWelcome(){const returning=getSaved().onboardingVersion===2;const name=LANGUAGES[selected].name;dialog.setAttribute('aria-labelledby',page?'language-title':'welcome-title');
  $('welcome-page-one').hidden=page!==0;$('welcome-page-two').hidden=page!==1;$('welcome-counter').textContent=page?'02 / 02 · SUA LINGUAGEM':'01 / 02 · BEM-VINDO À CIDADE';$('welcome-back').hidden=page===0;$('welcome-next').textContent=page?`${returning?'Continuar':'Começar'} com ${name} →`:'Conhecer os controles →';
  document.querySelectorAll('input[name="start-language"]').forEach(input=>input.checked=input.value===selected);$('welcome-next').disabled=!isLanguageAvailable(selected,runtimes);
 }
 function openWelcome(languageOnly=false){if(isBusy())return;stopGuide();selected=getLanguage();page=languageOnly?1:0;$('guided-start').checked=!getSaved().onboardingVersion;$('music-start').checked=getSaved().music;renderWelcome();dialog.showModal();}
 function startGuide(){stopGuide();if(getMission()!==0)showMission(0);guideStep=0;wasError=false;coach.hidden=false;renderGuide();}
 function stopGuide(){highlighted?.classList.remove('guide-highlight');highlighted=null;coach.hidden=true;guideStep=-1;}
 function renderGuide(){highlighted?.classList.remove('guide-highlight');const lang=LANGUAGES[getLanguage()];const steps=[
  {target:'.mission-card',title:'1. Entenda seu objetivo',text:'Seu objetivo está neste cartão. O sinal dourado marca o destino de Nilo. Clique no chão para descobrir a coluna e a linha de uma posição.',action:'Entendi o objetivo'},
  {target:'.editor-wrap',title:'2. Aqui você dá as instruções',text:`Você escolheu ${lang.name}. O primeiro comando de movimento já está no editor. ${lessonFor(0,getLanguage()).explain}`,action:'Entendi o comando'},
  {target:'.run-bar',title:'3. Preveja, depois experimente',text:'Até onde você acha que Nilo vai com o código atual? Clique em Executar e acompanhe o movimento. Espere aparecer “'+lang.name+' pronto” se a linguagem ainda estiver carregando.',action:'Aguardando você executar…'},
  {target:'.feedback',title:'4. Observe e ajuste sua ideia',text:wasError?'O console explica o que impediu a execução. Leia a mensagem, consulte o manual e teste uma nova ideia. Erros fazem parte do caminho.':'Compare onde Nilo parou com o sinal dourado. O que ainda falta? Agora altere o programa e teste sua ideia. Cada execução recomeça na posição inicial.',action:'Agora vou tentar sozinho'}
 ];const step=steps[guideStep];if(!step)return;$('guide-title').textContent=step.title;$('guide-text').textContent=step.text;$('guide-count').textContent=`${guideStep+1} / 4`;$('guide-next').textContent=step.action;$('guide-next').disabled=guideStep===2;highlighted=document.querySelector(step.target);highlighted?.classList.add('guide-highlight');if(guideStep===1){$('code-tab').click();if(innerWidth<851)highlighted?.scrollIntoView({behavior:'smooth',block:'center'});}if(guideStep===2&&innerWidth<851)highlighted?.scrollIntoView({behavior:'smooth',block:'center'});coach.classList.toggle('guide-right',guideStep===0);}
 function openLesson(){if(isBusy())return;const l=lessonFor(getMission(),getLanguage());$('lesson-kicker').textContent=`MISSÃO ${String(getMission()+1).padStart(2,'0')} · ${LANGUAGES[getLanguage()].name}`;$('lesson-title').textContent=l.title;$('lesson-body').textContent=l.body;$('lesson-code').textContent=l.example;$('lesson-explain').textContent=l.explain;$('lesson-question').textContent=l.question;lesson.showModal();}
 $('welcome-next').onclick=()=>{if(page===0){page=1;renderWelcome();return;}const guided=$('guided-start').checked;const music=$('music-start').checked;dialog.close();changeLanguage(selected);getSaved().onboardingVersion=2;getSaved().music=music;save();startMusic(music);if(guided)startGuide();else if(!getSaved().completed.includes(getMission()))openLesson();};
 $('welcome-back').onclick=()=>{page=0;renderWelcome();};document.querySelectorAll('input[name="start-language"]').forEach(input=>input.addEventListener('change',()=>{selected=input.value;renderWelcome();}));
 $('menu-btn').onclick=()=>openWelcome(false);
 $('guide-next').onclick=()=>{if(guideStep===3){stopGuide();$('code').focus();}else if(guideStep>=0&&guideStep!==2){guideStep++;renderGuide();}};$('guide-close').onclick=stopGuide;
 $('lesson-open').onclick=openLesson;$('lesson-close').onclick=()=>lesson.close();$('lesson-start').onclick=()=>{lesson.close();$('code').focus();};
 $('repeat-guide').onclick=()=>{$('help-dialog').close();startGuide();};
 window.addEventListener('cidade:run-end',e=>{if(guideStep===2){if(e.detail.success){stopGuide();return;}guideStep=3;wasError=e.detail.error;renderGuide();}});
 window.addEventListener('cidade:mission',e=>{stopGuide();if(e.detail.autoLesson&&!dialog.open&&e.detail.index>0)openLesson();});
 window.addEventListener('cidade:language',()=>{if(guideStep>=0)renderGuide();});
 dialog.addEventListener('cancel',()=>{if(!getSaved().onboardingVersion){getSaved().onboardingVersion=2;save();startGuide();}});
 if(getSaved().onboardingVersion!==2)openWelcome();
 else{const begin=()=>{if(getSaved().music)startMusic(true);};document.addEventListener('pointerdown',begin,{once:true});document.addEventListener('keydown',begin,{once:true});}
 return {openWelcome,startGuide,openLesson};
}
