/**
 * Catálogo das regras de bases (Arsenal dos Heróis, cap. 3): portes, tipos, cômodos e mobílias.
 * Sem dependência do Foundry (testável com node).
 *
 * Cômodo ou mobília com `uso` (mobília também `usoPorComodo[cômodo]`) vira um efeito de uso do
 * sistema nos residentes (opção marcada na hora de rolar):
 * { tipos: ["attack"|"skill"|"spell"|...], mudancas: [{ key: "dano"|"roll"|..., valor }], descricao,
 *   pericias?: ids de perícia ou "oficios" (só vale nessas perícias), custo?: PM a mais/a menos }.
 *
 * `automatico: true` marca o que já é aplicado por inteiro (ex.: segurança da guarita): sai dos
 * lembretes e vai para os benefícios. Cômodos e mobílias com `efeitos` ou `uso` também.
 *
 * Ícones de cômodos e mobílias: assets/icones/<comodos|mobilias>/<id>.svg (máscaras
 * coloridas pelo CSS). Ilustração de cada mobília: assets/mobilias/<id>.jpg.
 *
 * Benefícios numéricos ficam em `efeitos`, no formato { alvo, chave?, valor }:
 *   pericia (chave = id da perícia do sistema), resistencia (Fort/Ref/Von), defesa, pv, pm,
 *   deslocamento (metros), carga (espaços), rd (chave = tipo de dano), vestido (itens vestidos).
 * O que não dá para aplicar como número fica só no texto (lembrete).
 */

/** Tabela 3-6. Custos e manutenção em T$. */
export const PORTES = Object.freeze([
	{ id: "minima", nome: "Mínima", custo: 1000, manutencao: 100, comodos: 0, exemplos: "Quarto em uma estalagem, tenda reforçada, carroça coberta" },
	{ id: "modesta", nome: "Modesta", custo: 3000, manutencao: 300, comodos: 3, exemplos: "Casebre, gruta, barcaça" },
	{ id: "basica", nome: "Básica", custo: 6000, manutencao: 600, comodos: 6, exemplos: "Casa, torre pequena, caverna, veleiro" },
	{ id: "formidavel", nome: "Formidável", custo: 10000, manutencao: 1000, comodos: 9, exemplos: "Casarão, torre média, complexo de cavernas, nau" },
	{ id: "grandiosa", nome: "Grandiosa", custo: 15000, manutencao: 1500, comodos: 12, exemplos: "Forte, torre grande, galeão" },
	{ id: "suprema", nome: "Suprema", custo: 21000, manutencao: 2100, comodos: 15, exemplos: "Castelo, cidadela" }
]);

/** Índices de porte usados como pré-requisito. */
export const PORTE = Object.freeze({ minima: 0, modesta: 1, basica: 2, formidavel: 3, grandiosa: 4, suprema: 5 });

