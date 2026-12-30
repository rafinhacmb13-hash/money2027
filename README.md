# Minhas Finanças

Site de finanças pessoais feito em HTML, CSS e JavaScript puro, com **Firebase** (login com Google e banco de dados Firestore) e publicado de graça no **GitHub Pages**.

## O que ele faz

**Visão geral**
- Receitas, despesas, resultado e saldo do mês, com variação em relação ao mês anterior
- **Quanto posso gastar por dia** até o fim do mês, já descontando o que você quer guardar
- **Regra 50/30/20**: quanto da renda foi para necessidades, desejos e poupança
- **Avisos inteligentes**: contas vencidas, saldo que vai ficar negativo, limite quase no fim, gasto acima da média, cartão sem limite, assinatura mais cara, empréstimo para cobrar
- **Nota de saúde financeira** de 0 a 100, com o que puxa a nota para baixo
- Vencimentos dos próximos 14 dias, orçamento por categoria e gráficos

**Lançamentos**
- **Lançamento rápido**: escreva "ifood 45 itau", "uber 18 ontem" ou "tv 2400 cartão 10x" e aperte Enter
- **Categoria automática** pelas suas regras, pelo seu histórico e por uma lista de lojas conhecidas
- Lista ou calendário, com busca e filtros
- Receitas, despesas, transferências, **subcategorias** (Moradia › Energia), repetição mensal, semanal, anual ou parcelada
- **Duplicar** um lançamento com um clique
- **Editar vários de uma vez**: marcar como pago, mudar categoria, conta ou data, excluir
- **Lixeira**: o que é excluído fica 30 dias e tem botão de desfazer
- **Importar extrato de conta** em PDF (ex.: Bradesco): lê crédito e débito pela coluna, reconhece PIX entre suas próprias contas (vira transferência), parcelas de empréstimo (projeta as próximas, mas não projeta contrato quitado) e acerta o saldo da conta pelo saldo do extrato
- **Desfazer importações**: um botão em Ajustes apaga tudo o que veio de arquivo e deixa só o que foi lançado à mão (fica na lixeira por 30 dias)
- **Importar fatura do cartão** em PDF (inclusive com senha), Excel (.xlsx da fatura aberta, como o do Itaú), OFX ou CSV. Entende "pagamento com saldo" (antecipação) e, quando o PDF da fatura fechada sair, reconhece o que já veio pela planilha: separa nas categorias, pega as parcelas e cria as próximas sozinho, confere com o que você já lançou à mão, mostra o que não veio na fatura do banco e avisa o que ficar de olho (categoria acima da média, IOF e juros, assinatura nova, compra repetida)

**Contas e cartões**
- Saldo por conta, transferências, cartões com fatura, limite livre e pagamento da fatura
- **Conferir saldo** com o app do banco no fim do mês: a diferença vira um ajuste
- **Cartão de outra pessoa**: separa o que é gasto seu (e você precisa devolver) do que é gasto do dono

**Planejamento**
- **Orçamento do mês**: um plano por categoria até não sobrar nada sem destino, com opção de a sobra passar para o mês seguinte
- **Pague-se primeiro**: quando o salário entra, o site oferece separar uma parte na hora
- **Metas do ano secretas**: só você vê, até o dia da revelação (27 de dezembro)
- **Liberdade financeira**: quantos meses você aguenta sem salário e quanto falta para o dinheiro investido pagar o seu custo de vida
- **Caixinhas** para gastos do ano (IPVA, IPTU, material escolar, presentes), com quanto guardar por mês
- **Plano para sair das dívidas** (avalanche ou bola de neve), com a data em que você fica livre. Cada dívida gera as próximas parcelas em Lançamentos (aparecem em Vencimentos, Despesas do mês, saldo previsto e relatórios), e o saldo da dívida baixa quando a parcela é paga, em qualquer aba
- **Metas** com **reserva de emergência** calculada pelos seus gastos essenciais
- **Desafios de economia**: 52 semanas, dias sem um gasto, gastar menos numa categoria
- **Lista de desejos** com prioridade, aviso de quando cabe no mês e a regra dos 30 dias
- **Quem me deve / quem eu devo**, com pagamento parcial, lembrete e cobrança pelo WhatsApp

