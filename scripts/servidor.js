/**
 * Guarda as bases e atende os pedidos dos jogadores (no cliente do mestre ativo).
 *
 * As bases ficam na configuração do mundo `t20-bases.bases` ({ [id]: base }). Todos leem;
 * só o mestre grava. Cada pedido confere permissão, aplica a regra (regras.js), cobra as
 * moedas das fichas quando uma obra é concluída e atualiza os Efeitos Ativos dos residentes.
 */
import { MODULE_ID, CFG, FLAG_EFEITO, FLAG_USO, L, log, caminho } from "./modulo.js";
import * as R from "./regras.js";
import { COMODOS } from "./dados.js";
import { registrarTratador, souMestreAtivo, avisarTodos } from "./socket.js";

const falha = (codigo, dados) => {
	throw new R.ErroBase(codigo, dados);
};
const ctx = () => ({ gerarId: () => foundry.utils.randomID(), agora: Date.now() });

/* ---------------- Leitura ---------------- */

/** Todas as bases, normalizadas: { [id]: base }. */
export function lerBases() {
	const bruto = game.settings.get(MODULE_ID, CFG.bases) ?? {};
	const bases = {};
	for (const [id, b] of Object.entries(bruto)) bases[id] = R.normalizarBase({ ...b, id });
	return bases;
}

export const lerBase = (id) => lerBases()[id] ?? null;

/** Bases que o usuário vê (o mestre vê todas). */
export const basesVisiveis = (user = game.user) =>
	Object.values(lerBases())
		.filter((b) => user.isGM || b.visivel)
		.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

