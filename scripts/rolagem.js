/**
 * Rolagens feitas no cliente de quem clica (o dono do personagem responsável), para que os
 * dados 3D do Dice So Nice apareçam para todos. O resultado vai ao mestre, que confere a
 * rolagem, cobra as contribuições e aplica a obra.
 */
import { L, esc } from "./modulo.js";
import * as R from "./regras.js";
import { lerBase, faceDoD20 } from "./servidor.js";
import { pedir } from "./socket.js";

/** Rótulo de uma perícia do sistema ("nobr" → "Nobreza"). */
export function nomePericia(chave) {
	const p = CONFIG.T20?.pericias?.[chave];
	return p ? game.i18n.localize(p.label ?? p) : chave;
}

/** Valor da perícia na ficha (com os bônus já preparados pelo sistema). */
export const valorPericia = (ator, chave) => Number(ator?.system?.pericias?.[chave]?.value) || 0;

/** Rola, mostra no chat e espera os dados 3D pararem. */
async function rolarNoChat(ator, formula, dados, conteudo) {
	const roll = await new Roll(formula, dados).evaluate();
	const msg = await ChatMessage.create({
		speaker: ChatMessage.getSpeaker({ actor: ator }),
		rolls: [roll],
		content: conteudo(roll),
		sound: CONFIG.sounds.dice
	});
	try {
		if (game.dice3d && msg) await game.dice3d.waitFor3DAnimationByMessageID(msg.id);
	} catch {
		/* Dice So Nice antigo: segue sem esperar */
	}
	return roll;
}

/** Teste de uma obra (construir, ampliar, reformar, fundar). */
export async function rolarTesteDaObra(baseId, obraId) {
	await pedir("conferirObra", { baseId, obraId });
	const base = lerBase(baseId);
	const obra = R.obraPorId(base, obraId);
	const ator = game.actors.get(obra.responsavel.actorId);
	const pericia = valorPericia(ator, obra.pericia);
	const formula = obra.bonus ? "1d20 + @pericia + @bonus" : "1d20 + @pericia";
	const titulo = R.descreverObra(base, obra);
	const roll = await rolarNoChat(ator, formula, { pericia, bonus: obra.bonus }, (r) => {
		const natural = faceDoD20(r);
		const { sucesso: ok, automatico } = R.resultadoDoTeste(r.total, natural, obra.cd);
		return `<div class="t20bs-cartao ${ok ? "sucesso" : "falha"}">
			<span class="t20bs-cartao-sobre">${esc(base.nome)}</span>
			<strong>${esc(titulo)}</strong>
			<span>${esc(nomePericia(obra.pericia))} · ${L("Obra.CD")} ${obra.cd}</span>
			${automatico ? `<span class="t20bs-cartao-natural">${L(ok ? "Chat.Natural20" : "Chat.Natural1")}</span>` : ""}
			<span class="t20bs-cartao-resultado">${ok ? L("Chat.Sucesso") : L("Chat.Falha", { custo: R.formatarTS(obra.custo) })}</span>
		</div>`;
	});
	return pedir("concluirTeste", { baseId, obraId, roll: roll.toJSON() });
}

/** Empreendimento: Inteligência + cômodos que a base pode ter. */
export async function rolarRendimento(baseId, actorId, administrou) {
	const base = lerBase(baseId);
	const ator = game.actors.get(actorId);
	const int = Number(ator?.system?.atributos?.int?.value) || 0;
	const bonus = R.bonusEmpreendimento(base);
	const roll = await rolarNoChat(ator, "1d20 + @int + @comodos", { int, comodos: bonus }, (r) => `<div class="t20bs-cartao">
		<span class="t20bs-cartao-sobre">${esc(base.nome)}</span>
		<strong>${L("Empreendimento.Titulo")}</strong>
		<span class="t20bs-cartao-resultado">${L("Empreendimento.Rendeu", { valor: R.formatarTS(Math.max(0, r.total) * (administrou ? 2 : 1)) })}</span>
	</div>`);
	return pedir("rendimento", { baseId, actorId, administrou, roll: roll.toJSON() });
}
