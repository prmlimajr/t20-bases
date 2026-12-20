/**
 * Modal de uma obra: o grupo paga junto e, se houver teste, um jogador assume a rolagem.
 *
 * - Cada jogador contribui com o valor que quiser, de um dos seus personagens.
 * - Obras com teste: um jogador se marca como responsável; o mestre pode trocar a perícia e
 *   dar um bônus (ajuda, circunstância). Com o valor completo, "Rolar teste" fica disponível.
 * - Obras sem teste (mobília, reparo, manutenção): com o valor completo, "Pagar" fica disponível.
 * - Manutenção: o mestre abre a cobrança (o modal aparece para todos) e pode recusar,
 *   danificando um cômodo ao acaso.
 */
import { L, caminho, iconeComodo, iconeMobilia, imagemMobilia } from "./modulo.js";
import * as R from "./regras.js";
import { COMODOS, MOBILIAS, TIPOS, PORTES } from "./dados.js";
import { lerBase, lerAcoes, personagensDe, tibaresDe } from "./servidor.js";
import { pedir, mensagemDeErro } from "./socket.js";
import { rolarTesteDaObra, nomePericia, valorPericia } from "./rolagem.js";

const { HandlebarsApplicationMixin, ApplicationV2, DialogV2 } = foundry.applications.api;
const lang = () => game.i18n.lang || "pt-BR";
const ts = (v) => R.formatarTS(v, lang());

/** Abre (ou traz para frente) o modal da obra. */
/**
 * @param {object} [opcoes]
 * @param {boolean} [opcoes.recemCriada]  a janela abriu logo depois de o usuário criar a obra:
 *   se ele fechar sem que ninguém tenha entrado com dinheiro ou teste, a obra é desfeita (desistiu)
 */
export function abrirObra(baseId, obraId, { recemCriada = false } = {}) {
	const id = `t20bs-obra-${obraId}`;
	const aberta = foundry.applications.instances.get(id);
	if (aberta) return aberta.render({ force: true });
	return new JanelaObra({ id, baseId, obraId, recemCriada }).render({ force: true });
}

/** Ícone da obra: imagem (cômodo/mobília) ou classe Font Awesome (demais). */
function ilustracao(base, obra) {
	switch (obra.tipo) {
		case "comodo":
		case "reparo": return { img: iconeComodo(obra.comodo), classe: "comodo" };
		case "mobilia": return { img: iconeMobilia(obra.mobilia), classe: "mobilia" };
		case "reforma": return { fa: TIPOS[obra.tipoNovo]?.icone ?? "fa-solid fa-trowel-bricks" };
		case "porte": return { fa: "fa-solid fa-up-right-and-down-left-from-center" };
		case "manutencao": return { fa: "fa-solid fa-coins" };
		default: return { fa: "fa-solid fa-chess-rook" };
	}
}

function detalhe(base, obra) {
	switch (obra.tipo) {
		case "comodo": return COMODOS[obra.comodo]?.texto;
		case "mobilia": return MOBILIAS[obra.mobilia]?.texto;
		case "reforma": return TIPOS[obra.tipoNovo]?.texto;
		case "porte": return L("Obra.DetalhePorte", { porte: PORTES[obra.porteNovo]?.nome, comodos: PORTES[obra.porteNovo]?.comodos });
		case "reparo": return L("Obra.DetalheReparo");
		case "manutencao": return L("Obra.DetalheManutencao");
		case "fundacao": return L("Obra.DetalheFundacao");
		default: return "";
	}
}

export class JanelaObra extends HandlebarsApplicationMixin(ApplicationV2) {
	static DEFAULT_OPTIONS = {
		classes: ["t20bs", "t20bs-janela-obra"],
		tag: "div",
		window: { icon: "fa-solid fa-hammer", resizable: true, minimizable: true },
		position: { width: 560, height: "auto" },
		actions: {
			assumir: JanelaObra.#aoAssumir,
			largar: JanelaObra.#aoLargar,
			contribuir: JanelaObra.#aoContribuir,
			retirar: JanelaObra.#aoRetirar,
			rolar: JanelaObra.#aoRolar,
			pagar: JanelaObra.#aoPagar,
			cancelar: JanelaObra.#aoCancelar,
			recusar: JanelaObra.#aoRecusar,
			aprovar: JanelaObra.#aoAprovar
		}
	};

	static PARTS = {
		obra: { template: caminho("templates/obra.hbs") }
	};

	constructor(options = {}) {
		super(options);
		this.baseId = options.baseId;
		this.obraId = options.obraId;
		this.recemCriada = !!options.recemCriada;
	}