**Saúde**
- Metas de **consulta** (com prazo, data marcada, local, custo e repetição), **hábitos** da semana (bolinhas de segunda a domingo) e **marcos**
- Atrasadas primeiro, metas pausadas em cinza com botão "Ativar", "semanas cumpridas no ano" em vez de sequência que zera
- Ao concluir uma consulta, pergunta se quer lançar o custo em Saúde e criar a próxima (nunca lança sozinho)
- Cada meta pode ser só sua, vista pelo casal (só você edita) ou secreta até a revelação de dezembro
- Card no painel inicial com a próxima consulta e os hábitos da semana

**Nós dois** (espaço do casal)
- Cada pessoa tem a própria conta e ninguém vê as contas do outro
- Compras juntos com o que foi comprado, data, quem pagou e quanto é de cada um (meio a meio, por item ou por valor)
- Quem deve quanto e **acertar contas**, já lançando no controle de cada um
- **Metas do casal** (ex.: a casa própria), com quanto cada um guarda por mês e em qual conta o dinheiro fica
- Cada um vê só a quantidade de metas secretas do outro; o conteúdo aparece no dia da revelação

**Relatórios**
- Fluxo de caixa do ano, **projeção dos próximos 12 meses**, patrimônio, assinaturas, **mapa de calor dos gastos** por dia da semana e gastos por categoria e subcategoria
- **Retrospectiva do mês**, que abre sozinha na primeira semana do mês seguinte

**Segurança e dados**
- **Bloqueio com PIN** e, se o aparelho tiver, **digital ou rosto**
- Modo privacidade (esconde os valores)
- Exportar para Excel, baixar e **restaurar cópia de segurança**
- Instala como aplicativo no celular e funciona sem internet

**Telas de todos os tamanhos**
- Celular: barra de navegação embaixo (Início, Lançamentos, novo lançamento, Nós dois e Mais) e janelas que sobem de baixo
- Tablet: duas colunas; deitado, os blocos ficam lado a lado
- Notebook (13" a 15", inclusive 1366×768): menu mais estreito e menos espaço vertical gasto
- Monitor 23" e 24" (1920×1080): o conteúdo usa a largura toda
- 27" (2560×1440) e 4K: tudo aumenta na proporção, para não ficar miúdo

O visual usa **Tailwind CSS**, ícones **Lucide** e a fonte **Plus Jakarta Sans**, todos carregados por CDN (não precisa instalar nada).

---

## Estrutura dos arquivos

```
financas-pessoais/
├── index.html              ← a página
├── css/style.css           ← visual (cores, botões, cards, modais)
├── js/firebase-config.js   ← SUAS chaves do Firebase (você edita este)
├── js/store.js             ← leitura e gravação no Firebase
├── js/app.js               ← telas e regras do site
├── js/importar.js          ← leitura de extratos OFX/CSV
├── manifest.json           ← dados do aplicativo (nome, ícone, cores)
├── sw.js                   ← service worker (instalar e funcionar offline)
├── icons/                  ← logo (logo.svg) e ícones do aplicativo
├── firestore.rules         ← regras de segurança do banco
└── README.md
```

Enquanto `firebase-config.js` não estiver preenchido, o site abre em **modo demonstração** com dados de exemplo salvos só no navegador. Dá para testar tudo antes de configurar.

---

## Passo 1 — Testar no seu computador

O site usa módulos JavaScript, então **não abre com dois cliques no index.html**. Precisa de um servidor local. Escolha um jeito:

**VS Code (mais fácil):** instale a extensão **Live Server**, abra a pasta do projeto, clique com o botão direito no `index.html` e escolha **Open with Live Server**.

**Python:** abra o terminal dentro da pasta e rode:

```bash
python -m http.server 8000
```

Depois acesse `http://localhost:8000`.

---

## Passo 2 — Criar o projeto no Firebase

1. Entre em <https://console.firebase.google.com> com sua conta Google.
2. Clique em **Criar um projeto** (ou "Adicionar projeto"), dê um nome (ex.: `minhas-financas`) e avance. O Google Analytics pode ficar desligado.
3. Na tela inicial do projeto, clique no ícone **`</>`** (Web) para registrar um app.
4. Dê um apelido (ex.: `site`). **Não** precisa marcar Firebase Hosting. Clique em **Registrar app**.
5. Vai aparecer um bloco assim:

   ```js
   const firebaseConfig = {
     apiKey: "AIza...",
     authDomain: "minhas-financas.firebaseapp.com",
     projectId: "minhas-financas",
     storageBucket: "minhas-financas.firebasestorage.app",
     messagingSenderId: "1234567890",
     appId: "1:1234567890:web:abc123"
   };
   ```