/** Personagens que o usuário controla (o mestre: os dos jogadores). */
export function personagensDe(user = game.user) {
	return game.actors
		.filter((a) => a.type === "character" && (user.isGM ? a.hasPlayerOwner || a.isOwner : a.testUserPermission(user, "OWNER")))
		.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

/** Tibares (T$) que o ator tem na bolsa. */
export const tibaresDe = (actor) => R.emTS(actor?.system?.dinheiro ?? {});

/* ---------------- Gravação ---------------- */

/** Personagens que já usaram a ação entre aventuras. */
export const lerAcoes = () => foundry.utils.deepClone(game.settings.get(MODULE_ID, CFG.acoes) ?? {});

async function gravarAcoes(acoes) {
	await game.settings.set(MODULE_ID, CFG.acoes, acoes);
}

/** O personagem ainda pode agir? (o mestre pode rolar por quem já agiu: é a permissão dele) */
function conferirAcao(user, actorId, nome) {
	if (user.isGM) return;
	if (R.jaAgiu(lerAcoes(), actorId)) falha("JaAgiu", { nome: nome ?? game.actors.get(actorId)?.name ?? "" });
}

async function gravar(base) {
	const todas = foundry.utils.deepClone(game.settings.get(MODULE_ID, CFG.bases) ?? {});
	todas[base.id] = base;
	await game.settings.set(MODULE_ID, CFG.bases, todas);
	agendarEfeitos();
}

async function apagar(id) {
	const todas = foundry.utils.deepClone(game.settings.get(MODULE_ID, CFG.bases) ?? {});
	delete todas[id];
	await game.settings.set(MODULE_ID, CFG.bases, todas);
	agendarEfeitos();
}

const baseOuFalha = (id) => lerBase(id) ?? falha("BaseInexistente");

/* ---------------- Permissões ---------------- */

/** Jogadores podem demolir e reconstruir cômodos? (configuração do mestre) */
export const podeReformarComodos = (user = game.user) =>
	user.isGM || !!game.settings.get(MODULE_ID, CFG.reformaComodos);

const soMestre = (user) => {
	if (!user.isGM) falha("SoMestre");
};

/** O ator existe e o usuário é dono dele (ou é o mestre). */
function atorDe(user, actorId) {
	const ator = game.actors.get(actorId);
	if (!ator) falha("AtorInexistente");
	if (!user.isGM && !ator.testUserPermission(user, "OWNER")) falha("SemPermissao");
	return ator;
}

/* ---------------- Moedas ---------------- */

/**
 * Cobra cada contribuição da bolsa do personagem. Confere todas antes de mexer em qualquer
 * ficha: se alguém não tiver mais o valor, ninguém paga.
 */
async function cobrar(cobrancas) {
	const atualizacoes = [];
	for (const c of cobrancas) {
		const ator = game.actors.get(c.actorId);
		if (!ator) falha("AtorInexistente");
		const bolsa = R.pagar(ator.system.dinheiro, c.valor, ator.name);
		atualizacoes.push([ator, { "system.dinheiro.to": bolsa.to, "system.dinheiro.tp": bolsa.tp, "system.dinheiro.tc": bolsa.tc }]);
	}
	for (const [ator, dados] of atualizacoes) await ator.update(dados);
}

/** Confere se cada contribuinte ainda tem o que prometeu. */
function conferirBolsas(obra) {
	for (const c of obra.contribuicoes) {
		const ator = game.actors.get(c.actorId);
		if (!ator) falha("AtorInexistente");
		if (tibaresDe(ator) < c.valor) falha("SaldoInsuficiente", { nome: ator.name, valor: c.valor });
	}
}

/** Face do d20 que valeu (a primeira ativa). */
export const faceDoD20 = (roll) => roll.dice[0]?.results?.find((r) => r.active !== false)?.result ?? null;

/** Lê uma rolagem enviada pelo cliente e confere que é um d20. */
function lerRolagem(dados) {
	let roll;
	try {
		roll = Roll.fromData(dados);
	} catch {
		falha("RolagemInvalida");
	}
	const d20 = roll.dice[0];
	if (!roll._evaluated || !d20 || d20.faces !== 20) falha("RolagemInvalida");
	return roll;
}

/* ---------------- Efeitos Ativos nos residentes ---------------- */

const CAMINHO = {
	pericia: (k) => `system.pericias.${k}.bonus`,
	resistencia: () => "system.modificadores.pericias.resistencia",
	defesa: () => "system.attributes.defesa.bonus",
	pv: () => "system.attributes.pv.bonus.total",
	pm: () => "system.attributes.pm.bonus.total",
	deslocamento: () => "system.attributes.movement.walk.bonus",
	carga: () => "system.attributes.carga.bonus",
	rd: (k) => `system.tracos.resistencias.${k}.bonus`,
	vestido: () => "system.equipamentos.limiteVestido"
};

/**
 * O sistema só soma `pv.bonus.total` / `pm.bonus.total` quando calcula os pontos pelo nível
 * (ficha com classe e sem configuração manual). Nos outros casos ele mantém o máximo digitado
 * e ignora o bônus: aí o efeito soma direto no máximo.
 */
function pontosManuais(ator) {
	if (!ator) return false;
	if (ator.getFlag?.("tormenta20", "lvlconfig")?.manual) return true;
	return !(Number(ator.system?.attributes?.nivel?.value) > 0);
}

/**
 * Mudanças do efeito principal. Valores positivos vão com sinal ("+3"): o Foundry v14 passa o
 * valor por JSON.parse ao carregar ("3" vira o número 3) e o sistema Tormenta20 pula, no
 * detalhamento da ficha (`modifiedFields`), mudanças cujo valor seja o número 3 ou 4 (confunde
 * com o antigo `mode`): o +3 de PV entrava mas sumia da lista de origens. "+3" não vira número
 * e o sistema e o Foundry o avaliam como rolagem (= 3).
 *
 * Com PV/PM manuais, o bônus entra no máximo (para valer) e também em `bonus.total`, que nesse
 * caso o sistema não soma, mas é o campo que a dica de PV/PM da ficha lista como origem.
 */
const mudancasDoEfeito = (mudancas, ator) =>
	mudancas
		.filter((m) => CAMINHO[m.alvo])
		.flatMap((m) => {
			const value = Number(m.valor) > 0 ? `+${Number(m.valor)}` : String(m.valor);
			const mudanca = (key) => ({ key, value, type: "add", phase: "initial", priority: null });
			const chave = CAMINHO[m.alvo](m.chave);
			if (["pv", "pm"].includes(m.alvo) && pontosManuais(ator)) return [mudanca(`system.attributes.${m.alvo}.max`), mudanca(chave)];
			return [mudanca(chave)];
		});

/** Compara chave e valor como texto (um 3 numérico gravado antes difere de "+3" e é regravado). */
const assinatura = (changes) => JSON.stringify((changes ?? []).map((c) => [c.key, String(c.value)]).sort());

/**
 * Nomes das perícias a que o efeito de uso se restringe. O sistema compara com o rótulo da
 * perícia na hora de rolar (`abilityUse.names`), que pode estar como chave de tradução
 * ("T20.SkillVont") ou já traduzido ("Vontade"): vão os dois. "oficios" = todos os Ofícios do
 * personagem (os do sistema e os personalizados, cujo rótulo começa com "Ofício").
 */
function nomesDasPericias(ator, pericias) {
	if (!pericias) return [];
	const nomes = new Set();
	const somar = (rotulo) => {
		if (!rotulo) return;
		nomes.add(rotulo);
		nomes.add(game.i18n.localize(rotulo));
	};
	const config = CONFIG.T20?.pericias ?? {};
	const daFicha = ator?.system?.pericias ?? {};
	if (pericias === "oficios") {
		const oficio = game.i18n.localize("T20.SkillOfic") || "Ofício";
		const ehOficio = (id, rotulo) => CONFIG.T20?.oficios?.has?.(id) || game.i18n.localize(rotulo ?? "").startsWith(oficio);
		for (const [id, p] of Object.entries(config)) if (id !== "ofic" && ehOficio(id, p?.label)) somar(p.label);
		for (const [id, p] of Object.entries(daFicha)) if (id !== "ofic" && ehOficio(id, p?.label)) somar(p.label);
	} else {
		for (const id of pericias) {
			somar(config[id]?.label);
			somar(daFicha[id]?.label);
		}
	}
	return [...nomes].filter(Boolean).sort();
}

/** Efeito de uso (opção na janela de ataque, perícia ou magia) no formato do sistema Tormenta20. */
const dadosDoUso = (base, uso, ator) => ({
	name: uso.nome,
	img: caminho(`assets/icones/${uso.icone}.svg`),
	description: `<p>${foundry.utils.escapeHTML(uso.descricao)}</p><p><em>${foundry.utils.escapeHTML(L("Efeito.Uso", { base: base.nome }))}</em></p>`,
	system: {
		onuse: true,
		abilityUse: {
			description: uso.descricao,
			automatic: false,
			aumenta: false,
			custo: uso.custo ?? null,
			names: nomesDasPericias(ator, uso.pericias),
			types: uso.tipos
		},
		changes: uso.mudancas.map((m) => ({ key: m.key, value: String(m.valor), type: "add", phase: "initial", priority: null }))
	},
	flags: { [MODULE_ID]: { [FLAG_EFEITO]: base.id, [FLAG_USO]: uso.chave } }
});

const assinaturaUso = (d) => {
	const u = d.system.abilityUse;
	return JSON.stringify([d.name, u.description, [...u.types].sort(), [...(u.names ?? [])].sort(), u.custo ?? null, assinatura(d.system.changes)]);
};

/**
 * Cria, atualiza ou remove os efeitos da base em cada personagem:
 * - "Base: <nome>": os bônus numéricos (Efeito Ativo comum);
 * - um efeito de uso por cômodo ou mobília que dá um (ex.: Criatura Empalhada, +2 no dano ao atacar).
 */
export async function sincronizarEfeitos() {
	if (!souMestreAtivo()) return;
	const desejado = new Map();
	for (const base of Object.values(lerBases())) {
		for (const r of base.residentes) {
			if (desejado.has(r.id)) continue; // benefícios de estruturas não se acumulam: vale a primeira base
			desejado.set(r.id, {
				base,
				changes: mudancasDoEfeito(R.beneficiosDoResidente(base, r.id).mudancas, game.actors.get(r.id)),
				usos: R.efeitosDeUso(base, r.id).map((u) => dadosDoUso(base, u, game.actors.get(r.id)))
			});
		}
	}
	for (const ator of game.actors) {
		const nossos = ator.effects.filter((e) => e.getFlag(MODULE_ID, FLAG_EFEITO));
		const atuais = nossos.filter((e) => !e.getFlag(MODULE_ID, FLAG_USO));
		const usosAtuais = nossos.filter((e) => e.getFlag(MODULE_ID, FLAG_USO));
		const quer = desejado.get(ator.id);
		try {
			await sincronizarPrincipal(ator, atuais, quer);
			await sincronizarUsos(ator, usosAtuais, quer?.usos ?? []);
		} catch (e) {
			console.error(`${MODULE_ID} | efeito de ${ator.name}`, e);
		}
	}
}

async function sincronizarPrincipal(ator, atuais, quer) {
	if (!quer?.changes.length) {
		if (atuais.length) await ator.deleteEmbeddedDocuments("ActiveEffect", atuais.map((e) => e.id));
		return;
	}
	const [efeito, ...sobra] = atuais;
	if (sobra.length) await ator.deleteEmbeddedDocuments("ActiveEffect", sobra.map((e) => e.id));
	const nome = L("Efeito.Nome", { base: quer.base.nome });
	const img = "icons/svg/house.svg";
	if (!efeito) {
		await ator.createEmbeddedDocuments("ActiveEffect", [{
			name: nome,
			img,
			description: L("Efeito.Descricao"),
			system: { changes: quer.changes },
			flags: { [MODULE_ID]: { [FLAG_EFEITO]: quer.base.id } }
		}]);
	} else if (efeito.name !== nome || assinatura(efeito.system?.changes) !== assinatura(quer.changes) || efeito.getFlag(MODULE_ID, FLAG_EFEITO) !== quer.base.id) {
		await efeito.update({ name: nome, "system.changes": quer.changes, [`flags.${MODULE_ID}.${FLAG_EFEITO}`]: quer.base.id });
	}
}

/** Um efeito de uso por chave (vaga:mobília ou vaga:cômodo); some quando a mobília sai ou o personagem se muda. */
async function sincronizarUsos(ator, atuais, usos) {
	const porChave = new Map(usos.map((u) => [`${u.flags[MODULE_ID][FLAG_EFEITO]}|${u.flags[MODULE_ID][FLAG_USO]}`, u]));
	const apagar = [];
	const vistos = new Set();
	for (const e of atuais) {
		const k = `${e.getFlag(MODULE_ID, FLAG_EFEITO)}|${e.getFlag(MODULE_ID, FLAG_USO)}`;
		const u = porChave.get(k);
		if (!u || vistos.has(k)) {
			apagar.push(e.id);
			continue;
		}
		vistos.add(k);
		const au = e.system?.abilityUse ?? {};
		const atual = { name: e.name, system: { abilityUse: { description: au.description, types: [...(au.types ?? [])], names: [...(au.names ?? [])], custo: au.custo ?? null }, changes: e.system?.changes } };
		if (assinaturaUso(atual) !== assinaturaUso(u)) {
			const a = u.system.abilityUse;
			await e.update({
				name: u.name,
				img: u.img,
				description: u.description,
				"system.abilityUse.description": a.description,
				"system.abilityUse.types": a.types,
				"system.abilityUse.names": a.names,
				"system.abilityUse.custo": a.custo,
				"system.changes": u.system.changes
			});
		}
	}
	if (apagar.length) await ator.deleteEmbeddedDocuments("ActiveEffect", apagar);
	const criar = [...porChave.entries()].filter(([k]) => !vistos.has(k)).map(([, u]) => u);
	if (criar.length) await ator.createEmbeddedDocuments("ActiveEffect", criar);
}

export const agendarEfeitos = foundry.utils.debounce(() => sincronizarEfeitos().catch((e) => console.error(e)), 250);

/* ---------------- Tratadores ---------------- */

const CAMPOS_EDITAVEIS = ["nome", "grupo", "descricao", "imagem", "tipo", "porte", "planta", "visivel", "fundada", "periciaPadrao", "ajusteSeguranca"];

export function registrarTratadores() {
	registrarTratador("criarBase", async ({ dados }, user) => {
		soMestre(user);
		const base = R.novaBase(dados ?? {}, ctx());
		await gravar(base);
		return { baseId: base.id };
	});

	registrarTratador("editarBase", async ({ baseId, dados }, user) => {
		soMestre(user);
		let base = baseOuFalha(baseId);
		if (dados?.periciaPadrao !== undefined) base = R.definirPericiaPadrao(base, dados.periciaPadrao);
		for (const k of CAMPOS_EDITAVEIS) if (k !== "periciaPadrao" && dados?.[k] !== undefined) base[k] = dados[k];
		const nova = R.normalizarBase(base);
		// porte menor: some com o que não cabe mais
		const cap = R.capacidade(nova);
		for (const vaga of Object.keys(nova.comodos)) if (Number(vaga) > cap) delete nova.comodos[vaga];
		nova.obras = nova.obras.filter((o) => !["comodo", "reparo"].includes(o.tipo) || o.vaga <= cap);
		nova.gargulas = Math.min(nova.gargulas, R.maxGargulas(nova));
		await gravar(nova);
	});

	registrarTratador("excluirBase", async ({ baseId }, user) => {
		soMestre(user);
		await apagar(baseId);
	});

	registrarTratador("iniciarObra", async ({ baseId, pedido }, user) => {
		if (pedido?.tipo === "manutencao") soMestre(user);
		if (!user.isGM && !personagensDe(user).length) falha("SemPersonagem");
		const { base, obra } = R.iniciarObra(baseOuFalha(baseId), pedido, { ...ctx(), mestre: user.isGM, userId: user.id });
		await gravar(base);
		if (!obra.aprovada) {
			ChatMessage.create({
				speaker: { alias: base.nome },
				whisper: game.users.filter((u) => u.isGM).map((u) => u.id),
				content: `<div class="t20bs-cartao"><strong>${foundry.utils.escapeHTML(R.descreverObra(base, obra))}</strong>${L("Chat.PedidoAprovacao", { nome: foundry.utils.escapeHTML(user.name) })}</div>`
			});
		}
		if (obra.tipo === "manutencao") avisarTodos("abrirObra", { baseId, obraId: obra.id });
		return { obraId: obra.id };
	});

	registrarTratador("cancelarObra", async ({ baseId, obraId }, user) => {
		const quem = { mestre: user.isGM, userId: user.id, meus: personagensDe(user).map((a) => a.id) };
		await gravar(R.cancelarObra(baseOuFalha(baseId), obraId, quem));
	});

	registrarTratador("aprovarObra", async ({ baseId, obraId }, user) => {
		soMestre(user);
		await gravar(R.aprovarObra(baseOuFalha(baseId), obraId));
	});

	registrarTratador("ajustarTeste", async ({ baseId, obraId, pericia, bonus }, user) => {
		soMestre(user);
		await gravar(R.ajustarTeste(baseOuFalha(baseId), obraId, { pericia, bonus }));
	});

	registrarTratador("assumirTeste", async ({ baseId, obraId, actorId }, user) => {
		const base = baseOuFalha(baseId);
		const obra = R.obraPorId(base, obraId);
		if (actorId) {
			const ator = atorDe(user, actorId);
			if (R.gastaAcao(obra)) conferirAcao(user, actorId, ator.name);
			if (obra.responsavel && obra.responsavel.actorId !== actorId && !user.isGM) {
				const atual = game.actors.get(obra.responsavel.actorId);
				if (atual && !atual.testUserPermission(user, "OWNER")) falha("JaTemResponsavel", { nome: obra.responsavel.nome });
			}
			await gravar(R.assumirTeste(base, obraId, { actorId, nome: ator.name }));
		} else {
			if (obra.responsavel) atorDe(user, obra.responsavel.actorId);
			await gravar(R.assumirTeste(base, obraId, null));
		}
	});

	registrarTratador("contribuir", async ({ baseId, obraId, actorId, valor }, user) => {
		const ator = atorDe(user, actorId);
		await gravar(R.contribuir(baseOuFalha(baseId), obraId, { actorId, nome: ator.name, valor }, tibaresDe(ator)));
	});

	registrarTratador("retirarContribuicao", async ({ baseId, obraId, actorId }, user) => {
		atorDe(user, actorId);
		await gravar(R.retirarContribuicao(baseOuFalha(baseId), obraId, actorId));
	});

	/** Antes de rolar: tudo pago, responsável definido e as bolsas ainda cobrem. */
	registrarTratador("conferirObra", async ({ baseId, obraId }, user) => {
		const base = baseOuFalha(baseId);
		const obra = R.obraPorId(base, obraId);
		if (!R.pronta(obra)) falha("ObraIncompleta");
		if (obra.teste) {
			atorDe(user, obra.responsavel.actorId);
			conferirAcao(user, obra.responsavel.actorId, obra.responsavel.nome);
		}
		conferirBolsas(obra);
		return true;
	});

	registrarTratador("concluirTeste", async ({ baseId, obraId, roll }, user) => {
		const base = baseOuFalha(baseId);
		const obra = R.obraPorId(base, obraId);
		if (!obra.responsavel) falha("ObraIncompleta");
		atorDe(user, obra.responsavel.actorId);
		conferirAcao(user, obra.responsavel.actorId, obra.responsavel.nome);
		const rolagem = lerRolagem(roll);
		const total = rolagem.total;
		const natural = faceDoD20(rolagem);
		const r = R.concluirTeste(base, obraId, total, ctx(), natural);
		await cobrar(r.cobrancas);
		await gravar(r.base);
		// passou ou falhou, a ação foi feita
		if (R.gastaAcao(obra)) await gravarAcoes(R.gastarAcao(lerAcoes(), obra.responsavel.actorId, { texto: R.descreverObra(base, obra), base: base.nome }, ctx()));
		return { sucesso: r.sucesso, automatico: r.automatico, natural, total, cd: obra.cd };
	});

	registrarTratador("pagarObra", async ({ baseId, obraId }, user) => {
		const base = baseOuFalha(baseId);
		const obra = R.obraPorId(base, obraId);
		const contribuiu = obra.contribuicoes.some((c) => game.actors.get(c.actorId)?.testUserPermission(user, "OWNER"));
		if (!user.isGM && !contribuiu) falha("SemPermissao");
		const r = R.pagarObra(base, obraId, ctx());
		await cobrar(r.cobrancas);
		await gravar(r.base);
		ChatMessage.create({
			speaker: { alias: base.nome },
			content: `<div class="t20bs-cartao"><strong>${foundry.utils.escapeHTML(R.descreverObra(base, obra))}</strong><br>${L("Chat.Pago", { valor: R.formatarTS(obra.custo) })}</div>`
		});
	});

	registrarTratador("recusarManutencao", async ({ baseId, obraId }, user) => {
		soMestre(user);
		const { base, vaga } = R.recusarManutencao(baseOuFalha(baseId), obraId, Math.random(), ctx());
		await gravar(base);
		const nome = vaga ? COMODOS[base.comodos[vaga].id].nome : null;
		ChatMessage.create({
			speaker: { alias: base.nome },
			content: `<div class="t20bs-cartao">${nome ? L("Chat.Danificado", { comodo: nome, vaga: String(vaga).padStart(2, "0") }) : L("Chat.SemDano")}</div>`
		});
		return { vaga };
	});

	registrarTratador("definirComodo", async ({ baseId, vaga, comodo }, user) => {
		soMestre(user);
		await gravar(R.definirComodo(baseOuFalha(baseId), vaga, comodo || null, ctx()));
	});

	registrarTratador("editarComodo", async ({ baseId, vaga, dados }, user) => {
		const base = baseOuFalha(baseId);
		const permitido = {};
		if (user.isGM) Object.assign(permitido, dados);
		else if (dados?.moradores) {
			// jogador: só entra ou sai com os próprios personagens
			const atual = base.comodos[vaga]?.moradores ?? [];
			const mudou = [...atual.filter((id) => !dados.moradores.includes(id)), ...dados.moradores.filter((id) => !atual.includes(id))];
			for (const id of mudou) atorDe(user, id);
			permitido.moradores = dados.moradores;
		} else falha("SoMestre");
		await gravar(R.editarComodo(base, vaga, permitido));
	});

	registrarTratador("demolirComodo", async ({ baseId, vaga }, user) => {
		if (!user.isGM) {
			if (!podeReformarComodos(user)) falha("ReformaComodoDesligada");
			const meus = personagensDe(user);
			if (!meus.length) falha("SemPersonagem");
			// reformar um cômodo é uma ação: precisa de um personagem que ainda possa agir
			const acoes = lerAcoes();
			if (meus.every((a) => R.jaAgiu(acoes, a.id))) falha("SemAcao");
		}
		const base = baseOuFalha(baseId);
		if (!user.isGM && !base.visivel) falha("BaseInexistente");
		const r = R.demolirComodo(base, vaga, ctx(), user.isGM ? "" : user.name);
		await gravar(r.base);
		return { perdidas: r.perdidas };
	});

	registrarTratador("moverMobilia", async ({ baseId, origem, destino, mobilia }, user) => {
		const base = baseOuFalha(baseId);
		if (!user.isGM) {
			if (!base.visivel) falha("BaseInexistente");
			if (!personagensDe(user).length) falha("SemPersonagem");
			if (!base.moverLiberado) falha("MoverBloqueado");
		}
		await gravar(R.moverMobilia(base, origem, destino, mobilia, ctx(), user.isGM ? "" : user.name));
	});

	registrarTratador("liberarAcao", async ({ actorId }, user) => {
		soMestre(user);
		await gravarAcoes(R.liberarAcao(lerAcoes(), actorId || null));
	});

	registrarTratador("liberarMover", async ({ baseId, liberado }, user) => {
		soMestre(user);
		const base = baseOuFalha(baseId);
		base.moverLiberado = !!liberado;
		await gravar(base);
	});

	registrarTratador("adicionarMobilia", async ({ baseId, vaga, mobilia }, user) => {
		soMestre(user);
		await gravar(R.adicionarMobilia(baseOuFalha(baseId), vaga, mobilia, ctx()));
	});

	registrarTratador("removerMobilia", async ({ baseId, vaga, mobilia }, user) => {
		soMestre(user);
		await gravar(R.removerMobilia(baseOuFalha(baseId), vaga, mobilia, ctx()));
	});

	registrarTratador("adicionarResidente", async ({ baseId, actorId }, user) => {
		const ator = atorDe(user, actorId);
		const base = baseOuFalha(baseId);
		// um personagem mora numa base só: sai das outras
		for (const outra of Object.values(lerBases())) {
			if (outra.id !== baseId && outra.residentes.some((r) => r.id === actorId)) await gravar(R.removerResidente(outra, actorId));
		}
		await gravar(R.adicionarResidente(base, { id: actorId, nome: ator.name }));
	});

	registrarTratador("removerResidente", async ({ baseId, actorId }, user) => {
		if (!user.isGM) atorDe(user, actorId);
		await gravar(R.removerResidente(baseOuFalha(baseId), actorId));
	});

	registrarTratador("rendimento", async ({ baseId, actorId, administrou, roll }, user) => {
		const ator = atorDe(user, actorId);
		const base = baseOuFalha(baseId);
		if (!base.residentes.some((r) => r.id === actorId)) falha("NaoResidente");
		const total = lerRolagem(roll).total;
		const r = R.registrarRendimento(base, { nome: ator.name, total, administrou }, ctx());
		await ator.update({ "system.dinheiro.tp": (Number(ator.system.dinheiro?.tp) || 0) + r.valor });
		await gravar(r.base);
		return { valor: r.valor };
	});

	log("tratadores registrados");
}