	/** Fechou a janela da obra que acabou de abrir, sem nada nela: desistiu, a obra é desfeita. */
	async _onClose(options) {
		super._onClose?.(options);
		const obra = this.obra;
		if (!this.recemCriada || !obra) return;
		const vazia = !obra.contribuicoes.length && !obra.responsavel && !obra.tentativas;
		const desistivel = obra.criador === game.user.id && obra.aprovada !== false && !["manutencao", "reforma"].includes(obra.tipo);
		if (vazia && desistivel) await this.#pedir("cancelarObra");
	}

	#ocupado = false;
	/** A obra já apareceu nesta janela? (o aviso de cobrança pode chegar antes da configuração) */
	#viu = false;
	/** Personagem escolhido para contribuir/assumir (lembrado entre renderizações). */
	atorId = null;

	get base() {
		return lerBase(this.baseId);
	}

	get obra() {
		return this.base?.obras.find((o) => o.id === this.obraId) ?? null;
	}

	get title() {
		const base = this.base;
		const obra = this.obra;
		return base && obra ? R.descreverObra(base, obra) : L("Obra.Titulo");
	}

	async _prepareContext(options) {
		const contexto = await super._prepareContext(options);
		const base = this.base;
		const obra = this.obra;
		if (!base || !obra) return { ...contexto, encerrada: this.#viu, carregando: !this.#viu };
		this.#viu = true;
		const gm = game.user.isGM;

		const meus = personagensDe(game.user);
		if (!meus.some((a) => a.id === this.atorId)) {
			const preferido = game.user.character && meus.find((a) => a.id === game.user.character.id);
			this.atorId = (preferido ?? meus[0])?.id ?? null;
		}
		const ator = game.actors.get(this.atorId);
		const pago = R.totalContribuido(obra);
		const falta = R.faltaPagar(obra);
		const minha = obra.contribuicoes.find((c) => c.actorId === this.atorId);
		const restanteParaMim = falta + (minha ? minha.valor : 0);
		const bolsa = ator ? tibaresDe(ator) : 0;

		// ação entre aventuras: quem já agiu não assume nem rola (o mestre pode)
		const acoes = lerAcoes();
		const contaAcao = R.gastaAcao(obra);
		const agiu = (id) => contaAcao && R.jaAgiu(acoes, id);
		const responsavel = obra.responsavel ? game.actors.get(obra.responsavel.actorId) : null;
		const responsavelAgiu = !!obra.responsavel && agiu(obra.responsavel.actorId);
		const souResponsavel = !!responsavel?.isOwner;
		const contribuiu = obra.contribuicoes.some((c) => game.actors.get(c.actorId)?.isOwner);
		const pericias = Object.keys(CONFIG.T20?.pericias ?? {})
			.map((k) => ({ id: k, nome: nomePericia(k), ativa: k === obra.pericia }))
			.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

		return {
			...contexto,
			gm,
			podeCancelar: R.podeCancelar(obra, { mestre: gm, userId: game.user.id, meus: meus.map((a) => a.id) }),
			base: { nome: base.nome },
			obra: {
				titulo: R.descreverObra(base, obra),
				icone: ilustracao(base, obra),
				imagem: obra.tipo === "mobilia" ? imagemMobilia(obra.mobilia) : null,
				detalhe: detalhe(base, obra),
				custo: ts(obra.custo),
				pago: ts(pago),
				falta: ts(falta),
				pct: Math.min(100, Math.round((pago / (obra.custo || 1)) * 100)),
				completa: falta === 0,
				teste: obra.teste,
				cd: obra.cd,
				pericia: nomePericia(obra.pericia),
				bonus: obra.bonus,
				tentativas: obra.tentativas,
				manutencao: obra.tipo === "manutencao",
				aprovada: obra.aprovada,
				perdidos: obra.tipo === "reforma" ? R.perdidosNaReforma(base, obra.tipoNovo).map((c) => COMODOS[c.id].nome).join(", ") : ""
			},
			pericias,
			responsavel: obra.responsavel
				? {
						nome: responsavel?.name ?? obra.responsavel.nome,
						img: responsavel?.img ?? "icons/svg/mystery-man.svg",
						valor: responsavel ? valorPericia(responsavel, obra.pericia) : 0,
						meu: souResponsavel,
						agiu: responsavelAgiu
					}
				: null,
			podeAssumir: !!ator && (!obra.responsavel || gm || obra.responsavel.actorId !== this.atorId) && (gm || !agiu(this.atorId)),
			escolhidoAgiu: !!ator && !gm && agiu(this.atorId) ? ator.name : null,
			contribuicoes: obra.contribuicoes.map((c) => {
				const a = game.actors.get(c.actorId);
				return { actorId: c.actorId, nome: a?.name ?? c.nome, img: a?.img ?? "icons/svg/mystery-man.svg", valor: ts(c.valor), pode: gm || !!a?.isOwner };
			}),
			personagens: meus.map((a) => ({ id: a.id, nome: a.name, bolsa: ts(tibaresDe(a)), ativo: a.id === this.atorId, agiu: agiu(a.id) })),
			temPersonagem: meus.length > 0,
			bolsa: ts(bolsa),
			sugestao: Math.max(0, Math.min(restanteParaMim, bolsa)),
			maximo: restanteParaMim,
			minha: minha ? ts(minha.valor) : null,
			podeContribuir: !!ator && restanteParaMim > 0,
			podeRolar: obra.teste && R.pronta(obra) && (gm || (souResponsavel && !responsavelAgiu)),
			responsavelAgiu: responsavelAgiu && !gm,
			esperaResponsavel: obra.teste && !obra.responsavel,
			podePagar: !obra.teste && R.pronta(obra) && (gm || contribuiu),
			ocupado: this.#ocupado
		};
	}

	_onRender(contexto, options) {
		super._onRender(contexto, options);
		// trocar o personagem atualiza a bolsa e a sugestão
		this.element.querySelector("select[name='ator']")?.addEventListener("change", (ev) => {
			this.atorId = ev.currentTarget.value;
			this.render();
		});
		// mestre: perícia e bônus do teste
		this.element.querySelector("select[name='pericia']")?.addEventListener("change", (ev) => this.#pedir("ajustarTeste", { pericia: ev.currentTarget.value }));
		this.element.querySelector("input[name='bonus']")?.addEventListener("change", (ev) => this.#pedir("ajustarTeste", { bonus: Number(ev.currentTarget.value) || 0 }));
		if (contexto.encerrada) setTimeout(() => this.close(), 1200);
	}

	async #pedir(tipo, dados = {}) {
		try {
			return await pedir(tipo, { baseId: this.baseId, obraId: this.obraId, ...dados });
		} catch (e) {
			ui.notifications.warn(mensagemDeErro(e));
			return null;
		}
	}

	/** Evita clique duplo enquanto o pedido está em andamento. */
	async #comTrava(fn) {
		if (this.#ocupado) return;
		this.#ocupado = true;
		this.render();
		try {
			await fn();
		} finally {
			this.#ocupado = false;
			if (this.rendered) this.render();
		}
	}

	static async #aoAssumir() {
		if (this.atorId) await this.#pedir("assumirTeste", { actorId: this.atorId });
	}

	static async #aoLargar() {
		await this.#pedir("assumirTeste", { actorId: null });
	}