6. Copie esses valores para o arquivo **`js/firebase-config.js`**, substituindo os de exemplo.

> Esses dados não são senha. Todo site com Firebase deixa eles visíveis no navegador. Quem protege seus dados são as regras do Passo 4.

---

## Passo 3 — Ativar o login com Google

1. No menu da esquerda: **Criação > Authentication** (ou "Autenticação") → **Vamos começar**.
2. Aba **Método de login** → **Google** → ligue a chave **Ativar**.
3. Escolha o e-mail de suporte (o seu) e clique em **Salvar**.

---

## Passo 4 — Criar o banco de dados (Firestore)

1. Menu da esquerda: **Criação > Firestore Database** → **Criar banco de dados**.
2. Se perguntar a edição, escolha **Standard**.
3. Local: **southamerica-east1 (São Paulo)**. Esse local não muda depois.
4. Escolha **Iniciar no modo de produção** e conclua.
5. Abra a aba **Regras**, apague tudo, cole o conteúdo do arquivo **`firestore.rules`** e clique em **Publicar**.

### Recomendado: deixar só o seu e-mail entrar

Como é para uso pessoal, vale travar em dois lugares:

- No `js/firebase-config.js`, preencha `emailsPermitidos: ["seuemail@gmail.com", "email.da.ana@gmail.com"]` (os dois, se vão usar Nós dois). Isso barra outras pessoas na tela de entrada.
- A proteção de verdade continua sendo a regra do Firestore: mesmo que alguém entre com outra conta Google, só enxerga os próprios dados (vazio) e não consegue entrar no espaço do casal sem o código.

> **Atualizou o site?** Sempre que o arquivo `firestore.rules` mudar, cole a versão nova e clique em **Publicar** de novo. A versão com o espaço do casal precisa disso, senão aparece "sem permissão" em Nós dois.

Agora teste de novo no `localhost`: clique em **Entrar com Google** e o site já salva no Firebase. (O `localhost` já vem autorizado.)

---

## Passo 5 — Subir no GitHub

1. Crie uma conta em <https://github.com> se ainda não tiver.
2. Clique em **New repository**, dê um nome (ex.: `financas`), deixe **Public** e clique em **Create repository**.

   > O GitHub Pages gratuito só publica repositórios **públicos**. Seu código fica visível, mas seus **dados não**: eles estão no Firestore, protegidos pelas regras. Para repositório privado com Pages é preciso o plano GitHub Pro.

3. Envie os arquivos por um destes jeitos:

**Pelo site (sem instalar nada):** na página do repositório, clique em **uploading an existing file**, arraste **o conteúdo** da pasta (o `index.html` precisa ficar na raiz, junto com as pastas `css` e `js`) e clique em **Commit changes**.

**Pelo terminal (com Git instalado):**

```bash
cd caminho/da/pasta/financas-pessoais
git init
git add .
git commit -m "Primeira versão"
git branch -M main
git remote add origin https://github.com/SEU-USUARIO/financas.git
git push -u origin main
```

---

## Passo 6 — Publicar com GitHub Pages

1. No repositório: **Settings → Pages**.
2. Em **Source**, escolha **Deploy from a branch**.
3. Branch **main**, pasta **/ (root)** → **Save**.
4. Espere 1 ou 2 minutos. O endereço aparece no topo da página, algo como:
   `https://SEU-USUARIO.github.io/financas/`

---

## Passo 7 — Autorizar o endereço no Firebase

Sem isso, o login dá erro de "domínio não autorizado".

1. Firebase → **Authentication → Configurações → Domínios autorizados**.
2. **Adicionar domínio** → digite `SEU-USUARIO.github.io` (sem `https://` e sem o `/financas`).
3. Salve. Pronto: abra o endereço do GitHub Pages e entre com sua conta Google.

---

## Instalar como aplicativo no celular

Depois de publicado no GitHub Pages (o recurso só funciona em endereço `https://` ou no `localhost`):

- **Android (Chrome):** abra o site, vá em **Ajustes → Instalar aplicativo**. Se o botão não aparecer, use o menu **⋮ → Instalar app**.
- **iPhone (Safari):** abra o site, toque em **Compartilhar** e depois em **Adicionar à Tela de Início**.
- **Computador (Chrome ou Edge):** clique no ícone de instalar que aparece na barra de endereço.

