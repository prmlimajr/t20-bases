/**
 * T20 — Bases
 *
 * Bases de aventureiros (Arsenal dos Heróis, cap. 3) para o sistema Tormenta20: lista de bases
 * do mundo, planta baixa com cômodos clicáveis, obras pagas em grupo com teste rolado pelo
 * responsável, cobrança de manutenção e benefícios aplicados nos residentes.
 */
import { MODULE_ID, CFG, L, caminho, log, mascara } from "./modulo.js";
import { registrarSocket, registrarAviso, souMestreAtivo } from "./socket.js";
import { registrarTratadores, sincronizarEfeitos, lerBases, lerBase } from "./servidor.js";
import { JanelaBase, redesenharJanelasBase } from "./janela-base.js";
import { JanelaObra, abrirObra, redesenharObras } from "./janela-obra.js";
import { JanelaLista, redesenharLista } from "./janela-lista.js";

const redesenharTudo = foundry.utils.debounce(() => {
	redesenharLista();
	redesenharJanelasBase();
	redesenharObras();
}, 50);

/** Botão "Bases" no topo do diretório de atores. */
function botaoNoDiretorio(_app, html) {
	const raiz = html instanceof HTMLElement ? html : html?.[0];
	const acoes = raiz?.querySelector(".header-actions");
	if (!acoes || acoes.querySelector(".t20bs-abrir")) return;
	const botao = document.createElement("button");
	botao.type = "button";
	botao.className = "t20bs-abrir";
	botao.innerHTML = `<i class="fa-solid fa-chess-rook"></i> ${L("Bases")}`;
	botao.addEventListener("click", () => JanelaLista.abrir());
	acoes.append(botao);
}

Hooks.once("init", () => {
	game.settings.register(MODULE_ID, CFG.bases, {
		scope: "world",
		config: false,
		type: Object,
		default: {},
		onChange: () => redesenharTudo()
	});
	game.settings.register(MODULE_ID, CFG.reformaComodos, {
		name: "T20BS.Config.ReformaComodos.Nome",
		hint: "T20BS.Config.ReformaComodos.Dica",
		scope: "world",
		config: true,
		type: Boolean,
		default: false,
		onChange: () => redesenharTudo()
	});
	Handlebars.registerHelper("t20bsMascara", (url) => new Handlebars.SafeString(mascara(url)));
	foundry.applications.handlebars.loadTemplates({ "t20bs-geral": caminho("templates/geral.hbs") });
	registrarTratadores();
	Hooks.on("renderActorDirectory", botaoNoDiretorio);
	// garantia além do onChange: na primeira gravação o documento da configuração é criado,
	// e os outros clientes recebem só o createSetting
	const ehDasBases = (doc) => doc?.key === `${MODULE_ID}.${CFG.bases}`;
	for (const hook of ["createSetting", "updateSetting"]) Hooks.on(hook, (doc) => ehDasBases(doc) && redesenharTudo());
	// bolsas mudaram: o modal de obra mostra o saldo de cada personagem
	Hooks.on("updateActor", () => redesenharObras());
	log("inicializado");
});

Hooks.once("ready", () => {
	if (game.system.id !== "tormenta20") ui.notifications.warn(L("SistemaIncompativel"));
	registrarSocket();
	// cobrança de manutenção: o modal aparece para todos que veem a base
	registrarAviso("abrirObra", ({ baseId, obraId }) => {
		const base = lerBase(baseId);
		if (!base || (!game.user.isGM && !base.visivel)) return;
		abrirObra(baseId, obraId);
	});
	game.modules.get(MODULE_ID).api = {
		/** Abre a lista de bases. */
		abrirLista: () => JanelaLista.abrir(),
		/** Abre a janela de uma base pelo id. */
		abrir: (baseId) => JanelaBase.abrir(baseId),
		/** Todas as bases (cópias, só leitura). */
		bases: () => lerBases(),
		JanelaBase,
		JanelaObra,
		JanelaLista
	};
	if (souMestreAtivo()) sincronizarEfeitos().catch((e) => console.error(`${MODULE_ID} | efeitos`, e));
	log("pronto");
});