export const TIPOS = Object.freeze({
	centroPoder: {
		nome: "Centro de Poder",
		icone: "fa-solid fa-hat-wizard",
		resumo: "Os residentes recebem +1 PM.",
		texto: "A base foi construída sobre um centro de energias mágicas, como um bosque feérico, um pedaço de solo sagrado ou uma intersecção de linhas energéticas. Os residentes recebem +1 PM.",
		efeitos: [{ alvo: "pm", valor: 1 }]
	},
	empreendimento: {
		nome: "Empreendimento",
		icone: "fa-solid fa-store",
		resumo: "Uma vez por intervalo, um residente testa Inteligência + cômodos e a base rende esse valor em tibares.",
		texto: "A base é parte de um negócio. Uma vez a cada intervalo entre aventuras, um residente pode fazer um teste de Inteligência, com um bônus igual ao número de cômodos que a base pode ter. A base rende um número de tibares igual ao resultado do teste. O residente pode gastar sua ação nesse intervalo administrando o negócio; se fizer isso, recebe o dobro de dinheiro.",
		efeitos: []
	},
	esconderijo: {
		nome: "Esconderijo",
		icone: "fa-solid fa-mask",
		resumo: "Os residentes recebem +1 em testes de resistência.",
		texto: "A base está em um local oculto ou disfarçado, longe de olhos indiscretos. Os residentes recebem +1 em testes de resistência.",
		efeitos: [{ alvo: "resistencia", valor: 1 }]
	},
	fortificacao: {
		nome: "Fortificação",
		icone: "fa-solid fa-chess-rook",
		resumo: "Ela recebe +5 em segurança e seus residentes recebem +1 na Defesa.",
		texto: "A base é uma estrutura fortificada, como uma torre ou um forte, ou está localizada em um ponto de difícil acesso. Ela recebe +5 em segurança e seus residentes recebem +1 na Defesa.",
		seguranca: 5,
		efeitos: [{ alvo: "defesa", valor: 1 }]
	},
	movel: {
		nome: "Móvel",
		icone: "fa-solid fa-sailboat",
		resumo: "A base é um veículo (deslocamento 12m) e os residentes recebem +1,5m de deslocamento.",
		texto: "A base é um veículo terrestre (deslocamento 12m) ou aquático (deslocamento de natação 12m), como uma carroça ou navio. Se for um veículo aquático, ela não pode submergir (a menos que tenha o cômodo domo protetor). Em ambos os casos, por estarem acostumados à estrada, os residentes recebem +1,5m em seu deslocamento.",
		efeitos: [{ alvo: "deslocamento", valor: 1.5 }]
	},
	residencia: {
		nome: "Residência",
		icone: "fa-solid fa-house-chimney",
		resumo: "Cada residente recebe +3 PV e, uma vez por aventura, um prato especial.",
		texto: "A base é um local confortável e aconchegante, onde os aventureiros podem descansar e relaxar. Cada residente recebe +3 PV e, uma vez por aventura, pode receber os benefícios de um prato especial descrito em Tormenta20 (p. 162).",
		efeitos: [{ alvo: "pv", valor: 3 }]
	}
});

const P = (chave, valor = 1) => ({ alvo: "pericia", chave, valor });

/**
 * Tabela 3-7. `pre`: { porte: índice mínimo, comodos: [ids exigidos], tipo: tipo de base exigido }.
 * Um cômodo com `pre.tipo` é destruído se a base for reformada para outro tipo.
 * `pericias`: perícias que o cômodo melhora (o ídolo dourado e o mapa-múndi aumentam esses bônus).
 */
