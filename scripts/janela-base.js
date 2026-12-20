/**
 * Janela de uma base: cabeçalho com ilustração, cartões (tipo, porte, segurança, manutenção),
 * planta baixa com os cômodos clicáveis e o painel do cômodo selecionado.
 *
 * Cômodo construído: mostra o que é e a mobília. Vaga livre: "+" para construir.
 * Sem vaga selecionada, o painel mostra a visão geral (residentes, benefícios, exterior, registro).
 */
import { L, caminho, esc, mascara, iconeComodo, iconeMobilia, imagemMobilia, IMAGEM_PADRAO } from "./modulo.js";
import * as R from "./regras.js";
import { PORTES, TIPOS, COMODOS, MOBILIAS, PLANTAS, CUSTO } from "./dados.js";
import { gerarPlanta } from "./plantas.js";
import { lerBase, lerAcoes, personagensDe, podeReformarComodos } from "./servidor.js";
import { pedir, mensagemDeErro } from "./socket.js";
import { rolarRendimento, nomePericia } from "./rolagem.js";
import { abrirObra } from "./janela-obra.js";
import { formularioBase, lerFormularioBase } from "./formulario.js";

const { HandlebarsApplicationMixin, ApplicationV2, DialogV2 } = foundry.applications.api;

const dois = (n) => String(n).padStart(2, "0");
/** Minúsculas e sem acentos, para a busca. */
const normalizar = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const lang = () => game.i18n.lang || "pt-BR";
const ts = (v) => R.formatarTS(v, lang());

/** Texto curto de um efeito numérico ("+1 em Conhecimento"). */
function textoEfeito(e) {
	const v = e.valor > 0 ? `+${String(e.valor).replace(".", ",")}` : String(e.valor);
	switch (e.alvo) {
		case "pericia": return `${v} em ${nomePericia(e.chave)}`;
		case "resistencia": return `${v} em testes de resistência`;
		case "defesa": return `${v} na Defesa`;
		case "pv": return `${v} PV`;
		case "pm": return `${v} PM`;
		case "deslocamento": return `${v}m de deslocamento`;
		case "carga": return `${v} espaços de carga`;
		case "vestido": return `${v} ${Math.abs(e.valor) === 1 ? "item vestido" : "itens vestidos"}`;
		case "rd": return `redução de ${e.chave} ${e.valor}`;
		default: return v;
	}
}

/**
 * Soma efeitos iguais da mesma fonte (biblioteca +1 e ídolo +1 → +2 em Conhecimento),
 * guardando as partes para a dica: [{ fonte, valor }].
 */
function somarEfeitos(efeitos) {
	const m = new Map();
	for (const e of efeitos) {
		const k = `${e.alvo}|${e.chave ?? ""}`;
		const atual = m.get(k);
		const partes = [...(atual?.partes ?? []), { fonte: e.fonte, valor: e.valor }];
		m.set(k, { ...e, valor: (atual?.valor ?? 0) + e.valor, partes });
	}
	return [...m.values()];
}

/** Dica de um bônus: de onde vem cada parte dele. */
function origemDoEfeito(e) {
	const linhas = e.partes.map((p) => `${esc(p.fonte ?? "")}: ${esc(textoEfeito({ ...e, valor: p.valor }))}`);
	return `<strong>${esc(L("Beneficios.Origem"))}</strong><br>${linhas.join("<br>")}`;
}

/** Dica de um benefício que não é bônus numérico (efeito de uso, segurança). */
const dicaSimples = (fonte) => `<strong>${esc(L("Beneficios.Origem"))}</strong><br>${esc(fonte)}`;

/**
 * Benefícios já automatizados que não entram no Efeito Ativo: efeitos de uso (escolhidos na
 * hora de rolar) e a segurança de cômodos marcados como automáticos (guarita). Por cômodo.
 */
function beneficiosExtras(base) {
	const porComodo = new Map();
	const junto = (nome, texto, fonte) => {
		if (!porComodo.has(nome)) porComodo.set(nome, []);
		porComodo.get(nome).push({ texto, dica: dicaSimples(fonte) });
	};
	// o nome do cômodo já está no título da linha; a origem completa fica na dica
	const semOrigem = (descricao) => descricao.replace(/\s*\([^)]*\)$/, "");
	const usoTexto = (uso) => L("Beneficios.EfeitoUso", { descricao: semOrigem(uso.descricao) });
	for (const c of R.construidos(base).sort((a, b) => a.vaga - b.vaga)) {
		if (c.danificado) continue;
		const def = COMODOS[c.id];
		const ondeEsta = `${def.nome} (vaga ${String(c.vaga).padStart(2, "0")})`;
		if (def.seguranca && R.comodoAutomatico(c.id)) junto(def.nome, L("Beneficios.Seguranca", { valor: def.seguranca }), ondeEsta);
		if (def.uso) junto(def.nome, usoTexto(def.uso), ondeEsta);
		for (const m of c.mobilias) {
			const uso = R.usoDaMobilia(m, c.id);
			if (uso) junto(def.nome, `${MOBILIAS[m].nome}: ${usoTexto(uso)}`, `${MOBILIAS[m].nome}, em ${ondeEsta}`);
		}
	}
	return porComodo;
}

