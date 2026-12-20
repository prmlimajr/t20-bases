# T20 — Bases

Módulo do Foundry VTT (v14) para o sistema Tormenta20: a base do grupo de aventureiros com as regras do *Arsenal dos Heróis* (cap. 3). Tem planta baixa com cômodos clicáveis, mobílias, segurança e manutenção, e as obras são pagas pelo grupo.

Uso pessoal: Tormenta20 e a fonte Tormenta 20 são da Jambô Editora. Não compartilhe.

## Como usar

1. No **diretório de atores**, clique em **Bases**. O mestre cria a base em **Nova base**: nome, grupo, descrição, ilustração do topo, tipo, porte, planta (L, Pátio ou Varanda), perícia padrão dos testes e se os jogadores podem vê-la.
   - Desmarque *Base já construída* para o grupo fundar a base pelas regras (T$ 1.000, teste CD 20). Bases compradas ou recebidas podem começar em qualquer porte.
2. A janela da base mostra:
   - **Cartões**: tipo e benefício, porte e custo/CD do próximo, segurança (passe o mouse para ver as parcelas) e manutenção.
   - **Planta baixa**: uma vaga numerada por cômodo do porte. Um cômodo construído mostra o nome, o ícone e a mobília. Uma vaga livre mostra o **+**: ao clicar, o catálogo de cômodos desliza numa gaveta pela direita. *Adicionar mobília*, no painel do cômodo, abre a mesma gaveta com o catálogo de mobílias. O que dá para construir ou comprar vem primeiro. A gaveta fecha no **×**, com Esc ou clicando fora dela. Cômodos em obra ficam tracejados e os danificados ficam em vermelho.
   - **Painel lateral**: o cômodo selecionado (ilustração, benefício, notas, mobílias, moradores da suíte). Sem seleção, mostra a visão geral: residentes, benefícios na ficha, lembretes, exterior (gárgulas), rendimento do empreendimento e registro.

## Obras: o grupo paga junto

Construir cômodo, ampliar porte, reformar o tipo, fundar, reparar, comprar mobília e pagar a manutenção abrem o mesmo modal:

- **Contribuições**: cada jogador escolhe um dos seus personagens e quanto quer dar. O total não passa do custo. O dinheiro só sai da bolsa (`system.dinheiro`) quando a obra é concluída, e o mestre confere todas as bolsas antes de cobrar: se faltar dinheiro a alguém, ninguém paga.
- **Teste** (construir, ampliar, reformar, fundar): um jogador clica em *Assumir o teste*. O mestre pode trocar a perícia (padrão: Nobreza) e dar um bônus (ajuda, ferramentas). Com o valor completo e um responsável, **Rolar teste** fica disponível para o dono do responsável ou para o mestre. A rolagem é `1d20 + perícia + bônus`, vai para o chat e aparece em 3D com o Dice So Nice.
  - Um 20 natural no d20 é sempre sucesso e um 1 natural é sempre falha, seja qual for o total. O cartão do chat avisa quando isso acontece.
  - Sucesso: a obra é aplicada.
  - Falha: o dinheiro é gasto, como manda a regra, e a obra continua aberta para outra tentativa.
- **Reforma do tipo**: o botão *Reformar tipo* fica no cartão de tipo. Quando um jogador pede, a obra nasce aguardando a aprovação do mestre, que recebe um sussurro no chat e aprova no próprio modal; até lá ninguém rola. Cômodos que exigem o tipo anterior são destruídos.
- **Desistir**: fechar a janela da obra que você acabou de abrir, sem ninguém ter contribuído nem assumido o teste, desfaz a obra e libera a vaga. Depois disso, quem abriu ainda pode **Cancelar** enquanto só ele tiver contribuído; o mestre cancela qualquer uma. Nada é cobrado antes da conclusão.
- **Sem teste** (mobília, reparo, manutenção): com o valor completo, **Pagar** fica disponível para o mestre ou para quem contribuiu.
- **Manutenção**: o mestre clica em *Cobrar manutenção* e o modal abre para todos os jogadores. Se ninguém pagar, *Não pagar* danifica um cômodo ao acaso. O cômodo danificado deixa de dar benefícios até ser reparado (metade do custo do cômodo, sem teste). Cada cobrança encerrada conta como uma nova aventura, o que libera o rendimento do empreendimento.

| Obra | Custo | CD |
| --- | --- | --- |
| Fundar | T$ 1.000 | 20 |
| Cômodo | T$ 1.000 | 20 + cômodos do porte |
| Ampliar porte | diferença entre portes | 20 + cômodos do novo porte |
| Reformar (trocar tipo) | metade do custo do porte | 20 + cômodos do porte |
| Reparar | T$ 500 | — |
| Mobília | preço da tabela | — |