export const COMODOS = Object.freeze({
	adega: {
		nome: "Adega",
		resumo: "Aumenta o efeito de preparados e poções",
		texto: "Um espaço subterrâneo repleto de barris e garrafas. O efeito de qualquer preparado ou poção ingerido pelos residentes aumenta em +1 por dado."
	},
	alaCriados: {
		nome: "Ala dos Criados",
		resumo: "PM temporários",
		texto: "A base possui serviçais, como pajens e aias. No início de cada aventura, cada residente recebe 1d4 PM temporários por patamar. Esses pontos duram até serem gastos.",
		pre: { porte: PORTE.formidavel }
	},
	armorial: {
		nome: "Armorial",
		resumo: "Uma proficiência",
		texto: "Uma sala repleta de armas e armaduras de todos os tipos. Fornece proficiência com um item a sua escolha (você pode trocar esse item no início de cada aventura)."
	},
	biblioteca: {
		nome: "Biblioteca",
		resumo: "+1 em Conhecimento",
		texto: "Estantes recheadas de livros e pergaminhos. Os residentes recebem +1 em Conhecimento.",
		efeitos: [P("conh")], pericias: ["conh"]
	},
	calabouco: {
		nome: "Calabouço",
		resumo: "+1 em Intimidação e CD de medo",
		texto: "Às vezes o grupo precisa trancafiar criminosos, inimigos ou pessoas inconvenientes. Os residentes recebem +1 em Intimidação e na CD de seus efeitos de medo.",
		efeitos: [P("inti")], pericias: ["inti"]
	},
	camaraMeditacao: {
		nome: "Câmara de Meditação",
		resumo: "+1 em Vontade",
		texto: "Isolado do resto da base, este aposento possui pouca mobília, provavelmente só um tapete e alguns incensários. Fornece aos residentes +1 em Vontade.",
		efeitos: [P("vont")], pericias: ["vont"]
	},
	casaGuarda: {
		nome: "Casa da Guarda",
		resumo: "Segurança +4 e capangas",
		texto: "Esta instalação abriga uma guarnição que protege a base. O bônus em segurança fornecido pela guarita aumenta em +4. Além disso, os guardas podem acompanhar o grupo como um pelotão de infantaria veterano (um parceiro capanga).",
		pre: { porte: PORTE.formidavel, comodos: ["guarita"] }, seguranca: 4
	},
	chapelaria: {
		nome: "Chapelaria",
		resumo: "Vestir um item adicional",
		texto: "Uma sala próxima à entrada da base, onde chapéus, casacos e outras peças são guardados. Os residentes podem se beneficiar de um item vestido adicional.",
		pre: { porte: PORTE.formidavel },
		efeitos: [{ alvo: "vestido", valor: 1 }]
	},
	cozinha: {
		nome: "Cozinha",
		resumo: "Levar pratos para viagem",
		texto: "No início de cada aventura, você pode escolher dois pratos especiais (Tormenta20, p. 162). Os residentes recebem esses pratos embalados para viagem. Cada um ocupa 0,5 espaço e dura até o fim da aventura ou até ser consumido."
	},
	despensa: {
		nome: "Despensa",
		resumo: "Capacidade de carga +2",
		texto: "Um cômodo para armazenar, de forma organizada, as provisões do grupo. O limite de carga dos residentes aumenta em 2 espaços.",
		efeitos: [{ alvo: "carga", valor: 2 }]
	},
	domoProtetor: {
		nome: "Domo Protetor",
		resumo: "Segurança +2 e proteção ambiental",
		texto: "Uma cúpula física ou mágica ao redor da base. A base recebe +2 na segurança e, se for móvel, pode entrar em ambientes inóspitos, como debaixo d'água, sem colocar seus ocupantes em risco.",
		pre: { comodos: ["gabineteMistico"] }, seguranca: 2
	},
	enfermaria: {
		nome: "Enfermaria",
		resumo: "+1 em Cura e testes para estancar",
		texto: "Um espaço para aplicar curativos e tratar de doenças. Os residentes recebem +1 em Cura e em testes para estancar sangramentos ou em testes de morte.",
		efeitos: [P("cura")], pericias: ["cura"]
	},
	estabulo: {
		nome: "Estábulo",
		resumo: "Bônus para animais e monstros",
		texto: "Cada parceiro animal ou monstro aumenta um bônus fornecido por ele em +1, a escolha do personagem. Se for uma montaria, em vez disso pode fornecer +3m em seu deslocamento."
	},
	estufa: {
		nome: "Estufa",
		resumo: "+1 na CD de preparados e poções",
		texto: "Uma construção envidraçada, ideal para o cultivo de plantas e ervas raras. Fornece +1 na CD de todos os seus preparados e poções."
	},
	gabineteMistico: {
		nome: "Gabinete Místico",
		resumo: "+1 em Misticismo",
		texto: "Um escritório isolado, equipado com escrivaninhas e apetrechos para estudos arcanos. Os residentes recebem +1 em Misticismo.",
		efeitos: [P("mist")], pericias: ["mist"]
	},
	forjaria: {
		nome: "Forjaria",
		resumo: "+1 no dano de uma arma",
		texto: "Os residentes recebem +1 nas rolagens de dano com uma arma empunhada a sua escolha. Cada residente pode trocar essa arma no início de cada aventura.",
		pre: { comodos: ["oficinaTrabalho"] }
	},
	ginasio: {
		nome: "Ginásio",
		resumo: "+1 em Atletismo e dano desarmado",
		texto: "Uma sala com equipamentos facilmente confundíveis com instrumentos de tortura. Os residentes recebem +1 em Atletismo e nas rolagens de dano com ataques desarmados e armas naturais.",
		efeitos: [P("atle")], pericias: ["atle"]
	},
	guarita: {
		nome: "Guarita",
		resumo: "Segurança +4",
		texto: "Uma pequena acomodação de onde um porteiro ou guarda acompanha a entrada e saída de visitantes. A base recebe +4 em segurança.",
		seguranca: 4, automatico: true
	},
	jardimOrnamental: {
		nome: "Jardim Ornamental",
		resumo: "+1 em Enganação",
		texto: "Arbustos, flores, cercas vivas e bancos de pedra formam um ambiente propício para conversas discretas. Fornece +1 em testes de Enganação.",
		efeitos: [P("enga")], pericias: ["enga"]
	},
	laboratorioArcano: {
		nome: "Laboratório Arcano",
		resumo: "Reduz o custo de uma magia arcana",
		texto: "Uma ampliação do gabinete místico. No início de cada aventura, cada residente pode escolher uma de suas magias arcanas. Até o fim da aventura, o custo dessa magia diminui em –1 PM.",
		pre: { comodos: ["gabineteMistico"] },
		uso: { tipos: ["spell"], mudancas: [], custo: -1, descricao: "–1 PM no custo da magia arcana escolhida para a aventura (laboratório arcano)" }
	},
	lavanderia: {
		nome: "Lavanderia",
		resumo: "Aumenta bônus de vestuário",
		texto: "Cada residente pode escolher um de seus itens de vestuário que modifique uma perícia. O item fornece +1 nessa perícia (ou aumenta o bônus em +1). Pode trocar esse item no início de cada aventura."
	},
	memorial: {
		nome: "Memorial",
		resumo: "Bônus para próximo personagem",
		texto: "Um cômodo solene, com retratos de companheiros caídos. Caso um residente morra, o próximo personagem do mesmo jogador recebe +1 em um atributo."
	},
	observatorio: {
		nome: "Observatório",
		resumo: "Rola dois dados em uma perícia",
		texto: "Permite observar os astros e obter vislumbres de eventos futuros. Se for treinado em Misticismo, você pode rolar dois dados e escolher o melhor resultado em um teste de perícia por aventura."
	},
	oficinaTrabalho: {
		nome: "Oficina de Trabalho",
		resumo: "+1 em Ofício",
		texto: "Uma sala com ferramentas e bancadas. Cada residente recebe +1 em um Ofício a sua escolha (pode trocar no início de cada aventura).",
		uso: { tipos: ["skill"], pericias: "oficios", mudancas: [{ key: "roll", valor: 1 }], descricao: "+1 no Ofício escolhido para a aventura (oficina de trabalho)" }
	},
	oratorio: {
		nome: "Oratório",
		resumo: "+1 em Religião",
		texto: "Um cômodo preparado para orações e meditação. Os residentes recebem +1 em Religião.",
		efeitos: [P("reli")], pericias: ["reli"]
	},
	patioTreinamento: {
		nome: "Pátio de Treinamento",
		resumo: "+1 em ataques com uma arma",
		texto: "Um espaço aberto com alvos e bonecos de palha. Os residentes recebem +1 nos testes de ataque com uma arma a sua escolha (podem trocar essa arma no início de cada aventura)."
	},
	quartoCapitao: {
		nome: "Quarto do Capitão",
		resumo: "Segurança +2 e parceiro",
		texto: "A casa da guarda é expandida com os aposentos para um oficial. Aumenta o bônus em segurança da guarita em +2 (total de +10). O capitão conta como um parceiro veterano (atirador, combatente, fortão ou guardião).",
		pre: { comodos: ["casaGuarda"] }, seguranca: 2
	},
	sacada: {
		nome: "Sacada",
		resumo: "+1 em Diplomacia",
		texto: "Uma área aberta, que permite olhar a paisagem e estimula a conversa. Cada residente recebe +1 em Diplomacia.",
		efeitos: [P("dipl")], pericias: ["dipl"]
	},
	salaEstar: {
		nome: "Sala de Estar",
		resumo: "Espaço para três mobílias",
		texto: "O coração da base, onde o grupo conversa, joga Cavillan ou relembra suas aventuras. A sala de estar pode possuir e receber os benefícios de até três mobílias diferentes.",
		mobilias: 3
	},
	salaGuerra: {
		nome: "Sala de Guerra",
		resumo: "+1 em Guerra e Iniciativa",
		texto: "Uma grande mesa e armários com mapas, miniaturas e instrumentos de medição. Os residentes recebem +1 em Guerra e Iniciativa.",
		efeitos: [P("guer"), P("inic")], pericias: ["guer", "inic"]
	},
	salaJogos: {
		nome: "Sala de Jogos",
		resumo: "+1 em Jogatina e recuperação de PM",
		texto: "Os residentes recebem +1 em Jogatina. Além disso, recuperam 1 PM sempre que rolam um 1 natural em um teste relevante, a critério do mestre.",
		efeitos: [P("joga")], pericias: ["joga"]
	},
	salaMapas: {
		nome: "Sala de Mapas",
		resumo: "+2 em buscas e jornadas",
		texto: "Um espaço para arquivar e consultar mapas e instrumentos de navegação. Os residentes recebem +2 em testes de buscas e em testes de perigos complexos relacionados a viagens."
	},
	salaPerigo: {
		nome: "Sala de Perigo",
		resumo: "+2 em testes de treinamento",
		texto: "Um espaço para prática de atividades aventurescas, com bonecos e obstáculos. Os residentes recebem +2 em testes da ação treinamento.",
		pre: { comodos: ["sistemaSeguranca"] }
	},
	salaTesouro: {
		nome: "Sala do Tesouro",
		resumo: "+5% em rolagens de tesouros",
		texto: "Um espaço protegido por uma pesada porta metálica. Qualquer rolagem de d% para definir tesouros aleatórios recebe +5%."
	},
	salaoBaile: {
		nome: "Salão de Baile",
		resumo: "+1 em Nobreza",
		texto: "Um aposento amplo com um belo piso de madeira ou mármore. O costume de receber pessoas fornece aos residentes +1 em Nobreza.",
		efeitos: [P("nobr")], pericias: ["nobr"]
	},
	sauna: {
		nome: "Sauna",
		resumo: "Rola dois dados em uma resistência",
		texto: "Salas repletas de vapor, piscinas quentes e frias. Uma vez por aventura, quando fizer um teste de resistência, cada residente pode rolar dois dados e usar o melhor resultado.",
		pre: { porte: PORTE.formidavel }
	},
	sistemaSeguranca: {
		nome: "Sistema de Segurança",
		resumo: "Segurança +4 e bônus contra armadilhas",
		texto: "Armadilhas mundanas ou mágicas na entrada e nos cômodos fornecem +4 de segurança. Os residentes recebem +2 em testes de resistência contra armadilhas.",
		seguranca: 4,
		uso: { tipos: ["skill"], pericias: ["fort", "refl", "vont"], mudancas: [{ key: "roll", valor: 2 }], descricao: "+2 em testes de resistência contra armadilhas (sistema de segurança)" }
	},
	suite: {
		nome: "Suíte",
		resumo: "+3 PV e descanso confortável",
		texto: "Um quarto amplo e aconchegante. Até dois residentes (que durmam juntos) recebem +3 PV e as condições de descanso na base se tornam confortáveis. Pode ser construída várias vezes.",
		pre: { porte: PORTE.basica }, repetivel: true, moradores: 2
	},
	tabernaculo: {
		nome: "Tabernáculo",
		resumo: "Reduz o custo de uma magia divina",
		texto: "Uma ampliação do oratório. No início de cada aventura, cada residente pode escolher uma de suas magias divinas. Até o fim da aventura, o custo dessa magia diminui em –1 PM.",
		pre: { comodos: ["oratorio"] }
	},
	tablado: {
		nome: "Tablado",
		resumo: "+1 em Atuação",
		texto: "Um palco para ensaiar peças, músicas e outras manifestações artísticas. Os residentes recebem +1 em Atuação.",
		efeitos: [P("atua")], pericias: ["atua"]
	},
	vergel: {
		nome: "Vergel",
		resumo: "+1 em Sobrevivência",
		texto: "Um ambiente externo repleto de árvores e vegetação. Fornece +1 em Sobrevivência.",
		efeitos: [P("sobr")], pericias: ["sobr"]
	}
});