/** Tipo da base primeiro, depois os cômodos na ordem das vagas. */
function ordenarBeneficios(base, lista) {
	const vaga = new Map();
	for (const c of R.construidos(base)) {
		const nome = COMODOS[c.id].nome;
		vaga.set(nome, Math.min(vaga.get(nome) ?? Infinity, c.vaga));
	}
	return lista.sort((a, b) => (vaga.get(a.origem) ?? -1) - (vaga.get(b.origem) ?? -1));
}

/* ---------------- Planta baixa ---------------- */

const MARGEM = 1.4;

function plantaVista(base, selecionada) {
	const p = gerarPlanta(base.planta, R.capacidade(base));
	if (!p) return null;
	const todos = [...p.comodos, ...p.areas];
	const minX = Math.min(0, ...todos.map((a) => a.x)) - MARGEM;
	const minY = Math.min(0, ...todos.map((a) => a.y)) - MARGEM;
	const maxX = Math.max(p.largura, ...todos.map((a) => a.x + a.w)) + MARGEM;
	const maxY = Math.max(p.altura, ...todos.map((a) => a.y + a.h)) + MARGEM + 1.2;
	const W = maxX - minX;
	const H = maxY - minY;
	const px = (v) => `${(((v - minX) / W) * 100).toFixed(3)}%`;
	const py = (v) => `${(((v - minY) / H) * 100).toFixed(3)}%`;
	const pw = (v) => `${((v / W) * 100).toFixed(3)}%`;
	const ph = (v) => `${((v / H) * 100).toFixed(3)}%`;
	const caixa = (a) => `left:${px(a.x)};top:${py(a.y)};width:${pw(a.w)};height:${ph(a.h)}`;

	const comodos = p.comodos.map((v) => {
		const c = base.comodos[v.n] ?? null;
		const obra = R.obraNaVaga(base, v.n);
		const def = c ? COMODOS[c.id] : null;
		const mobilias = c ? c.mobilias.map((m) => MOBILIAS[m].nome) : [];
		const lado = v.porta.lado;
		const pos = `${Math.round(v.porta.pos * 100)}%`;
		const porta = ["n", "s"].includes(lado) ? `left:${pos}` : `top:${pos}`;
		// cômodo pequeno na tela (plantas de 12 e 15 vagas): só número, ícone, nome e selo de mobília
		const estreito = v.w / W < 0.16 || v.h / W < 0.13;
		return {
			n: v.n,
			numero: dois(v.n),
			estilo: caixa(v),
			porta: { lado, estilo: porta },
			estreito,
			selecionado: Number(selecionada) === v.n,
			construido: !!c,
			danificado: !!c?.danificado,
			emObra: !!obra && !c,
			obraNome: obra && !c ? COMODOS[obra.comodo]?.nome : null,
			nome: def?.nome,
			icone: c ? iconeComodo(c.id) : null,
			mobilias,
			temMobilia: mobilias.length > 0,
			mobiliaTexto: mobilias.join(", "),
			mobiliaMais: mobilias.length > 1
		};
	});

	const areas = p.areas.map((a) => ({ tipo: a.tipo, estilo: caixa(a), rotulo: a.rotulo ? L(`Planta.${a.rotulo}`) : "" }));
	const seta = { estilo: `left:${px(p.entrada.x)};top:${py(p.entrada.y)}` };
	return {
		comodos,
		areas,
		seta,
		proporcao: `${W.toFixed(2)} / ${H.toFixed(2)}`,
		grade: `--t20bs-cel-x:${((1 / W) * 100).toFixed(4)}%;--t20bs-cel-y:${((1 / H) * 100).toFixed(4)}%`,
		escala: pw(5)
	};
}

/** Catálogo com o que dá para construir/comprar no topo (a ordem alfabética continua em cada grupo). */
const disponiveisPrimeiro = (lista) => [...lista.filter((x) => x.pode), ...lista.filter((x) => !x.pode)];

/* ---------------- Janela ---------------- */

export class JanelaBase extends HandlebarsApplicationMixin(ApplicationV2) {
	static DEFAULT_OPTIONS = {
		classes: ["t20bs", "t20bs-janela-base"],
		tag: "div",
		window: { icon: "fa-solid fa-chess-rook", resizable: true, minimizable: true },
		position: { width: 1200, height: 900 },
		actions: {
			vaga: JanelaBase.#aoVaga,
			visaoGeral: JanelaBase.#aoVisaoGeral,
			editarBase: JanelaBase.#aoEditarBase,
			construir: JanelaBase.#aoConstruir,
			colocarComodo: JanelaBase.#aoColocarComodo,
			editarComodo: JanelaBase.#aoEditarComodo,
			abrirGaveta: JanelaBase.#aoAbrirGaveta,
			liberarAcao: JanelaBase.#aoLiberarAcao,
			liberarMover: JanelaBase.#aoLiberarMover,
			demolir: JanelaBase.#aoDemolir,
			moverMobilia: JanelaBase.#aoMoverMobilia,
			fecharGaveta: JanelaBase.#aoFecharGaveta,
			comprarMobilia: JanelaBase.#aoComprarMobilia,
			mobiliaGratis: JanelaBase.#aoMobiliaGratis,
			removerMobilia: JanelaBase.#aoRemoverMobilia,
			reparar: JanelaBase.#aoReparar,
			ampliar: JanelaBase.#aoAmpliar,
			reformar: JanelaBase.#aoReformar,
			registro: JanelaBase.#aoRegistro,
			fundar: JanelaBase.#aoFundar,
			cobrar: JanelaBase.#aoCobrar,
			abrirObra: JanelaBase.#aoAbrirObra,
			adicionarResidente: JanelaBase.#aoAdicionarResidente,
			removerResidente: JanelaBase.#aoRemoverResidente,
			alternarMorador: JanelaBase.#aoAlternarMorador,
			rendimento: JanelaBase.#aoRendimento,
			abrirFicha: JanelaBase.#aoAbrirFicha,
			verMobilia: JanelaBase.#aoVerMobilia
		}
	};