Sem internet, o app abre com a última cópia e os dados que o Firebase guardou no aparelho. O que você lançar offline sobe sozinho quando a conexão voltar.

## Primeiros passos no site

1. **Contas e cartões**: edite as contas de exemplo com o nome do seu banco e o **saldo inicial** (o que tem hoje). A partir daí o saldo é calculado sozinho.
2. Cadastre seus **cartões** com limite, **dia do fechamento** e **dia do vencimento**.
3. Em **Ajustes**, ajuste as categorias e coloque limites de gasto.
4. Lance as contas fixas do mês com **Repetir → Todo mês**.
5. Compras no cartão: escolha o cartão no campo "Conta / cartão". O site mostra em qual fatura ela vai cair. No dia de pagar, use **Pagar fatura**.
6. Para não digitar tudo, use **Importar fatura ou extrato**. Para cartão, baixe o PDF da fatura no app do banco, escolha o cartão e o mês da fatura e digite o total que o banco mostra: o site confere se leu tudo. Se o PDF tiver senha, digite no campo de senha (ela não é salva). Para conta corrente, OFX é o formato mais confiável.
7. Se algum cartão for de outra pessoa (da Ana, do seu pai), edite o cartão e preencha **De quem é o cartão**.

---

## Como a Ana (ou outra pessoa) entra

1. Ela abre **o mesmo endereço do site** no celular dela e clica em **Entrar com Google** com a conta Google dela. Ela começa com o controle dela vazio: não vê nada do seu.
2. Você vai em **Nós dois → Criar espaço do casal** e manda o código pelo botão do WhatsApp.
3. Ela vai em **Nós dois → Tenho um código** e digita o código.

Pronto: as compras juntos, os acertos e as metas do casal aparecem para os dois, em tempo real. Cabem só duas pessoas por espaço. Quem sair (Ajustes → Espaço do casal) deixa de ver, e o que foi lançado continua lá para a outra pessoa.

**Metas secretas do ano**: cada um cadastra as suas em **Metas e caixinhas**. O outro vê só quantas são. No dia **27/12**, em Nós dois, cada um clica em **Revelar as minhas metas** e as duas listas aparecem com o quanto cada um conseguiu.

## Sobre o bloqueio com PIN

O PIN e a digital ficam guardados só no aparelho onde você criou (cada celular ou computador tem o seu). Eles impedem que alguém com o seu celular na mão abra o app, mas não substituem a proteção de verdade, que são o login do Google e as regras do Firestore. Se esquecer o PIN, toque em "Esqueci o PIN": o app sai da conta e você entra de novo com o Google.

## Atualizar o site depois

Edite os arquivos e envie de novo para o GitHub (pelo site ou com `git add . && git commit -m "ajuste" && git push`). O GitHub Pages republica sozinho em cerca de 1 minuto.

O aplicativo sempre busca a versão nova quando tem internet. Mesmo assim, a cada atualização troque o número da versão na primeira linha útil do `sw.js` (ex.: `financas-v4` → `financas-v5`), para limpar as cópias antigas guardadas no celular. Se o navegador ainda mostrar a versão antiga, recarregue com **Ctrl + F5**.

---

## Quanto custa

Nada, no uso pessoal. O plano gratuito do Firebase (Spark) tem limites diários de leituras e gravações muito acima do que uma pessoa usa, e o GitHub Pages é gratuito para repositório público. Se um dia quiser conferir, os limites ficam em **Firebase → Uso e faturamento**.

---

## Problemas comuns

| O que aparece | O que fazer |
|---|---|
| Tela em branco abrindo o arquivo direto | Use um servidor local (Passo 1) |
| "Este endereço não está autorizado no Firebase" | Faça o Passo 7 |
| "O login com Google não está ativado" | Faça o Passo 3 |
| "Sem permissão no Firestore" | Publique as regras (Passo 4). Se usou a regra com e-mail, confira se o e-mail está certo |
| Janela de login não abre | Libere pop-ups para o site no navegador |
| Continua em "Modo demonstração" | O `firebase-config.js` ainda está com `COLE_AQUI` ou o arquivo novo não foi enviado ao GitHub |
| Importação não achou nada | Fatura: use o PDF original do banco (foto ou print não funciona). Extrato: OFX; se for CSV, a primeira linha precisa ter colunas de data, descrição e valor |
| PDF da fatura pede senha | Normalmente são os primeiros números do CPF; digite no campo "Senha do PDF" |
| Total lido não bate com o banco | Alguma linha pode ter vindo quebrada. Confira a lista antes de importar, ou desmarque e lance aquela à mão |
| "Sem permissão" em Nós dois | Publique o `firestore.rules` novo (Passo 4) |
| "Código não encontrado" em Nós dois | Confira o código, ou o espaço já tem duas pessoas |

