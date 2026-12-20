/** Formulário de criar/editar base (mestre), usado em diálogos. */
import { L, esc } from "./modulo.js";
import { PORTES, TIPOS, PLANTAS } from "./dados.js";
import { nomePericia } from "./rolagem.js";

const opcoes = (pares, atual) =>
	pares.map(([v, rotulo]) => `<option value="${esc(v)}" ${String(v) === String(atual) ? "selected" : ""}>${esc(rotulo)}</option>`).join("");

export function formularioBase(base = {}) {
	const pericias = Object.keys(CONFIG.T20?.pericias ?? { nobr: 1 })
		.map((k) => [k, nomePericia(k)])
		.sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
	const portes = PORTES.map((p, i) => [i, `${p.nome} (${p.comodos} ${L("Comodos").toLowerCase()})`]);
	return `<div class="t20bs-form">
		<label>${L("Form.Nome")}<input type="text" name="nome" value="${esc(base.nome ?? "")}" required></label>
		<label>${L("Form.Grupo")}<input type="text" name="grupo" value="${esc(base.grupo ?? "")}" placeholder="${L("Form.GrupoDica")}"></label>
		<label>${L("Form.Descricao")}<input type="text" name="descricao" value="${esc(base.descricao ?? "")}"></label>
		<label>${L("Form.Imagem")}<file-picker name="imagem" type="image" value="${esc(base.imagem ?? "")}"></file-picker></label>
		<div class="t20bs-form-linha">
			<label>${L("Form.Tipo")}<select name="tipo">${opcoes(Object.entries(TIPOS).map(([k, t]) => [k, t.nome]), base.tipo ?? "residencia")}</select></label>
			<label>${L("Form.Porte")}<select name="porte">${opcoes(portes, base.porte ?? 0)}</select></label>
		</div>
		<div class="t20bs-form-linha">
			<label>${L("Form.Planta")}<select name="planta">${opcoes(Object.entries(PLANTAS).map(([k, p]) => [k, p.nome]), base.planta ?? "varanda")}</select></label>
			<label>${L("Form.Pericia")}<select name="periciaPadrao">${opcoes(pericias, base.periciaPadrao ?? "nobr")}</select></label>
		</div>
		<div class="t20bs-form-linha">
			<label>${L("Form.AjusteSeguranca")}<input type="number" name="ajusteSeguranca" value="${Number(base.ajusteSeguranca) || 0}" step="1"></label>
		</div>
		<label class="t20bs-check"><input type="checkbox" name="visivel" ${base.visivel === false ? "" : "checked"}> ${L("Form.Visivel")}</label>
		<label class="t20bs-check"><input type="checkbox" name="fundada" ${base.fundada === false ? "" : "checked"}> ${L("Form.Fundada")}</label>
		<p class="t20bs-dica">${L("Form.FundadaDica")}</p>
	</div>`;
}

export function lerFormularioBase(form) {
	const f = new foundry.applications.ux.FormDataExtended(form).object;
	return {
		nome: String(f.nome || "").trim() || L("NovaBase"),
		grupo: String(f.grupo || "").trim(),
		descricao: String(f.descricao || "").trim(),
		imagem: String(f.imagem || ""),
		tipo: f.tipo,
		porte: Number(f.porte) || 0,
		planta: f.planta,
		periciaPadrao: f.periciaPadrao,
		ajusteSeguranca: Number(f.ajusteSeguranca) || 0,
		visivel: !!f.visivel,
		fundada: !!f.fundada
	};
}