## Regras aplicadas

- **Pré-requisitos** de cômodos (porte mínimo e cômodos exigidos) aparecem no catálogo; o cômodo só pode ser construído quando eles são atendidos. Só a suíte pode se repetir.
- **Mobílias**: uma por cômodo, e até três diferentes na sala de estar. Cada uma só funciona nos cômodos da regra (por exemplo, a lareira só na sala de estar, na cozinha ou na suíte). A gárgula animada fica no exterior: até uma por porte acima de básica.
- **Segurança**: tipo fortificação +5, guarita +4, casa da guarda +4 e quarto do capitão +2 (os dois últimos só com a guarita), domo +2, sistema de segurança +4, gárgulas +2 cada, e um ajuste livre do mestre. O total fica entre 0 e 20.
- **Benefícios nos residentes**: o mestre ativo mantém em cada residente um Efeito Ativo *Base: <nome>* com os bônus numéricos: perícias, resistências, Defesa, PV, PM, deslocamento, carga, redução de fogo e itens vestidos. O efeito é atualizado sozinho quando a base muda. A suíte só vale para quem dorme nela (até dois residentes por suíte). O ídolo dourado soma +1 na perícia do cômodo e o mapa-múndi soma +1 na sala de guerra. Os benefícios que o módulo já aplica (bônus, efeitos de uso, segurança da guarita) aparecem em *Benefícios da base*. Os outros (pratos, rolar dois dados, magias) aparecem como lembretes. Na visão geral, passar o mouse sobre um bônus mostra de onde vem cada parte dele (tipo, cômodo e vaga, mobília).
- **PV e PM em fichas sem classe**: o sistema só soma bônus de PV/PM quando calcula os pontos pelo nível. Numa ficha sem classe ou com PV/PM manual, o efeito da base soma direto no máximo. Isso se ajusta sozinho quando o personagem ganha uma classe ou o mestre muda a configuração. Em todos os casos o bônus aparece no detalhamento de PV/PM da ficha como "Base: <nome>". Os valores positivos são gravados com sinal ("+3") porque o sistema esconde do detalhamento mudanças de valor numérico 3 ou 4.
- **Bigorna**: na oficina de trabalho, cria um efeito de uso de perícia com +1 nos testes de Ofício. Na forjaria, cria um efeito de uso de ataque com +1 no dano.
- **Efeitos de uso**: a **Criatura Empalhada** cria em cada residente um efeito de uso do sistema, *Criatura Empalhada (<cômodo> <vaga>)*, com +2 no dano. Ele aparece como opção na janela de ataque, para o jogador marcar quando o alvo for do mesmo tipo da criatura empalhada. Cada criatura empalhada instalada gera um efeito próprio, que some quando ela é removida, quando o cômodo é danificado ou quando o personagem deixa a base. Outros efeitos de uso, todos opcionais na hora de rolar:
  - **Oficina de Trabalho**: +1 nos testes de Ofício. O efeito só aparece nas perícias de Ofício: os nomes vêm da ficha de cada personagem.
  - **Sistema de Segurança**: +2 em Fortitude, Reflexos e Vontade (contra armadilhas).
  - **Retratos**: +5 em testes de perícia (para ajudar outro residente).
  - **Laboratório Arcano**: na janela de magia, reduz o custo em 1 PM (para a magia arcana escolhida na aventura).
- **Chapelaria**: +1 no limite de itens vestidos (de 4 para 5). O espelho de corpo instalado nela soma mais +1.
- Um personagem mora em uma base só (benefícios de estruturas não se acumulam).
- **Empreendimento**: uma vez por intervalo, um residente rola Inteligência + cômodos do porte. O valor (dobrado se ele administrou) entra na bolsa dele em T$.

## Permissões

Só o mestre grava as bases. Os jogadores fazem pedidos pelo socket ao mestre ativo, que confere as regras, cobra e grava. Por isso o módulo só funciona com um mestre conectado.

| Quem | Pode |
| --- | --- |
| Jogador | Ver bases visíveis, abrir obras de cômodo/porte/reparo/mobília, pedir a reforma do tipo, cancelar a obra que abriu (enquanto só ele tiver contribuído), contribuir, assumir o teste e rolar, entrar e sair como residente e escolher a suíte dos próprios personagens, mover mobílias entre cômodos e demolir cômodos quando o mestre liberar |
| Mestre | Tudo isso, mais: criar, editar e excluir bases, aprovar reformas, cobrar e recusar a manutenção, trocar a perícia e o bônus, cancelar obras, colocar cômodos e mobílias sem custo, editar cômodos (ilustração, notas, danificado), demolir cômodos sempre, liberar as ações dos personagens e a mudança de mobílias |

