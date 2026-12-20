// One reading, listening and writing activity per unit. Answers stay on the server.
import {extraUnits} from './modules.mjs';
const originals = [
  ['A1','Primeiros encontros',
    ['My name is Sam. I live in Recife, but I am from London.','Where is Sam from?',['Recife','London','Dublin'],1,'“From” indica origem. “Live in” indica onde alguém mora.'],
    ['My English class starts at nine, but I arrive at eight.','When does class start?',['At nine','At eight','At ten'],0,'“Starts” indica o início, enquanto “arrive” indica a chegada.'],
    ['Complete com o verbo ser: “I ___ a student.”',['am'],'Para falar de si, use “I am”.']],
  ['A2','Uma viagem de trem',
    ['The last train left at six. We got there ten minutes later, so we took a bus.','Why did they take a bus?',['It was cheaper.','The station was closed.','They missed the train.'],2,'“Ten minutes later” mostra que chegaram depois da partida.'],
    ['We usually travel on Fridays. This week we are going on Thursday instead.','When are they travelling this week?',['Friday','Thursday','Saturday'],1,'“Instead” sinaliza a mudança de plano.'],
    ['Escreva no passado: “We go to London by train.”',['we went to london by train'],'O passado simples de “go” é “went”.']],
  ['B1','Histórias e planos',
    ['I have been working remotely since May. Before that, I commuted for an hour each way.','What has changed?',['The speaker works from home.','The trip now takes two hours.','The speaker stopped working.'],0,'O presente perfeito contínuo descreve uma situação iniciada no passado e ainda em curso.'],
    ['I was going to call you, but by the time I got home you had already left.','What happened first?',['The call was made.','The speaker got home.','The listener left.'],2,'“Had already left” é anterior ao outro evento passado.'],
    ['Complete com duas palavras: “If I had time, I ___ ___ more.” (viajaria)',['would travel'],'Em uma hipótese no presente usamos “would” + verbo.']],
  ['B2','Argumentos e decisões',
    ['The trial reduced costs. Even so, the board refrained from rolling it out, citing a lack of long-term evidence.','What did the board decide?',['Extend it nationwide.','Hold off on expanding it.','Reduce the budget.'],1,'“Refrain from” significa deixar de fazer algo.'],
    ['Had the team been told sooner, the launch could have gone ahead as planned.','What does the speaker imply?',['The notice came too late.','The launch was early.','The team knew in advance.'],0,'“Had the team been told” equivale a “If the team had been told”.'],
    ['Passe para a voz passiva, sem citar o agente: “They postponed the meeting.”',['the meeting was postponed'],'No passado simples, use “was” ou “were” + particípio passado.']],
  ['C1','Nuances de opinião',
    ['Far from dismissing the proposal outright, the critic took issue solely with its underlying assumptions.','What best describes the criticism?',['Unconditional approval','A wholesale rejection','A targeted objection'],2,'“Take issue with” é discordar de um aspecto específico.'],
    ['Compelling though the figures may seem, I would be wary of drawing firm conclusions just yet.','How does the speaker feel?',['Entirely convinced','Cautious despite the evidence','Indifferent to the data'],1,'“Though” introduz concessão e “wary” indica cautela.'],
    ['Reescreva começando com “Rarely”: “I have rarely seen such clarity.”',['rarely have i seen such clarity'],'Após “rarely” no início, inverta auxiliar e sujeito.']],
  ['C2','Subtexto e precisão',
    ['The committee’s talent for commissioning reports was matched only by its aversion to acting on them.','What is the writer doing?',['Mocking institutional inertia','Praising careful research','Questioning the reports’ accuracy'],0,'A estrutura paralela contrapõe produção de estudos e falta de ação com ironia.'],
    ['To call the reception lukewarm would be to err on the side of generosity.','What was the reception actually like?',['Enthusiastic','Mildly positive','Decidedly negative'],2,'O eufemismo sugere que até “morna” seria uma descrição generosa.'],
    ['Reescreva com “No sooner … than”: “As soon as the verdict was announced, protests erupted.”',['no sooner had the verdict been announced than protests erupted'],'“No sooner” pede inversão no passado perfeito, seguida de “than”.']]
];
const extra=extraUnits();
export const units=originals.flatMap(unit=>[unit,...extra[unit[0]]]);
export const activities=units.flatMap(([level,title,read,listen,write])=>
  [read,listen,write].map((item,type)=>{
    const [passage,prompt,choices,answer,hint]=item;
    return type===2 ? {level,title,type,prompt:passage,answer:prompt,hint:choices} :
      {level,title,type,passage,prompt,choices,answer:choices?choices[answer]:answer,hint};
  })
);
export const normalize=s=>s.trim().toLowerCase().replace(/[.,!?;:]/g,'').replace(/\s+/g,' ');
