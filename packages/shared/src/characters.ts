export const CHARACTER_IDS = [
  'regente',
  'espia',
  'marechal',
  'mercador',
  'inquisidor',
  'assassino',
  'oracula',
  'diplomata',
] as const;

export type CharacterId = (typeof CHARACTER_IDS)[number];

export interface CharacterInfo {
  id: CharacterId;
  /** Título da identidade, usado nas cartas e nas declarações. */
  title: string;
  /** Título com artigo: "o Regente", "a Espiã". */
  withArticle: string;
  /** Contração com "de": "do Regente", "da Espiã". */
  ofTitle: string;
  name: string;
  faction: string;
  color: string;
  accent: string;
  quote: string;
  personality: string;
  bio: string;
  /** Documento narrativo exibido na Coleção e nas telas de espera. */
  document: { title: string; text: string };
  actionName: string;
  actionText: string;
  passiveName: string;
  passiveText: string;
}

export const CHARACTERS: Record<CharacterId, CharacterInfo> = {
  regente: {
    id: 'regente',
    title: 'Regente',
    withArticle: 'o Regente',
    ofTitle: 'do Regente',
    name: 'Aldric Veyron',
    faction: 'Coroa',
    color: '#8f2f38',
    accent: '#d5a84b',
    quote: 'O reino não se governa com boas intenções.',
    personality: 'Arrogante, calculista e ambicioso.',
    bio: 'Primo distante do rei morto, Aldric Veyron assinou todos os decretos dos últimos nove invernos. Diz que apenas guarda o trono até que surja um herdeiro. Já mandou ajustar a coroa ao tamanho da própria cabeça.',
    document: {
      title: 'Ordem de serviço, Oficina Real',
      text: '“Reduzir o aro em dois dedos. Entregar sem gravação e sem recibo.” A data é três dias anterior à morte do rei.',
    },
    actionName: 'Tributação',
    actionText: 'Recebe 3 moedas do tesouro real.',
    passiveName: 'Autoridade',
    passiveText: 'Bloqueia a Assistência Financeira de qualquer jogador.',
  },
  espia: {
    id: 'espia',
    title: 'Espiã',
    withArticle: 'a Espiã',
    ofTitle: 'da Espiã',
    name: 'Seraphine',
    faction: 'Espionagem',
    color: '#5b3f8c',
    accent: '#a98be0',
    quote: 'O segredo mais bem guardado é aquele que ninguém sabe que existe.',
    personality: 'Silenciosa, inteligente e manipuladora.',
    bio: 'Ninguém contratou Seraphine. Um dia ela já estava na folha de pagamento, com sala, chave e assinatura do rei. Guarda um caderno por família nobre. O mais grosso é o da própria coroa.',
    document: {
      title: 'Página arrancada de um caderno violeta',
      text: '“A terceira vela do corredor norte foi trocada antes da meia-noite. Quem troca velas em noite de velório?”',
    },
    actionName: 'Investigação',
    actionText: 'Olha em segredo uma das identidades de outro jogador e recebe 1 moeda.',
    passiveName: 'Discrição',
    passiveText: 'Bloqueia uma Investigação feita contra você.',
  },
  marechal: {
    id: 'marechal',
    title: 'Marechal',
    withArticle: 'o Marechal',
    ofTitle: 'do Marechal',
    name: 'Garron Blackthorn',
    faction: 'Exército',
    color: '#5f6b7a',
    accent: '#a83a3a',
    quote: 'A força resolve aquilo que as palavras complicam.',
    personality: 'Autoritário, brutal e disciplinado.',
    bio: 'Garron perdeu metade de um regimento no Passo de Orm obedecendo a uma ordem com o selo real. Nunca soube quem a escreveu. Os soldados que voltaram respondem a ele, não ao trono.',
    document: {
      title: 'Despacho do Passo de Orm',
      text: '“Avancem ao amanhecer. A ponte está segura.” O selo é autêntico. A ponte tinha caído dois dias antes.',
    },
    actionName: 'Confisco',
    actionText: 'Toma até 2 moedas de outro jogador.',
    passiveName: 'Proteção Militar',
    passiveText: 'Bloqueia um Confisco feito contra você.',
  },
  mercador: {
    id: 'mercador',
    title: 'Mercador',
    withArticle: 'o Mercador',
    ofTitle: 'do Mercador',
    name: 'Lucien Goldvein',
    faction: 'Comércio',
    color: '#426b53',
    accent: '#d5a84b',
    quote: 'Toda pessoa tem um preço. A questão é descobrir qual.',
    personality: 'Carismático, ganancioso e oportunista.',
    bio: 'Lucien começou vendendo sal molhado como sal de primeira. Hoje financia as duas margens de toda guerra. O tesouro real lhe deve mais do que existe no tesouro real.',
    document: {
      title: 'Livro-caixa da Casa Goldvein',
      text: '“Um frete, sem declaração de carga, do Cofre Real às catacumbas. Pago adiantado. O cliente pediu para não ser lembrado.”',
    },
    actionName: 'Comércio',
    actionText: 'Recebe a renda do turno e mais 2 moedas adicionais (3 no total).',
    passiveName: 'Negociação',
    passiveText: 'Ao comerciar, pode propor uma troca de moedas que o outro jogador aceita ou recusa.',
  },
  inquisidor: {
    id: 'inquisidor',
    title: 'Inquisidor',
    withArticle: 'o Inquisidor',
    ofTitle: 'do Inquisidor',
    name: 'Malachai',
    faction: 'Igreja',
    color: '#8c6a3a',
    accent: '#e7dcc3',
    quote: 'A verdade não precisa da sua permissão.',
    personality: 'Fanático, metódico e intimidador.',
    bio: 'Malachai anota as confissões em ordem alfabética. Foi o último a entrar nos aposentos do rei com vida e o primeiro a sair em silêncio. Alega segredo de confissão.',
    document: {
      title: 'Registro de confissões, letra A',
      text: '“Aldric, quarto do nome. Falou por uma hora. Pediu perdão por algo que ainda não havia feito.”',
    },
    actionName: 'Interrogatório',
    actionText: 'Obriga outro jogador a mostrar à mesa uma identidade à escolha dele e recebe 1 moeda.',
    passiveName: 'Silenciamento',
    passiveText: 'Bloqueia uma Investigação feita contra você.',
  },
  assassino: {
    id: 'assassino',
    title: 'Assassino',
    withArticle: 'o Assassino',
    ofTitle: 'do Assassino',
    name: 'Kael Noctis',
    faction: 'Submundo',
    color: '#3a3a46',
    accent: '#c23b3b',
    quote: 'Você não ouviu meus passos. Esse foi seu último erro.',
    personality: 'Frio, paciente e impiedoso.',
    bio: 'Kael cobra metade antes e metade depois, e nunca precisou cobrar a segunda duas vezes. Jura que não matou o rei. Ofendeu-se com a pergunta: o serviço foi malfeito.',
    document: {
      title: 'Bilhete sem assinatura',
      text: '“Recusei o trabalho no castelo. Alguém aceitou por menos. Procurem quem ficou rico de repente ou quem parou de dormir.”',
    },
    actionName: 'Assassinato',
    actionText: 'Paga 3 moedas para eliminar uma influência de outro jogador.',
    passiveName: 'Contragolpe',
    passiveText: 'Bloqueia um Assassinato feito contra você.',
  },
  oracula: {
    id: 'oracula',
    title: 'Orácula',
    withArticle: 'a Orácula',
    ofTitle: 'da Orácula',
    name: 'Elysia',
    faction: 'Ocultismo',
    color: '#36508f',
    accent: '#c5cfe6',
    quote: 'O futuro não é escrito. Mas algumas páginas já foram lidas.',
    personality: 'Misteriosa, serena e enigmática.',
    bio: 'Elysia vive na torre construída sobre as ruínas antigas, onde as pedras são quentes no inverno. Avisou o rei com um mês de antecedência. Ele agradeceu e perguntou quem mais sabia.',
    document: {
      title: 'Inscrição copiada das ruínas',
      text: '“Oito se sentam. Oito mentem. A nona cadeira nunca esteve vazia.”',
    },
    actionName: 'Visão',
    actionText: 'Pergunta em segredo se um jogador possui certa identidade (sim ou não) e recebe 1 moeda.',
    passiveName: 'Premonição',
    passiveText: 'Uma vez por partida, a Visão pergunta por duas identidades.',
  },
  diplomata: {
    id: 'diplomata',
    title: 'Diplomata',
    withArticle: 'o Diplomata',
    ofTitle: 'do Diplomata',
    name: 'Valerian Ashford',
    faction: 'Diplomacia',
    color: '#2f5fa8',
    accent: '#dfe6f2',
    quote: 'Uma guerra pode ser vencida com uma espada. Um reino, com palavras.',
    personality: 'Educado, persuasivo e extremamente perigoso.',
    bio: 'Valerian encerrou três guerras e começou quatro, todas com a mesma taça na mão. Conhece o nome dos filhos de cada pessoa à mesa e nunca menciona isso por acaso.',
    document: {
      title: 'Minuta de tratado, sem data',
      text: '“As partes reconhecem o novo soberano de Vhaldris, a saber: ________.” Há oito cópias. Cada uma traz um nome diferente.',
    },
    actionName: 'Aliança',
    actionText: 'Propõe uma aliança: os dois ficam protegidos de Confisco e Assassinato por uma rodada.',
    passiveName: 'Mediação',
    passiveText:
      'Bloqueia um Assassinato contra você, ou a Assistência de quem tem mais moedas que você.',
  },
};

export const isCharacterId = (value: unknown): value is CharacterId =>
  typeof value === 'string' && (CHARACTER_IDS as readonly string[]).includes(value);