	static async #aoContribuir() {
		const valor = Number(this.element.querySelector("input[name='valor']")?.value) || 0;
		if (!this.atorId || valor <= 0) return;
		await this.#comTrava(() => this.#pedir("contribuir", { actorId: this.atorId, valor }));
	}

	static async #aoRetirar(_ev, alvo) {
		await this.#pedir("retirarContribuicao", { actorId: alvo.dataset.ator });
	}

	static async #aoRolar() {
		await this.#comTrava(async () => {
			try {
				const r = await rolarTesteDaObra(this.baseId, this.obraId);
				if (r?.sucesso) ui.notifications.info(L(r.automatico ? "Obra.SucessoNatural" : "Obra.Sucesso"));
				else if (r) ui.notifications.warn(r.automatico ? L("Obra.FalhouNatural") : L("Obra.Falhou", { total: r.total, cd: r.cd }));
			} catch (e) {
				ui.notifications.warn(mensagemDeErro(e));
			}
		});
	}

	static async #aoPagar() {
		// o mestre confere todas as bolsas antes de cobrar: se faltar em uma, ninguém paga
		await this.#comTrava(() => this.#pedir("pagarObra"));
	}

	static async #aoCancelar() {
		if (!(await DialogV2.confirm({ window: { title: L("Obra.Cancelar") }, content: `<p>${L("Obra.ConfirmarCancelar")}</p>` }))) return;
		await this.#pedir("cancelarObra");
	}

	static async #aoAprovar() {
		await this.#pedir("aprovarObra");
	}

	static async #aoRecusar() {
		if (!(await DialogV2.confirm({ window: { title: L("Obra.Recusar") }, content: `<p>${L("Obra.ConfirmarRecusar")}</p>` }))) return;
		await this.#pedir("recusarManutencao");
	}
}

/** Redesenha os modais de obra abertos (configuração ou bolsas mudaram). */
export function redesenharObras() {
	for (const app of foundry.applications.instances.values()) {
		if (app instanceof JanelaObra && app.rendered) app.render();
	}
}
