export const MODULE_ID = "t20-bases";
export const SOCKET = `module.${MODULE_ID}`;

/** Configurações do mundo. */
export const CFG = Object.freeze({
	bases: "bases", // { [id]: base } — ver regras.js
	reformaComodos: "reformaComodos", // jogadores podem demolir um cômodo e construir outro na vaga
	acoes: "acoes" // { [actorId]: { quando, texto, base } } — personagens que já usaram a ação (ver regras.js)
});

/** Flag no Efeito Ativo criado nos residentes: { base: id }. */
export const FLAG_EFEITO = "base";
/** Flag nos efeitos de uso criados pelas mobílias: { uso: "<vaga>:<mobília>" }. */
export const FLAG_USO = "uso";

export const L = (chave, dados) =>
	dados ? game.i18n.format(`T20BS.${chave}`, dados) : game.i18n.localize(`T20BS.${chave}`);

export const caminho = (relativo) => `modules/${MODULE_ID}/${relativo}`;

export const log = (...args) => console.log(`${MODULE_ID} |`, ...args);

export const esc = (s) =>
	String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * URL absoluta de um arquivo do módulo (respeita o routePrefix do servidor).
 * Os ícones são máscaras CSS: uma url() relativa seria resolvida a partir de styles/main.css
 * em alguns navegadores e não acharia o arquivo.
 */
export const rota = (relativo) => {
	const p = caminho(relativo);
	return globalThis.foundry?.utils?.getRoute?.(p) ?? `/${p}`;
};

/** Ícone (máscara SVG) de um cômodo ou de uma mobília. */
export const iconeComodo = (id) => rota(`assets/icones/comodos/${id}.svg`);
export const iconeMobilia = (id) => rota(`assets/icones/mobilias/${id}.svg`);

/** Ilustração de uma mobília. */
export const imagemMobilia = (id) => rota(`assets/mobilias/${id}.jpg`);

/** Ilustração do topo quando a base não tem uma própria. */
export const IMAGEM_PADRAO = rota("assets/base-padrao.jpg");

/** Estilo inline de um .t20bs-ico: a máscara vai direto no elemento, sem variável CSS. */
export const mascara = (url) => {
	// vai dentro de style="...": aspas simples na url() e nada que feche o atributo
	const u = String(url ?? "").replace(/["'\\()\s<>&]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
	return `-webkit-mask-image:url('${u}');mask-image:url('${u}')`;
};
