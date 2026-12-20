/**
 * Lista das bases do mundo. O mestre cria, abre e exclui; os jogadores veem as bases visíveis.
 */
import { L, caminho, IMAGEM_PADRAO } from "./modulo.js";
import * as R from "./regras.js";
import { TIPOS } from "./dados.js";
import { basesVisiveis } from "./servidor.js";
import { pedir, mensagemDeErro } from "./socket.js";
import { JanelaBase } from "./janela-base.js";
import { formularioBase, lerFormularioBase } from "./formulario.js";

const { HandlebarsApplicationMixin, ApplicationV2, DialogV2 } = foundry.applications.api;

export class JanelaLista extends HandlebarsApplicationMixin(ApplicationV2) {
	static DEFAULT_OPTIONS = {
		id: "t20bs-lista",
		classes: ["t20bs", "t20bs-janela-lista"],
		tag: "div",
		window: { icon: "fa-solid fa-chess-rook", title: "T20BS.Titulo", resizable: true },
		position: { width: 760, height: 620 },
		actions: {
			abrir: JanelaLista.#aoAbrir,
			criar: JanelaLista.#aoCriar,
			excluir: JanelaLista.#aoExcluir
		}
	};

	static PARTS = {
		lista: { template: caminho("templates/lista.hbs"), scrollable: [".t20bs-rolagem"] }
	};

	static abrir() {
		const aberta = foundry.applications.instances.get("t20bs-lista");
		if (aberta) return aberta.render({ force: true });
		return new JanelaLista().render({ force: true });
	}

	async _prepareContext(options) {
		const contexto = await super._prepareContext(options);
		const lang = game.i18n.lang || "pt-BR";
		const bases = basesVisiveis().map((b) => ({
			id: b.id,
			nome: b.nome,
			grupo: b.grupo,
			imagem: b.imagem || IMAGEM_PADRAO,
			tipo: TIPOS[b.tipo].nome,
			porte: R.porteDe(b).nome,
			comodos: `${Object.keys(b.comodos).length}/${R.capacidade(b)}`,
			seguranca: R.seguranca(b).total,
			manutencao: R.formatarTS(R.manutencao(b), lang),
			residentes: b.residentes.length,
			obras: b.obras.length,
			oculta: !b.visivel,
			naoFundada: !b.fundada
		}));
		return { ...contexto, gm: game.user.isGM, bases, vazia: !bases.length };
	}

	static #aoAbrir(_ev, alvo) {
		JanelaBase.abrir(alvo.closest("[data-base]").dataset.base);
	}

	static async #aoCriar() {
		const dados = await DialogV2.prompt({
			window: { title: L("NovaBase"), icon: "fa-solid fa-plus" },
			classes: ["t20bs-dialogo"],
			position: { width: 520 },
			content: formularioBase({ fundada: true }),
			ok: { label: L("Criar"), icon: "fa-solid fa-plus", callback: (_e, botao) => lerFormularioBase(botao.form) },
			rejectClose: false
		});
		if (!dados) return;
		try {
			const r = await pedir("criarBase", { dados });
			if (r?.baseId) JanelaBase.abrir(r.baseId);
		} catch (e) {
			ui.notifications.warn(mensagemDeErro(e));
		}
	}

	static async #aoExcluir(ev, alvo) {
		ev.stopPropagation();
		const id = alvo.closest("[data-base]").dataset.base;
		const nome = basesVisiveis().find((b) => b.id === id)?.nome;
		if (!(await DialogV2.confirm({ window: { title: L("Excluir.Titulo") }, content: `<p>${L("Excluir.Texto", { nome })}</p>` }))) return;
		try {
			await pedir("excluirBase", { baseId: id });
		} catch (e) {
			ui.notifications.warn(mensagemDeErro(e));
		}
	}
}

export function redesenharLista() {
	const app = foundry.applications.instances.get("t20bs-lista");
	if (app?.rendered) app.render();
}
