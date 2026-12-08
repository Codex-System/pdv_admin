# pdv_admin

Painel administrativo do **Codex PDV** (React + Vite). Tem os **dashboards de vendas**, a **liberação de caixas**, o **cadastro de produtos e entrada de estoque**, a **posição de estoque** e o **relatório de saídas**, a gestão de usuários e lojas e o recebimento Pix, e vai reunir o plano.

Segue os mesmos padrões visuais e de código do `pdv_front`: Tailwind, `lucide-react`, `motion`, o mesmo tema claro/escuro e o mesmo cabeçalho. Os gráficos usam **Recharts**.

## Quem acessa

- **Administrador:** vê todas as lojas da conta, ou uma delas pelo filtro.
- **Gerente:** vê só a loja dele.
- **Operador:** não acessa o painel (usa o PDV).

Na aba **Caixas**, o gerente libera o próprio caixa e o dos operadores da loja dele; o administrador escolhe a loja e libera o de gerentes e operadores. Na mesma aba ficam as sangrias pedidas no PDV, para aprovar ou rejeitar (o caixa só fecha sem sangria pendente), e os caixas abertos, com suprimento e fechamento (com a conferência de esperado, contado, diferença, cartão e Pix). O operador só vende depois de liberado. O botão **PDV** do cabeçalho volta para o PDV com a mesma sessão.

- **Produtos:** funciona como a venda: bipe o código com o leitor ou digite e tecle Enter. No modo *Entrada de mercadoria*, cada leitura soma uma unidade (ou um fardo) na lista, e a entrada é registrada de uma vez. No modo *Ajuste de inventário*, a leitura abre a contagem, que exige o motivo. Código que não existe abre o cadastro; texto com letras busca pelo nome. O administrador escolhe a loja (a mesma da aba Caixas).
- **Estoque:** totais e produtos, com estoque baixo e zerado em destaque, busca e filtro. O administrador vê todas as lojas ou uma.
- **Usuários** *(só administrador)*: lista os usuários da loja escolhida, cria gerente ou operador com senha inicial e ativa ou desativa. Mostra quantos usuários ativos o plano permite.
- **Lojas** *(só administrador)*: cria loja e liga ou desliga o compartilhamento entre lojas (consulta de estoque e cópia de cadastros entre lojas da conta). Mostra quantas lojas o plano permite.
- **Pix** *(só administrador, planos com Pix integrado)*: cria o recebedor (a empresa que recebe o Pix) e abre o cadastro dele na página da Stripe. Na volta, a situação é atualizada (pendente, em análise, recebendo Pix ou indisponível). O primeiro recebedor é o padrão da conta; cada loja pode receber por outro. A Stripe volta para `/?pix=retorno&recebedor={id}` (ou `pix=renovar` quando o link venceu, e o painel gera outro).
- **Relatórios:** saídas de estoque no período (vendas, perdas e estornos), por produto, com a lista de perdas e quem registrou. Segue o limite de histórico do plano.

O cabeçalho mostra o plano e a situação da conta (teste grátis, assinatura vencida, somente leitura). Quando o plano não libera um período, o painel mostra o convite para upgrade que vem da API.

## Integrações

| Serviço | Uso |
|---|---|
| API (`SistemaDeEstoque`) | Sessão (`/auth/me`, `/auth/refresh`, `/auth/loja-ativa`), plano (`/conta/plano`), lojas (`/lojas`, `/lojas/{id}/compartilhamento`), usuários (`/usuarios`, `/usuarios/{id}/ativar`, `/usuarios/{id}/desativar`), recebimento Pix (`/pagamentos/recebedores` e rotas de link de cadastro, sincronização, padrão e loja), caixas (`/caixa/sessoes-abertas`, `/caixa/abrir`, `/caixa/sangria/pendentes`, `/caixa/sangria/{id}/decisao`, `/caixa/sessao/{id}/suprimento`, `/caixa/sessao/{id}/fechar`), produtos (`/produtos`, `/produtos/codigo-barras/{codigo}`, `/produtos/buscar`) e estoque (`/estoque/entradas`, `/estoque/ajustes`) |
| Serviço de dashboards (`ms-dash-pdv`) | Resumo do dia, vendas por hora, faturamento por dia, posição de estoque e saídas de estoque |
| Login (`pdv_login`) | Para onde o painel volta quando não há sessão |
| PDV (`pdv_front`) | Aberto pelo botão "PDV", levando a sessão no fragmento da URL |

A sessão chega do `pdv_login` pelo fragmento da URL (`#access=...&refresh=...`), como no PDV. O painel guarda os tokens e limpa a barra de endereço. O mesmo access token vale na API e no serviço de dashboards; quando expira, o painel renova uma vez pela API e repete a chamada.

## Variáveis de ambiente

Copie `.env.example` para `.env` e preencha. O `.env` nunca deve ser commitado.

| Variável | Descrição |
|---|---|
| `VITE_API_URL` | URL base da API |
| `VITE_DASH_URL` | URL base do serviço de dashboards |
| `VITE_LOGIN_URL` | URL do login |
| `VITE_PDV_URL` | URL do PDV, aberto pelo botão "PDV" do cabeçalho |
| `DEV_PORT` | Porta do `npm run dev` (sugestão local: `5175`) |

As variáveis `VITE_*` são embutidas no build e ficam visíveis no navegador: **só URLs públicas, nunca segredos**.

Para rodar localmente, a origem do painel (ex.: `http://localhost:5175`) precisa estar em `CORS_ALLOWED_ORIGINS` da API e do serviço de dashboards.

## Como rodar

```bash
npm ci
npm run dev
```

## Testes e CI

- Testes em `src/**/*.test.{js,jsx}`, com Jest em ambiente jsdom. A configuração do Babel para os testes fica em `jest.config.js` e não afeta o build do Vite.
- O workflow `.github/workflows/ci.yml` roda o lint, os testes, o build e o build da imagem Docker a cada push e pull request para `develop` e `main`.
- Fluxo de branches: branch nova a partir da `develop` → PR para `develop` → PR de `develop` para `main`.

## Docker

A imagem faz o build com Node e serve o `dist` com nginx (sem root, porta `8080`).

```bash
docker build \
  --build-arg VITE_API_URL=https://api.seudominio.com \
  --build-arg VITE_DASH_URL=https://dash.seudominio.com \
  --build-arg VITE_LOGIN_URL=https://login.seudominio.com \
  --build-arg VITE_PDV_URL=https://pdv.seudominio.com \
  -t pdv-admin .

docker run -p 8080:8080 pdv-admin
```

Mudou alguma URL? É preciso gerar a imagem de novo.

Os cabeçalhos de segurança ficam em `security-headers.conf`, incluído pelo `nginx.conf`. A Content-Security-Policy só permite scripts, estilos e imagens do próprio site e chamadas para as origens de `VITE_API_URL` e `VITE_DASH_URL` (preenchidas no build da imagem). Se o painel passar a carregar algo de outro domínio, libere-o lá. O HSTS fica no proxy HTTPS.