	static PARTS = {
		base: { template: caminho("templates/base.hbs"), scrollable: [".t20bs-rolagem", ".t20bs-painel-corpo", ".t20bs-gaveta-lista"] }
	};

	/** Abre (ou traz para frente) a janela da base. */
	static abrir(baseId) {
		const id = `t20bs-base-${baseId}`;
		const aberta = foundry.applications.instances.get(id);
		if (aberta) return aberta.render({ force: true });
		return new JanelaBase({ id, baseId }).render({ force: true });
	}

	constructor(options = {}) {
		super(options);
		this.baseId = options.baseId;
	}

	/** Vaga selecionada (null = visão geral). */
	vaga = null;
	/** Gaveta lateral aberta: "comodos", "mobilias" ou null. */
	gaveta = null;
	/** A gaveta acabou de abrir: anima só nessa renderização. */
	#gavetaAbrindo = false;
	/** Texto da busca da gaveta (sobrevive às renderizações; zera ao abrir outra gaveta). */
	buscaGaveta = "";
	/** Mobília cuja ilustração aparece no painel do cômodo. */
	mobiliaVista = null;

	get base() {
		return lerBase(this.baseId);
	}

	get title() {
		return this.base?.nome ?? L("Titulo");
	}

	/* ---------------- Contexto ---------------- */

	async _prepareContext(options) {
		const contexto = await super._prepareContext(options);
		const base = this.base;
		if (!base) return { ...contexto, semBase: true };
		const gm = game.user.isGM;
		const porte = R.porteDe(base);
		const amp = R.ampliacao(base);
		const seg = R.seguranca(base);
		if (this.vaga && this.vaga > R.capacidade(base)) this.vaga = null;

		const obras = base.obras.map((o) => ({
			id: o.id,
			titulo: R.descreverObra(base, o),
			custo: ts(o.custo),
			pago: ts(R.totalContribuido(o)),
			pct: Math.min(100, Math.round((R.totalContribuido(o) / (o.custo || 1)) * 100)),
			pronta: R.pronta(o),
			icone: o.tipo === "manutencao" ? "fa-coins" : o.teste ? "fa-dice-d20" : "fa-hammer"
		}));

		return {
			...contexto,
			gm,
			base,
			imagem: base.imagem || IMAGEM_PADRAO,
			registroTotal: base.historico.length,
			sobre: base.grupo ? `${L("Bases")} / ${base.grupo}` : L("Bases"),
			naoFundada: !base.fundada,
			obraFundacao: base.obras.find((o) => o.tipo === "fundacao")?.id,
			tipo: {
				nome: TIPOS[base.tipo].nome,
				icone: TIPOS[base.tipo].icone,
				resumo: TIPOS[base.tipo].resumo,
				podeReformar: base.fundada,
				obraReforma: base.obras.find((o) => o.tipo === "reforma")?.id,
				reforma: L("Reforma.Resumo", { custo: ts(R.reforma(base).custo), cd: R.reforma(base).cd })
			},
			porte: {
				nome: porte.nome,
				exemplos: porte.exemplos,
				proximo: amp ? L("Porte.Proximo", { custo: ts(amp.custo), cd: amp.cd }) : L("Porte.Maximo"),
				podeAmpliar: !!amp && base.fundada,
				obraAmpliacao: base.obras.find((o) => o.tipo === "porte")?.id
			},
			seguranca: { total: seg.total, dica: seg.partes.map((p) => `${p.rotulo}: ${p.valor > 0 ? "+" : ""}${p.valor}`).join("<br>") || L("Seguranca.Nenhuma") },
			manutencao: { valor: ts(R.manutencao(base)), obra: base.obras.find((o) => o.tipo === "manutencao")?.id, aventura: base.aventura },
			obras,
			planta: plantaVista(base, this.vaga),
			capacidade: R.capacidade(base),
			vagasLivres: R.vagasLivres(base),
			nomePlanta: PLANTAS[base.planta].nome,
			...this.#painelEGaveta(base)
		};
	}

