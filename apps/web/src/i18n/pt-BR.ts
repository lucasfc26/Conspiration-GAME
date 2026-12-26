import { CHARACTERS, RULES, coins, type CharacterId, type ProposalKind } from '@conspiracao/shared';

/** Todos os textos da interface. Para traduzir, crie outro arquivo com o mesmo formato e troque a exportação em index.ts. */
export const ptBR = {
  title: 'CONSPIRAÇÃO',
  tagline: 'No reino dos mentirosos, a verdade é a arma mais perigosa.',
  menu: {
    play: 'Jogar', create: 'Criar sala', join: 'Entrar em sala', collection: 'Coleção', settings: 'Configurações', credits: 'Créditos', howTo: 'Como jogar', tutorial: 'Partida guiada',
    name: 'Seu nome no Conselho', namePlaceholder: 'Ex.: Beatriz', nameNeeded: 'Digite um nome com 2 a 16 letras.',
    code: 'Código da sala', codePlaceholder: 'ABCDE', enter: 'Entrar', back: 'Voltar', publicRooms: 'Salas abertas', noPublic: 'Nenhuma sala aberta agora. Peça o código a um amigo ou crie a sua.',
    playHint: 'Primeira vez? A partida guiada leva uns três minutos.', roomName: 'Nome da sala (opcional)', refresh: 'Atualizar',
    players: (n: number) => `${n} de ${RULES.maxPlayers}`,
  },
  lobby: {
    code: 'Código de convite', copy: 'Copiar código', copyLink: 'Copiar convite', copied: 'Copiado', ready: 'Estou pronto', notReady: 'Ainda não', start: 'Iniciar partida', leave: 'Sair da sala',
    host: 'Anfitrião', isReady: 'Pronto', waiting: 'Aguardando', offline: 'Desconectado', kick: 'Expulsar', mode: 'Modo de jogo', settings: 'Regras da sala', avatar: 'Seu personagem à mesa',
    avatarNote: 'É só a sua aparência. As identidades secretas são sorteadas no início da partida.',
    needPlayers: (n: number) => `Faltam ${n} ${n === 1 ? 'pessoa' : 'pessoas'} para começar`, needReady: 'Aguardando todos ficarem prontos', hostStarts: 'O anfitrião inicia a partida',
    privateRoom: 'Sala privada', publicRoom: 'Sala aberta a qualquer um', turnTime: 'Tempo do turno', responseTime: 'Tempo de resposta', grace: 'Tolerância a quedas', events: 'Eventos do reino',
    startingCoins: 'Moedas iniciais', incomeBonus: 'Bônus de renda', maxRounds: 'Limite de rodadas', noLimit: 'sem limite', seconds: (n: number) => `${n} s`, on: 'Sim', off: 'Não', count: (n: number) => `${n} à mesa`,
  },
  game: {
    round: (n: number, max: number) => (max ? `Rodada ${n} de ${max}` : `Rodada ${n}`), yourTurn: 'Seu turno', turnOf: (n: string) => `Turno de ${n}`, alive: (a: number, t: number) => `${a} de ${t} no Conselho`,
    chooseAction: 'Escolha sua ação', publicActions: 'Ações públicas', identities: 'Declarar uma identidade', bluff: 'Blefe', truth: 'Você tem', waitingFor: (n: string) => `Aguardando ${n}`,
    spectator: 'Você está fora do Conselho, mas pode assistir até o fim.', chooseTarget: 'Contra quem?', chooseAlly: 'Com quem?', chooseCard: (n: string) => `Qual carta de ${n}?`, left: 'Carta da esquerda', right: 'Carta da direita',
    chooseGuess: (n: string) => `Que identidade você procura em ${n}?`, second: 'Usar a Premonição: perguntar por uma segunda', confirm: 'Anunciar', cancel: 'Voltar', deal: 'Propor negociação', noDeal: 'Só comerciar', give: 'Oferecer', take: 'Pedir', amount: 'Quantas moedas?',
    pact: 'Propor pacto', pactText: 'Um pacto é uma promessa de não atacar por uma rodada. Quem quebra vira Traidor.', showCard: 'Mostrar uma carta minha', dontShow: 'Não mostrar', conspiracies: 'Conspirações', noCoins: 'Nada',
    forced: `Você tem ${RULES.forcedCoupAt} moedas ou mais: o Golpe de Estado é obrigatório.`, coins: 'Suas moedas', history: 'Histórico', chat: 'Conversa', secrets: 'Segredos', noSecrets: 'O que você descobrir em segredo aparece aqui. Ninguém mais vê.', say: 'Diga algo ao Conselho', send: 'Enviar', emptyChat: 'O silêncio também é uma jogada.',
    leave: 'Abandonar partida', leaveConfirm: 'Você perderá suas influências e não poderá voltar a esta partida.', stay: 'Ficar', rules: 'Regras', deck: (n: number) => `${n} cartas no baralho`, panel: 'Mostrar histórico',
  },
  decision: {
    declares: (who: string, c: CharacterId) => ({ who, text: 'declara possuir a identidade', of: CHARACTERS[c].ofTitle }),
    pass: 'Continuar', challenge: 'Contestar', allow: 'Permitir', bribe: `Subornar (${coins(RULES.bribeCost)})`, blockAs: (c: CharacterId) => `Bloquear como ${CHARACTERS[c].title}`,
    challengeHint: 'Se for mentira, quem declarou perde uma influência. Se for verdade, quem perde é você.', waiting: 'Aguardando', answered: 'Você já respondeu', sent: 'Enviado…',
    lose: 'Escolha a influência que você vai perder', loseWait: (n: string) => `${n} escolhe a influência que vai perder`, exchange: (n: number) => (n === 1 ? 'Escolha 1 carta para ficar' : `Escolha ${n} cartas para ficar`), exchangeWait: (n: string) => `${n} troca cartas em segredo`, keep: 'Ficar com estas',
    show: 'Escolha a identidade que você vai mostrar a todos', showNote: 'Você não perde a carta. Ela volta para a sua mão, mas a mesa saberá.', showWait: (n: string) => `${n} escolhe o que mostrar`,
    proposal: (who: string, k: ProposalKind) => `${who} propõe ${k === 'alianca' ? 'uma aliança' : k === 'pacto' ? 'um pacto' : 'um negócio'}`,
    proposalText: { alianca: 'Por uma rodada, ninguém de fora pode usar Confisco ou Assassinato contra vocês dois.', pacto: 'Por uma rodada, vocês prometem não se atacar. Quem quebrar vira Traidor.', negocio: 'A troca acontece só se você aceitar.' } satisfies Record<ProposalKind, string>,
    youGet: (n: number) => `Você recebe ${coins(n)}`, youPay: (n: number) => `Você paga ${coins(n)}`, seesCard: 'Você verá uma carta de quem propôs', accept: 'Aceitar', refuse: 'Recusar', cantPay: 'Você não tem moedas suficientes', consentWait: (n: string) => `${n} avalia a proposta`,
  },
  scene: {
    opening: 'O rei está morto', openingText: 'O trono está vazio. Todos à mesa podem mentir.', doubts: (a: string, b: string) => `${a} contesta ${b}`, prove: 'Prove.', truth: 'Era verdade', lie: 'Era mentira',
    lost: (n: string) => `${n} perde uma influência`, shows: (n: string) => `${n} mostra à mesa`, out: (n: string) => `${n} está fora do Conselho`, event: 'Evento do reino', plays: (n: string, t: string | null) => (t ? `${n} conspira contra ${t}` : `${n} conspira`),
  },
  results: { wins: (n: string) => `${n} toma o trono`, youWin: 'O trono é seu', place: (n: number) => `${n}º`, bluffs: 'Blefes', caught: 'Pegos', right: 'Acusações certas', knock: 'Eliminações', back: 'Voltar ao salão', newAchievement: 'Conquista desbloqueada', finish: 'Concluir' },
  collection: { title: 'Coleção', ability: 'Ação', passive: 'Reação', document: 'Documento encontrado', stats: 'Suas estatísticas', achievements: 'Conquistas', locked: 'Ainda não conquistada', localNote: 'Guardado apenas neste navegador.', played: 'Partidas', wins: 'Vitórias', losses: 'Derrotas', bluffs: 'Blefes bem-sucedidos', caught: 'Blefes descobertos', right: 'Acusações corretas', coins: 'Moedas acumuladas', kills: 'Eliminações' },
  settings: { title: 'Configurações', music: 'Música', effects: 'Efeitos', ambience: 'Ambiente', mute: 'Silenciar tudo', reduce: 'Reduzir efeitos visuais', reduceText: 'Desliga tremores, clarões e poeira.', speed: 'Velocidade das cenas', speeds: { 1: 'Normal', 1.5: 'Rápida', 2.5: 'Muito rápida' } as Record<number, string>, close: 'Fechar' },
  crash: { title: 'Algo se quebrou no castelo', text: 'Recarregue a página: sua cadeira na mesa continua reservada.', reload: 'Recarregar' },
  connection: { lost: 'Conexão perdida. Tentando voltar…', connecting: 'Conectando ao castelo…', replaced: 'Esta sessão foi aberta em outra aba.', here: 'Continuar aqui' },
  credits: ['Um jogo original de dedução social para 3 a 8 pessoas.', 'Arte, cenário, música e efeitos gerados pelo próprio projeto, a partir do código em tools/.', 'Fontes: Jacquard 24 e Pixelify Sans (SIL Open Font License).', 'Feito com React, Phaser, NestJS e Socket.IO.'],
};