/** Perícias baseadas em Carisma (espelho de corpo numa suíte). */
export const PERICIAS_CARISMA = ["ades", "atua", "dipl", "enga", "inti", "joga"];

/**
 * Tabela 3-8. `onde`: cômodos em que a mobília funciona (sem `onde`, qualquer cômodo).
 * `porComodo`: efeitos que dependem do cômodo onde foi instalada.
 * `exterior`: não ocupa cômodo (gárgula).
 */
export const MOBILIAS = Object.freeze({
	armaduraDecorativa: {
		nome: "Armadura Decorativa", preco: 2000,
		resumo: "+1 na Defesa",
		texto: "Montada em um suporte, esta armadura é um lembrete dos perigos lá fora. Os residentes recebem +1 na Defesa.",
		efeitos: [{ alvo: "defesa", valor: 1 }]
	},
	armarioRemedios: {
		nome: "Armário de Remédios", preco: 2000,
		resumo: "+1 PV por dado de preparados e poções de cura",
		texto: "Instalado em uma enfermaria ou estufa, faz com que seus preparados e poções de cura recuperem +1 PV por dado.",
		onde: ["enfermaria", "estufa"]
	},
	banheira: {
		nome: "Banheira", preco: 300,
		resumo: "Rola dois dados em Fortitude",
		texto: "Instalada em uma suíte, afeta apenas os residentes que dormem nela. Uma vez por aventura, permite rolar dois dados em um teste de Fortitude e usar o melhor resultado.",
		onde: ["suite"]
	},
	bar: {
		nome: "Bar", preco: 1000,
		resumo: "+1 PM",
		texto: "Um balcão com bancos altos, onde os heróis podem beber e relaxar. Pode ser instalado na sala de estar, no salão de baile ou na sala de jogos, e fornece +1 PM aos residentes.",
		efeitos: [{ alvo: "pm", valor: 1 }],
		onde: ["salaEstar", "salaoBaile", "salaJogos"]
	},
	bauReforcado: {
		nome: "Baú Reforçado", preco: 300,
		resumo: "Mais espaço de carga",
		texto: "Colocado na despensa, aumenta o bônus no limite de carga para 3 espaços.",
		onde: ["despensa"],
		porComodo: { despensa: [{ alvo: "carga", valor: 1 }] }
	},
	bigorna: {
		nome: "Bigorna", preco: 500,
		resumo: "Bônus em Ofício ou dano",
		texto: "Instalada na oficina de trabalho, aumenta o bônus em Ofício para +3. Instalada na forjaria, aumenta o bônus em dano para +2.",
		onde: ["oficinaTrabalho", "forjaria"],
		// efeito de uso conforme o cômodo: teste de perícia (Ofício) na oficina, dano na forjaria
		usoPorComodo: {
			oficinaTrabalho: {
				tipos: ["skill"],
				pericias: "oficios",
				mudancas: [{ key: "roll", valor: 1 }],
				descricao: "+1 em testes de Ofício (bigorna na oficina de trabalho)"
			},
			forjaria: {
				tipos: ["attack"],
				mudancas: [{ key: "dano", valor: 1 }],
				descricao: "+1 no dano com a arma escolhida para a forjaria (bigorna)"
			}
		}
	},
	colchaoPenas: {
		nome: "Colchão de Penas Exóticas", preco: 500,
		resumo: "+3 PV",
		texto: "Instalado em uma suíte, aumenta os PV extras em +3.",
		onde: ["suite"],
		porComodo: { suite: [{ alvo: "pv", valor: 3 }] },
		soMoradores: true
	},
	colmeiaPergaminhos: {
		nome: "Colmeia de Pergaminhos", preco: 2500,
		resumo: "Aprende uma magia arcana",
		texto: "Instalada na biblioteca ou no gabinete místico. Conjuradores arcanos aprendem uma magia de qualquer círculo que possam lançar.",
		onde: ["biblioteca", "gabineteMistico"]
	},
	criaturaEmpalhada: {
		nome: "Criatura Empalhada", preco: 1000,
		resumo: "Bônus em dano contra criaturas do mesmo tipo",
		texto: "Uma criatura abatida pelo grupo e empalhada. Fornece um bônus em rolagens de dano contra criaturas do mesmo tipo igual ao patamar da criatura empalhada. O grupo precisa fornecer a carcaça.",
		// efeito de uso do sistema: aparece como opção na janela de ataque dos residentes
		uso: {
			tipos: ["attack"],
			mudancas: [{ key: "dano", valor: 2 }],
			descricao: "+2 no dano contra criaturas do mesmo tipo da criatura empalhada"
		}
	},
	engenhoAutomatizado: {
		nome: "Engenho Automatizado", preco: 3000,
		resumo: "Diminui tempo de fabricação",
		texto: "Instalado na oficina de trabalho, diminui à metade o tempo de fabricação de itens não consumíveis não mágicos na base.",
		onde: ["oficinaTrabalho"]
	},
	espelhoCorpo: {
		nome: "Espelho de Corpo", preco: 2000,
		resumo: "Mais limite de vestuário ou bônus em perícias de Carisma",
		texto: "Instalado na chapelaria, permite usar um item vestido adicional (total de dois adicionais). Instalado numa suíte, concede +1 em testes de perícias baseadas em Carisma.",
		onde: ["chapelaria", "suite"],
		porComodo: { suite: PERICIAS_CARISMA.map((k) => P(k)), chapelaria: [{ alvo: "vestido", valor: 1 }] },
		soMoradores: true
	},
	gargulaAnimada: {
		nome: "Gárgula Animada", preco: 10000,
		resumo: "Segurança +2 e parceiro",
		texto: "Instalada no exterior da base, não ocupa cômodo. Até uma gárgula por categoria de porte acima de básico; cada uma fornece +2 cumulativo em segurança e pode acompanhar o grupo como um parceiro fortão e guardião veterano.",
		exterior: true, seguranca: 2
	},
	idoloDourado: {
		nome: "Ídolo Dourado", preco: 1200,
		resumo: "Mais bônus em perícia",
		texto: "Uma estatueta de ouro maciço. Aumenta um dos bônus em perícias fornecidos pelo cômodo em +1.",
		idolo: true
	},
	lareira: {
		nome: "Lareira", preco: 2500,
		resumo: "+1 na CD de fogo e redução de fogo 2",
		texto: "Instalada na sala de estar, na cozinha ou em uma suíte, fornece +1 na CD de efeitos de fogo e redução de fogo 2.",
		onde: ["salaEstar", "cozinha", "suite"],
		efeitos: [{ alvo: "rd", chave: "fogo", valor: 2 }]
	},
	lustreCristal: {
		nome: "Lustre de Cristal", preco: 2500,
		resumo: "+1 por dado em um efeito de luz",
		texto: "Instalado na sala de estar ou no salão de baile. Uma vez por aventura, aumenta um efeito de luz em +1 por dado.",
		onde: ["salaEstar", "salaoBaile"]
	},
	mapaMundi: {
		nome: "Mapa-Múndi", preco: 1500,
		resumo: "Melhora sala de guerra ou de mapas",
		texto: "Instalado na sala de guerra ou na sala de mapas, aumenta os bônus do cômodo em +1.",
		onde: ["salaGuerra", "salaMapas"],
		porComodo: { salaGuerra: [P("guer"), P("inic")] }
	},
	mesaReunioes: {
		nome: "Mesa de Reuniões", preco: 2000,
		resumo: "Permite trocar iniciativa",
		texto: "Instalada na sala de guerra ou na sala de estar. No início de cada combate, os personagens podem trocar os valores de iniciativa rolados entre si.",
		onde: ["salaGuerra", "salaEstar"]
	},
	obraArte: {
		nome: "Obra de Arte", preco: 2000,
		resumo: "Cura PM",
		texto: "Uma pintura, escultura ou tapeçaria de grande beleza. Uma vez por aventura, cada residente pode curar um número de PM igual ao seu patamar x a quantidade de obras de arte na base."
	},
	planetario: {
		nome: "Planetário", preco: 1500,
		resumo: "Mais um uso do observatório",
		texto: "Instalado no observatório, permite usar o bônus do cômodo uma vez adicional por aventura.",
		onde: ["observatorio"]
	},
	prataria: {
		nome: "Prataria", preco: 2000,
		resumo: "Mais refeições para viagem",
		texto: "Instalada na cozinha, permite preparar uma refeição para viagem adicional.",
		onde: ["cozinha"]
	},
	prateleirasReforcadas: {
		nome: "Prateleiras Reforçadas", preco: 2000,
		resumo: "Perícia treinada",
		texto: "Instaladas na biblioteca, fornecem uma perícia treinada.",
		onde: ["biblioteca"]
	},
	quadroDiagramas: {
		nome: "Quadro de Diagramas", preco: 3000,
		resumo: "Diminui custo de fabricação",
		texto: "Instalado na oficina de trabalho, reduz o custo para fabricar itens mundanos na base para um quarto do preço e o custo para consertar para um oitavo do preço.",
		onde: ["oficinaTrabalho"]
	},
	reliquiaAbencoada: {
		nome: "Relíquia Abençoada", preco: 2500,
		resumo: "Aprende uma magia divina, ou bônus em resistências",
		texto: "Instalada no oratório, fornece a conjuradores divinos uma magia divina de qualquer círculo que possam lançar. Instalada na sala de estar, fornece +1 nos testes de resistência de todos os residentes.",
		onde: ["oratorio", "salaEstar"],
		porComodo: { salaEstar: [{ alvo: "resistencia", valor: 1 }] }
	},
	retratos: {
		nome: "Retratos", preco: 1750,
		resumo: "+5 em testes para ajudar",
		texto: "Pinturas dos próprios membros do grupo, penduradas em um cômodo de uso comum. Os residentes recebem +5 em testes de perícia para ajudar outros residentes.",
		uso: { tipos: ["skill"], mudancas: [{ key: "roll", valor: 5 }], descricao: "+5 em testes de perícia para ajudar outro residente (retratos)" }
	},
	roletaAhleniense: {
		nome: "Roleta Ahleniense", preco: 2000,
		resumo: "Rola novamente um teste",
		texto: "Instalada na sala de jogos, permite que você role novamente um teste de perícia por aventura.",
		onde: ["salaJogos"]
	}
});

/** Variações de planta baixa (todas existem para cada porte com cômodos). */
export const PLANTAS = Object.freeze({
	L: { nome: "Em L", descricao: "Ala principal com uma ala lateral e entrada pelo vestíbulo" },
	patio: { nome: "Pátio", descricao: "Cômodos em U ao redor de um pátio central" },
	varanda: { nome: "Varanda", descricao: "Duas alas e um corredor, com varanda frontal" }
});

/** Custos fixos das regras, em T$. */
export const CUSTO = Object.freeze({ fundacao: 1000, comodo: 1000, cdBase: 20 });