	/** Painel lateral e, se aberta, a gaveta com o catálogo da vaga selecionada. */
	#painelEGaveta(base) {
		const painel = this.#painel(base);
		let gaveta = null;
		if (this.gaveta === "comodos" && painel.livre && !painel.obra) {
			gaveta = {
				comodos: true,
				rotulo: `${L("Comodo.Rotulo")} ${painel.numero} · ${L("Planta.EspacoLivreTitulo")}`,
				titulo: L("Construir.Escolher"),
				texto: L("Construir.Texto", { custo: painel.custo, cd: painel.cd }),
				catalogo: disponiveisPrimeiro(painel.catalogo),
				podeConstruir: painel.podeConstruir
			};
		} else if (this.gaveta === "mobilias" && painel.comodo && painel.catalogoMob) {
			gaveta = {
				mobilias: true,
				rotulo: `${L("Comodo.Rotulo")} ${painel.numero} · ${painel.nome}`,
				titulo: L("Mobilia.Adicionar"),
				texto: L("Gaveta.TextoMobilia", { vagas: painel.textoVagasMob }),
				catalogo: disponiveisPrimeiro(painel.catalogoMob)
			};
		}
		if (!gaveta) this.gaveta = null;
		else Object.assign(gaveta, { abrindo: this.#gavetaAbrindo, busca: this.buscaGaveta });
		this.#gavetaAbrindo = false;
		return { painel, gaveta };
	}

	/** Conteúdo do painel lateral. */
	#painel(base) {
		const gm = game.user.isGM;
		if (!this.vaga) return { geral: true, ...this.#visaoGeral(base) };
		const n = this.vaga;
		const c = base.comodos[n];
		const obra = R.obraNaVaga(base, n);

		if (!c) {
			const catalogo = R.catalogoComodos(base).map((x) => ({
				id: x.id,
				nome: x.nome,
				icone: iconeComodo(x.id),
				resumo: x.resumo,
				pode: !x.faltas.length,
				motivo: x.faltas.map((f) => L(`Erros.${f.codigo}`, f.dados ?? {})).join(" · ")
			}));
			return {
				livre: true,
				numero: dois(n),
				obra: obra ? { id: obra.id, titulo: R.descreverObra(base, obra), pago: ts(R.totalContribuido(obra)), custo: ts(obra.custo) } : null,
				catalogo,
				disponiveis: L("Construir.Disponiveis", { n: catalogo.filter((x) => x.pode).length }),
				custo: ts(CUSTO.comodo),
				cd: R.cdComodo(base),
				podeConstruir: base.fundada && !obra
			};
		}

		const def = COMODOS[c.id];
		const maxMob = R.vagasMobilia(c);
		const emObraMob = base.obras.filter((o) => o.tipo === "mobilia" && Number(o.vaga) === n);
		const livresMob = Math.max(0, maxMob - c.mobilias.length - emObraMob.length);
		// ilustração: a do cômodo (mestre) ou a da mobília escolhida (a primeira, por padrão)
		if (!c.mobilias.includes(this.mobiliaVista)) this.mobiliaVista = c.mobilias[0] ?? null;
		const imagem = c.imagem || (this.mobiliaVista ? imagemMobilia(this.mobiliaVista) : "");
		const moradores = def.moradores
			? base.residentes.map((r) => ({
					id: r.id,
					nome: game.actors.get(r.id)?.name ?? r.nome,
					img: game.actors.get(r.id)?.img ?? "icons/svg/mystery-man.svg",
					dentro: c.moradores.includes(r.id),
					pode: gm || !!game.actors.get(r.id)?.isOwner
				}))
			: null;
		return {
			comodo: true,
			numero: dois(n),
			nome: def.nome,
			icone: iconeComodo(c.id),
			imagem,
			legendaImagem: !c.imagem && this.mobiliaVista ? MOBILIAS[this.mobiliaVista].nome : "",
			texto: def.texto,
			resumo: def.resumo,
			notas: c.notas,
			danificado: c.danificado,
			obraReparo: obra?.tipo === "reparo" ? obra.id : null,
			mobilias: c.mobilias.map((m) => ({
				id: m,
				nome: MOBILIAS[m].nome,
				icone: iconeMobilia(m),
				resumo: MOBILIAS[m].resumo,
				vista: !c.imagem && m === this.mobiliaVista
			})),
			mobiliasEmObra: emObraMob.map((o) => ({ id: o.id, nome: MOBILIAS[o.mobilia].nome, icone: iconeMobilia(o.mobilia), pago: ts(R.totalContribuido(o)), custo: ts(o.custo) })),
			livresMob,
			textoVagasMob: L(livresMob === 1 ? "Mobilia.Vaga" : "Mobilia.Vagas", { n: livresMob }),
			catalogoMob: this.gaveta === "mobilias" && livresMob > 0 ? this.#catalogoMobilia(base, n) : null,
			moradores,
			maxMoradores: def.moradores,
			podeMover: gm || (base.moverLiberado && personagensDe().length > 0),
			podeDemolir: base.fundada && podeReformarComodos() && (gm || personagensDe().some((a) => !R.jaAgiu(lerAcoes(), a.id)))
		};
	}

	#catalogoMobilia(base, vaga) {
		return R.catalogoMobilias(base, vaga).map((m) => ({
			id: m.id,
			nome: m.nome,
			icone: iconeMobilia(m.id),
			imagem: imagemMobilia(m.id),
			resumo: m.resumo,
			preco: ts(m.preco),
			pode: !m.faltas.length,
			motivo: m.faltas.map((f) => L(`Erros.${f.codigo}`, f.dados ?? {})).join(" · ")
		}));
	}