---

## Como os dados ficam guardados

```
users/{seu-uid}/lancamentos/{id}   → cada receita, despesa ou transferência
users/{seu-uid}/config/geral       → contas, cartões, categorias, orçamentos, metas, metas do ano (secretas),
                                      caixinhas, dívidas, regras e o código do espaço do casal
casais/{código}                    → quem está no espaço, nomes e a quantidade de metas secretas de cada um
casais/{código}/compras/{id}       → compras juntos (itens, quem pagou, parte de cada um)
casais/{código}/acertos/{id}       → pagamentos entre os dois
casais/{código}/metas/{id}         → metas do casal e os depósitos de cada um
casais/{código}/revelacoes/{id}    → metas do ano que cada um revelou
casais/{código}/saude/{id}         → cópia das metas de saúde marcadas "o casal vê" (sem as marcações)
```

Campos de um lançamento: `tipo` (receita, despesa, transferencia ou ajuste), `descricao`, `valor`, `data`, `mes` (mês em que conta no resumo; no cartão é o mês da fatura), `contaId`, `destinoId` (transferência), `categoria`, `pago`, `fatura` (só compras no cartão), `pagoCom` (conta que pagou a fatura), `grupo` e `parcela` (repetições), `importId` (extratos e faturas), `projetada` (parcela futura criada pela importação), `deTerceiro` (gasto do dono num cartão de outra pessoa).

## Nós dois na Visão geral

- Card "Nós dois em <mês>" na Visão geral: quanto ainda separar para o casal, a sua parte e a da outra pessoa em cada meta do mês (com o botão **Guardei**) e as compras juntos com **Paguei minha parte** / **Me pagou**.
- Metas do casal têm "Começar a guardar em" e prazo. O que falta é dividido pelos meses, pela porcentagem de cada um; quem guardar menos num mês tem o resto dividido nos meses seguintes.
- No controle pessoal de cada um: a parte da meta vira transferência prevista para a conta "Metas do casal" (dia 10, configurável); compra juntos vira despesa a pagar (sua parte) ou receita a receber (parte da outra pessoa). Marcar como pago acerta para os dois.
- A conta "Metas do casal" fica fora de "Saldo em contas" e do saldo previsto (aparece separada).

## Metas e saúde na Visão geral

- Painel "Metas e saúde" na Visão geral: números do topo (metas de dinheiro, consultas, hábitos da semana, marcos, concluídas), metas de dinheiro com **Guardar**, hábitos da semana com os dias para marcar, consultas e marcos com **Concluir**, e as concluídas com a data.
- Metas secretas do ano ficam fechadas até clicar em **Mostrar** (a escolha fica salva no aparelho).

## Metas e caixinhas na Visão geral

- Card "Metas e caixinhas em <mês>": total a guardar no mês, quanto já guardou e falta, já separado, livre nas contas e concluídas; cada meta e caixinha com a parte do mês e o botão **Guardei** (ou **Já paguei**).
- Plano automático: meta com prazo divide o que falta pelos meses; sem prazo, usa o "quanto guardar por mês" e mostra quando chega lá; caixinha divide até o mês que vence. A parte do mês é estável e o que faltou passa para os meses seguintes.
- Cada meta/caixinha tem a conta onde o dinheiro fica: Contas e cartões mostra o separado e o livre de cada conta; o "Saldo em contas" mostra o livre.

## Empréstimos parcelados

- "Quem me deve / quem eu devo" aceita **Parcelado**: número de parcelas, 1º vencimento e conta. Cada parcela vira lançamento previsto (a pagar ou a receber) no mês dela.
- Pagar a parcela pelo card ou marcar em Lançamentos atualiza o empréstimo; valor diferente redistribui o resto nas parcelas que faltam. "Ver parcelas" lista todas.

## Empréstimo em Contas e cartões

- Contas e cartões > **Novo empréstimo**: funciona como um cartão sem limite (valor total + parcelas, parcela do mês, **Pagar parcela**). Aparece em Vencimentos e em Dívidas e empréstimos ("Você deve").