## Ações entre aventuras

As obras só mudam a base nos momentos que o mestre escolhe.

- **Uma ação por personagem**: rolar o teste de fundar, construir um cômodo, reformar (tipo ou cômodo) ou ampliar gasta a ação do personagem responsável, passando ou falhando. Depois disso ele não assume nem rola outro teste até o mestre liberar. Ele continua podendo contribuir com dinheiro.
- **Liberar**: na visão geral da base, a seção *Ações entre aventuras* mostra quem pode agir e o que cada um já fez. O mestre libera um personagem ou todos de uma vez. O mestre pode rolar por quem já agiu: isso vale como permissão dele.
- **Demolir** (reforma de cômodo) exige que o jogador tenha um personagem que ainda possa agir.
- **Mudança de mobílias**: fica bloqueada para os jogadores até o mestre liberar, na mesma seção. Mover mobília não gasta a ação de ninguém.

## Reforma de cômodos e mudança de mobília

- **Reformar um cômodo**: o botão **Demolir**, no painel do cômodo, derruba o cômodo e deixa a vaga livre. O catálogo abre logo em seguida para construir outro ali, com o custo e o teste normais. Para os jogadores, depende da configuração **Jogadores podem reformar cômodos** (desligada por padrão). O mestre sempre pode.
  - Não dá para demolir com uma obra em andamento no cômodo, nem um cômodo que é pré-requisito de outro (por exemplo, o Gabinete Místico com um Domo Protetor construído).
  - As mobílias que ficarem no cômodo demolido se perdem. A confirmação avisa quais são.
- **Mover mobília**: o botão ⇄ ao lado de cada mobília leva a mobília para outro cômodo. Só aparecem liberados os cômodos que atendem aos requisitos dela: tipo de cômodo, vaga de mobília livre e nenhuma mobília igual. Tudo vai para o registro.

## API

```js
const api = game.modules.get("t20-bases").api;
api.abrirLista();
api.abrir(baseId);
api.bases(); // { [id]: base }, só leitura
```

## Imagens

- `assets/icones/comodos/<id>.svg` e `assets/icones/mobilias/<id>.svg`: ícones em traço. Viram máscara no CSS, que dá a cor: verde para cômodos e dourado para mobílias.
- `assets/mobilias/<id>.jpg`: ilustração de cada mobília. Aparece no painel do cômodo (clique numa mobília para trocar a ilustração), no catálogo de mobílias e no modal da compra. Um cômodo com ilustração própria, escolhida pelo mestre, mostra a dele.
- `assets/base-padrao.jpg`: topo das bases que não têm ilustração própria.

## Desenvolvimento

- `scripts/dados.js`: catálogo (portes, tipos, cômodos, mobílias).
- `scripts/regras.js`: regras puras.
- `scripts/plantas.js`: gerador das plantas.

Esses três arquivos são testados sem o Foundry:

```sh
node testes/regras.test.mjs
```

## Instalação

No Foundry, em **Instalar módulo**, cole o manifesto:

```
https://github.com/prmlimajr/t20-bases/releases/latest/download/module.json
```

Para desenvolver, copie esta pasta (ou crie um link simbólico) em `Data/modules/t20-bases` e ative o módulo num mundo Tormenta20.

## Release

O workflow [.github/workflows/release.yml](.github/workflows/release.yml) roda quando um Release é publicado no GitHub. Ele faz quatro coisas:

1. Ajusta `version`, `url`, `manifest` e `download` do `module.json` a partir da tag (`0.2.0` ou `v0.2.0` viram a versão `0.2.0`).
2. Roda os testes das regras. Se algum falhar, o release fica sem arquivos.
3. Empacota `module.zip` com `module.json README.md scripts styles templates lang fonts assets`.
4. Anexa `module.json` e `module.zip` ao release. O manifesto `releases/latest/download/module.json` passa a apontar para a nova versão.

Para publicar uma versão:

```sh
node testes/regras.test.mjs          # confira antes
git add -A && git commit -m "…"
git push origin main
gh release create 0.2.0 --title "0.2.0" --notes "O que mudou"
```

Também dá para publicar pelo site, em **Releases → Draft a new release**, criando a tag na hora. Não é preciso editar a versão no `module.json`, porque o workflow grava a da tag no arquivo do release.