	#visaoGeral(base) {
		const gm = game.user.isGM;
		const meus = personagensDe(game.user);
		const residentes = base.residentes.map((r) => {
			const a = game.actors.get(r.id);
			return { id: r.id, nome: a?.name ?? r.nome, img: a?.img ?? "icons/svg/mystery-man.svg", pode: gm || !!a?.isOwner };
		});
		const candidatos = meus.filter((a) => !base.residentes.some((r) => r.id === a.id)).map((a) => ({ id: a.id, nome: a.name }));
		const fontes = new Map();
		for (const r of base.residentes) {
			for (const f of R.beneficiosDoResidente(base, r.id).fontes) {
				const k = f.origem;
				if (!fontes.has(k)) fontes.set(k, { origem: f.origem, efeitos: somarEfeitos(f.efeitos).map((e) => ({ texto: textoEfeito(e), dica: origemDoEfeito(e) })) });
			}
		}
		// efeitos de uso e segurança automática entram junto, no cômodo de onde vêm
		if (base.fundada) {
			for (const [nome, extras] of beneficiosExtras(base)) {
				if (fontes.has(nome)) fontes.get(nome).efeitos.push(...extras);
				else fontes.set(nome, { origem: nome, efeitos: extras });
			}
		}
		// lembretes: só o que o módulo não aplica sozinho
		const lembretes = [];
		if (base.fundada) {
			lembretes.push({ origem: TIPOS[base.tipo].nome, texto: TIPOS[base.tipo].resumo });
			for (const c of R.construidos(base)) {
				if (c.danificado) continue;
				const def = COMODOS[c.id];
				if (!R.comodoAutomatico(c.id)) lembretes.push({ origem: def.nome, texto: def.resumo });
				for (const m of c.mobilias) {
					if (!R.mobiliaAutomatica(m, c.id)) lembretes.push({ origem: MOBILIAS[m].nome, texto: MOBILIAS[m].resumo });
				}
			}
		}
		const maxG = R.maxGargulas(base);
		const obrasG = base.obras.filter((o) => o.tipo === "mobilia" && o.vaga === "exterior");
		return {
			residentes,
			candidatos,
			podeAdicionar: candidatos.length > 0,
			beneficios: ordenarBeneficios(base, [...fontes.values()]),
			lembretes,
			exterior: maxG > 0 ? {
				gargulas: base.gargulas,
				max: maxG,
				icone: iconeMobilia("gargulaAnimada"),
				imagem: imagemMobilia("gargulaAnimada"),
				podeComprar: base.gargulas + obrasG.length < maxG,
				preco: ts(MOBILIAS.gargulaAnimada.preco),
				obras: obrasG.map((o) => ({ id: o.id }))
			} : null,
			acoes: this.#acoesVista(meus),
			mover: { liberado: base.moverLiberado },
			empreendimento: base.tipo === "empreendimento" && base.fundada ? {
				usado: base.ultimoRendimento === base.aventura,
				bonus: R.bonusEmpreendimento(base),
				residentes: residentes.filter((r) => r.pode)
			} : null
		};
	}

	/** Ação entre aventuras de cada personagem (o mestre vê os de todos os jogadores). */
	#acoesVista(meus) {
		const acoes = lerAcoes();
		const fmt = new Intl.DateTimeFormat(lang(), { dateStyle: "short" });
		const lista = meus.map((a) => {
			const usada = acoes[a.id];
			return {
				id: a.id,
				nome: a.name,
				img: a.img ?? "icons/svg/mystery-man.svg",
				agiu: !!usada,
				texto: usada ? L("Acoes.Usou", { obra: usada.texto, quando: fmt.format(new Date(usada.quando)) }) : L("Acoes.Disponivel")
			};
		});
		return { lista, algumaUsada: lista.some((x) => x.agiu) };
	}

	/* ---------------- Ações ---------------- */

	/** Faz o pedido e mostra o erro, se houver. */
	async #pedir(tipo, dados) {
		try {
			return await pedir(tipo, { baseId: this.baseId, ...dados });
		} catch (e) {
			ui.notifications.warn(mensagemDeErro(e));
			return null;
		}
	}

	async #novaObra(pedido) {
		const r = await this.#pedir("iniciarObra", { pedido });
		if (r?.obraId) abrirObra(this.baseId, r.obraId, { recemCriada: true });
	}

	static #aoVaga(_ev, alvo) {
		const n = Number(alvo.dataset.vaga);
		this.vaga = this.vaga === n ? null : n;
		// vaga livre: o catálogo de cômodos já abre na gaveta
		const base = this.base;
		const livre = this.vaga && !base?.comodos[this.vaga] && !R.obraNaVaga(base, this.vaga);
		this.gaveta = livre ? "comodos" : null;
		this.#gavetaAbrindo = !!livre;
		this.#focarBusca = !!livre;
		this.buscaGaveta = "";
		this.render();
	}

	static #aoVisaoGeral() {
		this.vaga = null;
		this.gaveta = null;
		this.render();
	}

	static async #aoEditarBase() {
		const base = this.base;
		const dados = await DialogV2.prompt({
			window: { title: L("Edicao.Titulo", { nome: base.nome }), icon: "fa-solid fa-pen" },
			classes: ["t20bs-dialogo"],
			position: { width: 520 },
			content: formularioBase(base),
			ok: { label: L("Salvar"), icon: "fa-solid fa-floppy-disk", callback: (_e, botao) => lerFormularioBase(botao.form) },
			rejectClose: false
		});
		if (!dados) return;
		const cap = PORTES[dados.porte]?.comodos ?? 0;
		const perde = Object.keys(base.comodos).filter((v) => Number(v) > cap).length;
		if (perde && !(await DialogV2.confirm({ window: { title: L("Edicao.Titulo", { nome: base.nome }) }, content: `<p>${L("Edicao.PerdeComodos", { n: perde })}</p>` }))) return;
		await this.#pedir("editarBase", { dados });
	}

	static async #aoConstruir(_ev, alvo) {
		await this.#fecharGaveta();
		await this.#novaObra({ tipo: "comodo", vaga: this.vaga, comodo: alvo.dataset.comodo });
	}

	static async #aoColocarComodo(_ev, alvo) {
		await this.#fecharGaveta();
		await this.#pedir("definirComodo", { vaga: this.vaga, comodo: alvo.dataset.comodo });
	}

	static async #aoEditarComodo() {
		const base = this.base;
		const c = base.comodos[this.vaga];
		if (!c) return;
		const opcoes = Object.entries(COMODOS)
			.sort((a, b) => a[1].nome.localeCompare(b[1].nome, "pt-BR"))
			.map(([id, d]) => `<option value="${id}" ${id === c.id ? "selected" : ""}>${esc(d.nome)}</option>`)
			.join("");
		const dados = await DialogV2.prompt({
			window: { title: L("Comodo.EditarTitulo", { n: dois(this.vaga) }), icon: "fa-solid fa-pen" },
			classes: ["t20bs-dialogo"],
			position: { width: 480 },
			content: `<div class="t20bs-form">
				<label>${L("Comodo.Tipo")}<select name="comodo"><option value="">${L("Comodo.Demolir")}</option>${opcoes}</select></label>
				<label>${L("Comodo.Imagem")}<file-picker name="imagem" type="image" value="${esc(c.imagem)}"></file-picker></label>
				<label>${L("Comodo.Notas")}<textarea name="notas" rows="3">${esc(c.notas)}</textarea></label>
				<label class="t20bs-check"><input type="checkbox" name="danificado" ${c.danificado ? "checked" : ""}> ${L("Comodo.Danificado")}</label>
			</div>`,
			ok: {
				label: L("Salvar"),
				icon: "fa-solid fa-floppy-disk",
				callback: (_e, botao) => {
					const f = new foundry.applications.ux.FormDataExtended(botao.form).object;
					return { comodo: f.comodo, imagem: f.imagem ?? "", notas: f.notas ?? "", danificado: !!f.danificado };
				}
			},
			rejectClose: false
		});
		if (!dados) return;
		if (dados.comodo !== c.id) {
			await this.#pedir("definirComodo", { vaga: this.vaga, comodo: dados.comodo });
			if (!dados.comodo) return;
		}
		await this.#pedir("editarComodo", { vaga: this.vaga, dados: { imagem: dados.imagem, notas: dados.notas, danificado: dados.danificado } });
	}

	/** Esc fecha a gaveta antes de fechar a janela. */
	/** Quem estava digitando na busca continua digitando depois de um redesenho. */
	async _preRender(context, options) {
		await super._preRender?.(context, options);
		const ativo = document.activeElement;
		if (ativo?.name === "buscaGaveta" && this.element?.contains(ativo)) this.#focarBusca = true;
	}

	_onRender(context, options) {
		super._onRender?.(context, options);
		const busca = this.element.querySelector('input[name="buscaGaveta"]');
		if (busca) {
			busca.addEventListener("input", () => {
				this.buscaGaveta = busca.value;
				this.#filtrarGaveta();
			});
			this.#filtrarGaveta();
			// recém-aberta: o cursor já vai para a busca
			if (this.#focarBusca) {
				busca.focus({ preventScroll: true });
				busca.setSelectionRange(busca.value.length, busca.value.length);
			}
		}
		this.#focarBusca = false;
		if (this.#escLigado) return;
		this.#escLigado = true;
		this.element.addEventListener("keydown", (ev) => {
			if (ev.key !== "Escape" || !this.gaveta) return;
			ev.preventDefault();
			ev.stopPropagation();
			this.#fecharGaveta();
		});
	}
	#escLigado = false;
	#focarBusca = false;

	/** Esconde os itens do catálogo que não batem com a busca (sem acento, sem caixa). */
	#filtrarGaveta() {
		const raiz = this.element.querySelector(".t20bs-gaveta");
		if (!raiz) return;
		const termos = normalizar(this.buscaGaveta).split(/\s+/).filter(Boolean);
		let visiveis = 0;
		for (const li of raiz.querySelectorAll(".t20bs-catalogo li[data-busca]")) {
			const texto = normalizar(li.dataset.busca);
			const mostra = termos.every((t) => texto.includes(t));
			li.hidden = !mostra;
			if (mostra) visiveis++;
		}
		const vazia = raiz.querySelector(".t20bs-gaveta-vazia");
		if (vazia) vazia.hidden = visiveis > 0;
	}

	/** Mestre: libera um personagem (ou todos) para agir de novo. */
	static async #aoLiberarAcao(_ev, alvo) {
		await this.#pedir("liberarAcao", { actorId: alvo.dataset.ator || null });
	}

	/** Mestre: libera ou bloqueia a mudança de mobílias nesta base. */
	static async #aoLiberarMover() {
		await this.#pedir("liberarMover", { liberado: !this.base?.moverLiberado });
	}

	/** Reforma de cômodo: demole o da vaga e abre o catálogo para escolher o novo. */
	static async #aoDemolir() {
		const base = this.base;
		const n = this.vaga;
		const c = base?.comodos[n];
		if (!c) return;
		const nome = COMODOS[c.id].nome;
		const faltas = R.faltasParaDemolir(base, n);
		if (faltas.length) {
			const motivo = faltas.map((f) => L(`Erros.${f.codigo}`, f.dados ?? {})).join(". ");
			return ui.notifications.warn(L("Demolir.Bloqueado", { motivo }));
		}
		const perdidas = c.mobilias.map((m) => MOBILIAS[m].nome);
		const ok = await DialogV2.confirm({
			window: { title: L("Demolir.Titulo", { nome }), icon: "fa-solid fa-person-digging" },
			classes: ["t20bs-dialogo"],
			content: `<div class="t20bs-form">
				<p>${L("Demolir.Texto", { nome: esc(nome), n: dois(n) })}</p>
				${perdidas.length ? `<p class="t20bs-perigo-texto"><i class="fa-solid fa-triangle-exclamation"></i> ${L("Demolir.Perde", { mobilias: esc(perdidas.join(", ")) })}</p>` : ""}
			</div>`,
			yes: { label: L("Demolir.Confirmar"), icon: "fa-solid fa-person-digging" },
			rejectClose: false
		});
		if (!ok) return;
		const r = await this.#pedir("demolirComodo", { vaga: n });
		if (!r) return;
		ui.notifications.info(L("Demolir.Feito", { nome }));
		// a vaga ficou livre: já abre o catálogo para reconstruir
		this.vaga = n;
		this.gaveta = "comodos";
		this.#gavetaAbrindo = true;
		this.#focarBusca = true;
		this.buscaGaveta = "";
		this.render();
	}

	/** Leva uma mobília deste cômodo para outro que atenda aos requisitos dela. */
	static async #aoMoverMobilia(_ev, alvo) {
		const base = this.base;
		const m = alvo.dataset.mobilia;
		if (!base || !MOBILIAS[m]) return;
		const nome = MOBILIAS[m].nome;
		const destinos = R.destinosDaMobilia(base, this.vaga, m);
		const livres = destinos.filter((d) => !d.faltas.length);
		if (!livres.length) return ui.notifications.info(L("Mover.Nenhum", { nome }));
		const opcoes = destinos
			.map((d) => {
				const pode = !d.faltas.length;
				const motivo = d.faltas.map((f) => L(`Erros.${f.codigo}`, f.dados ?? {})).join(" · ");
				return `<label class="t20bs-opcao-tipo ${pode ? "" : "bloqueado"}">
					<input type="radio" name="destino" value="${d.vaga}" ${d === livres[0] ? "checked" : ""} ${pode ? "" : "disabled"}>
					<span class="t20bs-ico comodo" style="${mascara(iconeComodo(d.id))}"></span>
					<span><strong>${esc(d.nome)} · ${dois(d.vaga)}</strong>${pode ? "" : `<em>${esc(motivo)}</em>`}</span>
				</label>`;
			})
			.join("");
		const destino = await DialogV2.prompt({
			window: { title: L("Mover.Titulo", { nome }), icon: "fa-solid fa-right-left" },
			classes: ["t20bs-dialogo"],
			position: { width: 440 },
			content: `<div class="t20bs-form">
				<p>${L("Mover.Texto", { nome: esc(nome) })}</p>
				<div class="t20bs-opcoes-tipo">${opcoes}</div>
			</div>`,
			ok: { label: L("Mover.Confirmar"), icon: "fa-solid fa-right-left", callback: (_e, botao) => botao.form.elements.destino.value },
			rejectClose: false
		});
		if (!destino) return;
		await this.#pedir("moverMobilia", { origem: this.vaga, destino: Number(destino), mobilia: m });
	}

	static #aoAbrirGaveta(_ev, alvo) {
		this.gaveta = alvo.dataset.gaveta;
		this.#gavetaAbrindo = true;
		this.#focarBusca = true;
		this.buscaGaveta = "";
		this.render();
	}

	/** Fecha a gaveta com a animação de saída e redesenha. */
	static async #aoFecharGaveta() {
		await this.#fecharGaveta();
	}

	async #fecharGaveta() {
		if (!this.gaveta) return;
		this.gaveta = null;
		const els = this.element?.querySelectorAll(".t20bs-gaveta, .t20bs-gaveta-fundo") ?? [];
		if (els.length && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			els.forEach((e) => e.classList.add("fechando"));
			await new Promise((r) => setTimeout(r, 180));
		}
		this.render();
	}

	static async #aoComprarMobilia(_ev, alvo) {
		const vaga = alvo.dataset.exterior ? "exterior" : this.vaga;
		await this.#fecharGaveta();
		await this.#novaObra({ tipo: "mobilia", vaga, mobilia: alvo.dataset.mobilia });
	}

	static async #aoMobiliaGratis(_ev, alvo) {
		const vaga = alvo.dataset.exterior ? "exterior" : this.vaga;
		await this.#fecharGaveta();
		await this.#pedir("adicionarMobilia", { vaga, mobilia: alvo.dataset.mobilia });
	}

	static async #aoRemoverMobilia(_ev, alvo) {
		const vaga = alvo.dataset.exterior ? "exterior" : this.vaga;
		const nome = MOBILIAS[alvo.dataset.mobilia]?.nome;
		if (!(await DialogV2.confirm({ window: { title: L("Mobilia.Remover") }, content: `<p>${L("Mobilia.ConfirmarRemover", { nome })}</p>` }))) return;
		await this.#pedir("removerMobilia", { vaga, mobilia: alvo.dataset.mobilia });
	}

	static async #aoReparar() {
		await this.#novaObra({ tipo: "reparo", vaga: this.vaga });
	}

	static async #aoAmpliar() {
		await this.#novaObra({ tipo: "porte" });
	}

	static async #aoFundar() {
		await this.#novaObra({ tipo: "fundacao" });
	}

	static async #aoReformar() {
		const base = this.base;
		const aberta = base.obras.find((o) => o.tipo === "reforma");
		if (aberta) return abrirObra(this.baseId, aberta.id);
		const r = R.reforma(base);
		const opcoes = Object.entries(TIPOS)
			.filter(([id]) => id !== base.tipo)
			.map(([id, t], i) => {
				const perdidos = R.perdidosNaReforma(base, id).map((c) => COMODOS[c.id].nome);
				return `<label class="t20bs-opcao-tipo">
					<input type="radio" name="tipo" value="${id}" ${i === 0 ? "checked" : ""}>
					<i class="${t.icone}"></i>
					<span><strong>${esc(t.nome)}</strong><em>${esc(t.resumo)}</em>
					${perdidos.length ? `<em class="perigo">${L("Reforma.Perde", { comodos: esc(perdidos.join(", ")) })}</em>` : ""}</span>
				</label>`;
			})
			.join("");
		const tipoNovo = await DialogV2.prompt({
			window: { title: L("Reforma.Titulo"), icon: "fa-solid fa-trowel-bricks" },
			classes: ["t20bs-dialogo"],
			position: { width: 520 },
			content: `<div class="t20bs-form">
				<p>${L("Reforma.Texto", { atual: esc(TIPOS[base.tipo].nome), custo: ts(r.custo), cd: r.cd })}</p>
				${game.user.isGM ? "" : `<p class="t20bs-dica">${L("Reforma.Aprovacao")}</p>`}
				<div class="t20bs-opcoes-tipo">${opcoes}</div>
			</div>`,
			ok: { label: L("Reforma.Iniciar"), icon: "fa-solid fa-trowel-bricks", callback: (_e, botao) => botao.form.elements.tipo.value },
			rejectClose: false
		});
		if (tipoNovo) await this.#novaObra({ tipo: "reforma", tipoNovo });
	}

	/** Registro de operações: o histórico completo, do mais recente ao mais antigo. */
	static async #aoRegistro() {
		const base = this.base;
		if (!base) return;
		const fmt = new Intl.DateTimeFormat(lang(), { dateStyle: "short", timeStyle: "short" });
		const itens = [...base.historico].reverse()
			.map((h) => `<li><time>${esc(fmt.format(new Date(h.quando)))}</time><span>${esc(h.texto)}</span></li>`)
			.join("");
		await DialogV2.prompt({
			window: { title: L("Registro.Titulo", { nome: base.nome }), icon: "fa-solid fa-scroll", resizable: true },
			classes: ["t20bs", "t20bs-registro"],
			position: { width: 560, height: 600 },
			content: itens ? `<ol class="t20bs-registro-lista">${itens}</ol>` : `<p class="t20bs-texto-suave">${L("Registro.Vazio")}</p>`,
			ok: { label: L("Registro.Fechar"), icon: "fa-solid fa-check" },
			rejectClose: false
		});
	}

	static async #aoCobrar() {
		const base = this.base;
		const aberta = base.obras.find((o) => o.tipo === "manutencao");
		if (aberta) return abrirObra(this.baseId, aberta.id);
		await this.#pedir("iniciarObra", { pedido: { tipo: "manutencao" } });
	}

	static #aoAbrirObra(_ev, alvo) {
		abrirObra(this.baseId, alvo.dataset.obra);
	}

	static async #aoAdicionarResidente() {
		const sel = this.element.querySelector("select[name='novoResidente']");
		if (sel?.value) await this.#pedir("adicionarResidente", { actorId: sel.value });
	}

	static async #aoRemoverResidente(_ev, alvo) {
		await this.#pedir("removerResidente", { actorId: alvo.dataset.ator });
	}

	static async #aoAlternarMorador(_ev, alvo) {
		const c = this.base.comodos[this.vaga];
		if (!c) return;
		const id = alvo.dataset.ator;
		const moradores = c.moradores.includes(id) ? c.moradores.filter((m) => m !== id) : [...c.moradores, id];
		await this.#pedir("editarComodo", { vaga: this.vaga, dados: { moradores } });
	}

	static async #aoRendimento() {
		const actorId = this.element.querySelector("select[name='rendimentoAtor']")?.value;
		const administrou = !!this.element.querySelector("input[name='rendimentoAdministrou']")?.checked;
		if (!actorId) return;
		try {
			await rolarRendimento(this.baseId, actorId, administrou);
		} catch (e) {
			ui.notifications.warn(mensagemDeErro(e));
		}
	}

	static #aoVerMobilia(_ev, alvo) {
		this.mobiliaVista = alvo.dataset.mobilia;
		this.render();
	}

	static #aoAbrirFicha(_ev, alvo) {
		game.actors.get(alvo.dataset.ator)?.sheet?.render(true);
	}
}

/** Redesenha as janelas abertas de bases (quando a configuração muda). */
export function redesenharJanelasBase() {
	for (const app of foundry.applications.instances.values()) {
		if (app instanceof JanelaBase && app.rendered) {
			if (!app.base) app.close();
			else app.render();
		}
	}
}

