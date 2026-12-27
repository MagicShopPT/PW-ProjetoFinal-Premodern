# Etapa 8 · Validação técnica local

Branch `feature/etapa-08-revisao-entrega`, a partir de `abd58dbf8d25f6be5b08c97b5d5ada0dad5dccb1`. Antes da criação, main limpa e índice vazio. HEAD, main e origin/main locais mantêm a referência inicial. A consulta de origin confirmou a main na mesma referência antes da publicação. Leitura das sete páginas de ProjetoFinal_loja_online_Fullstack.pdf. Este registo cobre a revisão local, sem atribuir classificação. A instalação e os percursos foram ensaiados antes da publicação, a partir de uma cópia local. O README inclui agora também a clonagem e o diagrama ER.

## Evidência e reprodução

Seguir os passos 1 a 4 do [README](../README.md) num PowerShell interativo. O primeiro arranque anterior podia apresentar uma loja vazia. A demonstração passou a preparar contas, catálogo e histórico num só comando. A instrução antiga de completar o catálogo deixou de escrever na base.

- **Cópias** — arquivo Git de HEAD extraído para pastas temporárias distintas, sobreposto apenas com as alterações locais a testar. Sem node_modules, .env, SQLite, sessões, uploads, temporários ou logs da instalação de origem. Cache normal do npm permitida. Máquina Windows x64 já equipada com Node.js 26.2.0, npm 11.13.0 e Edge. Isolamento de ficheiros, sem reinstalação do sistema operativo.
- **Instalação** — `npm.cmd ci --ignore-scripts` instalou 339 pacotes. Os dois comandos Node do README testaram a escrita e leitura em SQLite em memória e converteram JPEG em WebP 12 × 8 com sharp. Portabilidade dependente dos binários nativos. A tentativa anterior sem a opção falhou no node-gyp por falta de ferramentas C++ para better-sqlite3. Não se repetiu essa instalação.
- **Ambiente** — `$env:ACADEMIC_DEMO = '1'`, `npm.cmd run demo -w server`, geração privada de SESSION_SECRET com randomBytes(32) conforme README e `npm.cmd run dev`. Express em 3001, Vite em 5173. GET /api/health respondeu com sucesso diretamente e via proxy. O Edge usou a API através da loja.
- **Credenciais** — comprador1@example.invalid, comprador2@example.invalid, vendedor1@example.invalid, vendedor2@example.invalid. Uma palavra-passe aleatória por conta apresentada uma vez no terminal. Os quatro perfis entraram na cópia de ensaio. Registo público só para comprador. O ficheiro académico é descartável. Se as credenciais se perderem, usar outra cópia limpa.
- **Seed** — criação exclusiva de server/db/academica.sqlite, esquema normal, quatro contas com hash, seis categorias, nove artigos públicos com ilustrações locais (um esgotado), um inativo, quatro encomendas em três estados, duas avaliações e dois favoritos. A encomenda 4 combina vendedores. O checkout da loja grava os exemplos e desconta stock. O seed define os estados iniciais diretamente para fins de ensaio. O carrinho começa vazio por sessão. Para vários vendedores, juntar os produtos 1 e 2. Upload demonstrado com PNG sintético. Repetir o comando de demonstração sobre a base existente devolveu erro e preservou o hash da cópia.
- **Repetição** — a cópia limpa permitiu preparar a base, arrancar, usar os dois perfis e realizar operações reais no navegador. Nova instalação independente após reorganização do README com os dois binários, criação das quatro contas, arranque e saúde via proxy. Os percursos Edge são ensaios externos da revisão, sem scripts de navegador ou contas pré-autenticadas no repositório.

O enunciado (§7.1) pede «credenciais de teste». O README indica as contas e o comando que revela as palavras-passe na criação da base. Não há exigência de uma combinação fixa. O ensaio dos quatro acessos confirma que o docente pode obter as credenciais localmente.

## Matriz funcional · §4.1

Em cada linha, os caminhos de páginas partem de client/src/pages e os testes de server/test. Os ficheiros de serviços do servidor ficam em server/services. A API tem prefixo /api. Os ensaios em Edge complementam os testes automatizados de API.

| Ref. e estado | Implementação e percurso de sucesso | Caso adverso e prova | Limite ou recomendação |
|---|---|---|---|
| RF1 cumprido | `AccountForm.jsx`, controllers/accounts.js, passwords.js. Criar conta, entrar e sair no Edge | Login incorreto rejeitado. auth.test.js cobre duplicado, limitação, rotação e expiração | Usar credenciais desta cópia |
| RF2 cumprido | usersRepository.js, demo.js. Entrada nos dois perfis e menus próprios | auth.test.js impede atribuir vendedor no registo | Provisionamento administrativo |
| RF3 cumprido | middleware/session.js e services/products.js. Vendedor edita artigo próprio | Edge e products.test.js. Comprador bloqueado, artigo alheio inacessível | Verificar sempre a API mesmo com rotas protegidas |
| RF4 cumprido | ProfilePage.jsx e `AccountForm.jsx`. Alterar nomes e recarregar /perfil | auth.test.js rejeita troca de perfil ou campos alheios à edição | Email e papel fixos |
| RF5 cumprido | `ProductFormPage.jsx`, productsRepository.js. Criar, editar preço, stock e imagem, desativar, reativar e remover | Edge confirmou detalhe indisponível e eliminação sem histórico. products.test.js preserva produtos vendidos e rejeita alteração alheia | Manter referências do histórico |
| RF6 cumprido | `ProductsPage.jsx`, productValidation.js. Pesquisa, categoria, preço, página seguinte em /produtos | Pesquisa vazia de resultados, filtros inválidos e ordenação fechada em products.test.js | Data e restantes ordens cobertas por API e revisão |
| RF7 cumprido | ProductDetailsPage.jsx, products.js. Ver artigo e vendedor em /produtos/1 | Edge demonstrou artigo inexistente e inativo. products.test.js | Detalhe público restrito aos campos públicos |
| RF8 cumprido | CartContext.jsx, `OrderSummary.jsx`, orders.js. Dois artigos, alterar para duas unidades, recarregar e remover outra linha | Edge confirmou isolamento após logout. orders.test.js cobre versão inválida e expiração | Carrinho em memória durante a sessão |
| RF9 cumprido | `CheckoutPage.jsx`, services/orders.js, ordersRepository.js. Morada fictícia, recibo e histórico | orders.test.js cobre falta de stock, rollback, repetição e disputa da última unidade | Sem pagamento. Última confirmação limitada à sessão |
| RF10 cumprido | OrdersPage.jsx, OrderDetailsPage.jsx e ordersRepository.js. Conferir venda e estado no histórico do comprador | Edge confirmou recusa de encomenda alheia e uma única linha visível na venda mista. orders.test.js e advanced.test.js | Venda mista só de leitura para cada vendedor |

## Funcionalidades avançadas · §§4.2 e 4.3

O trabalho individual exige três. Há cinco percursos com evidência. A avaliação de bónus cabe ao docente.

| Funcionalidade e estado | Ficheiro e prova positiva | Restrição verificada |
|---|---|---|
| Avaliações e média · cumprido | `Reviews.jsx`, reviewsRepository.js. Criar, editar e apagar na ficha, média em advanced.test.js | Compra elegível obrigatória, uma por comprador e produto |
| Favoritos · cumprido | FavoritesPage.jsx, favoritesRepository.js. Adicionar, rever e remover no Edge. advanced.test.js | Persistência por comprador, acesso reservado |
| Imagens · cumprido | `ProductFormPage.jsx`, productImages.js. Pré-visualizar, enviar, substituir e remover. advanced.test.js | MIME inválido recusado, limites e conversão WebP com sharp. Depende de disco local |
| Estados · cumprido | OrderDetailsPage.jsx e orders.js. Enviar a venda 2 e confirmar no histórico. Cancelar a 3 e medir stock +1 na cópia | Venda 4 bloqueada. Repetição do cancelamento recusada. advanced.test.js |
| Testes · cumprido | server/test, executor Node, incluindo auth.test.js e demo.test.js | Cobertura automática de API e SQLite. Ensaios de interface externos |

## Matriz técnica e segurança

| Referência e estado | Evidência | Limites e recomendação |
|---|---|---|
| §3 cumprido | client/src/main.jsx, server/app.js, server/db/connection.js, lockfile. React Router, Vite, Express e SQLite com SQL direto | Manter as versões validadas e a verificação de binários |
| §5.1 parcialmente cumprido | Componentes, pages, hooks, context, services/http.js e api.js. Formulários controlados com `useFields.js`, validação, 404, rotas privadas, erro, espera e vazio no Edge | Não se induziu falha e latência em cada chamada individual. A seleção de ficheiros é nativa |
| §5.2 cumprido | server/routes, controllers, services, repositories. Contas com controlador separado, validação, middleware de autenticação, perfil, erros JSON e server/.env.example. 36 combinações método/caminho conferidas no README | Manter o mesmo contrato de erro. Validar sempre a origem de desenvolvimento |
| §5.3 cumprido | schema.sql, db/init.js, demo.js e modelo-relacional.md. SQL parametrizado, ordenação por lista fechada, chaves ativas, NOT NULL, CHECK, UNIQUE, índices e transação imediata. database.test.js, orders.test.js, demo.test.js | Verificações de integridade e referências passaram na base de teste. Base original verificada apenas por leitura de bytes |
| §5.4 cumprido | passwords.js, session.js, protectWrites.js, productImages.js e orders.js. scrypt com salt, HttpOnly, SameSite Strict, Secure em produção, origem e cabeçalho, controlo por recurso, preço e stock no servidor | auth.test.js cobre expiração e logout, orders.test.js concorrência e advanced.test.js uploads e autorização. Uma instância, uma hora, 1 000 sessões. Sem ensaio em produção |
| §5.5 cumprido | git log com branches, alterações por tema e merges de PR até #6. ESLint e git diff --check | A integração depende das verificações finais do PR |
| §§7 e 10 parcialmente cumpridos | README, diagrama ER, código, ambiente de exemplo, seed e execução comprovados | Partilha, PDF, declaração final e defesa por comprovar |
| §8 parcialmente cumprido | Evidências para funcionalidades 25%, frontend 15%, backend 15%, SQLite 10%, segurança 10% e qualidade/Git 10% | Documentação 5% incompleta e defesa 10% pendente. Sem estimativa de nota |
| §9 parcialmente cumprido | Registos das etapas no guia técnico. Instalação ensaiada porque o limite é 10 nos critérios dependentes da execução se falhar | Confirmar autoria, fontes, compreensão e declaração no PDF |

## Edge, teclado e legibilidade

Nos 360, 768 e 1280 px verifiquei por automação do Edge a geometria, largura do documento e nomes de controlos. Não detetei deslocação horizontal nas vistas medidas.

| Área | Vistas verificadas nas três larguras |
|---|---|
| Pública | Início, catálogo, pesquisa sem resultados, detalhe, produto inexistente, registo, login e 404 |
| Comprador | Perfil, favoritos, avaliação, carrinho, checkout, lista e detalhe de encomendas |
| Vendedor | Gestão de artigos, criação, pré-visualização de imagem, edição, vendas, encomenda mista e controlos de estado |

Simulei latência no catálogo e observei o estado de carregamento. Testei credenciais inválidas e imagem rejeitada. O teclado permitiu avançar com Tab e ativar com Enter. No login, Shift+Tab regressou da palavra-passe ao email com contorno de 3 px. A amostra de cores calculadas mostrou texto escuro em fundo claro, botões com texto branco em vermelho escuro e navegação clara sobre fundo escuro. Verificação parcial de contraste e ordem de foco. Faltam revisão visual humana de todos os estados, leitor de ecrã e cobertura integral por teclado. Acessibilidade fica fora das cinco funcionalidades avançadas contabilizadas.

## Execução e segurança dos ficheiros

- `npm.cmd test` — 167 aprovados, incluindo os 165 anteriores, zero falhas, omissões ou cancelamentos. Os dois novos ensaios em memória verificam contas e hashes, catálogo, totais, stock, favoritos, avaliações, integrity_check, foreign_key_check e recusa de repetição.
- `npm.cmd run lint` e `npm.cmd run build` — concluídos com sucesso. `npm.cmd audit --audit-level=high` — zero vulnerabilidades reportadas. O npm avisou sobre a versão descontinuada do ESLint. Sem atualização automática.
- `git diff --check` e `git status -sb` — sem erro de espaços no diff e sem alterações no índice. Apenas os caminhos abaixo em trabalho local.
- `server/db/premodern.sqlite` — 94 208 bytes e SHA-256 `54BC6C5616A1EA1876E94790F92D5EB75F3E4BBC0586A8CB6038F6C6BF754CEB` antes e depois. Nenhuma migração, execução de seed ou abertura para escrita na origem.
- Inspeção dos candidatos, nomes versionados, exclusões Git e pesquisa de padrões de segredos. Sem credenciais reais, chaves privadas, dados pessoais identificados, .env privado, PDF, SQLite, uploads, logs, dependências ou compilados nos candidatos. Os emails de ensaio são fictícios. A inspeção cobre o estado atual do código e não certifica todo o histórico.

## Problemas por prioridade

| Prioridade | Conclusão |
|---|---|
| CRÍTICO | Arranque sem catálogo ao seguir apenas a sequência inicial. Corrigido e ensaiado. Sem bloqueio local conhecido no ambiente validado |
| ALTO | Entrega académica por completar. Confirmar acesso do docente, relatório com declaração de IA e defesa |
| MÉDIO | Instruções dispersas, formulários com valores iniciais sem controlo React e lógica HTTP de contas nas rotas. Corrigidos. Permanece a dependência dos binários nativos |
| BAIXO | Ampliar ensaios de acessibilidade e repetir instalação noutra máquina. Reavaliar ESLint numa etapa autorizada |

## Inventário da revisão

**Modificados**

- `README.md`
- `client/src/components/AccountForm.jsx`
- `client/src/components/OrderSummary.jsx`
- `client/src/components/Reviews.jsx`
- `client/src/pages/CheckoutPage.jsx`
- `client/src/pages/ProductFormPage.jsx`
- `client/src/pages/ProductsPage.jsx`
- `server/db/catalog.js`
- `server/db/demo.js`
- `server/routes/accounts.js`

**Novos**

- `client/src/hooks/useFields.js`
- `docs/guia-tecnico.md`
- `server/controllers/accounts.js`
- `server/test/demo.test.js`
- `docs/validacao-etapa-8.md`

As mudanças abrangem o seed e a compatibilidade do comando de catálogo, dois testes, separação das contas, controlo dos formulários de conta, produto, filtros, quantidades, morada e avaliações, README e referência técnica. Sem alterações de esquema ou dependências.

## Checklist de entrega e operações pendentes

- [x] Código local, .env.example, README com credenciais geradas no terminal, API e ligação ER.
- [x] Instalação isolada, arranque, dez percursos funcionais e cinco avançados com evidência.
- [ ] Confirmar o acesso do docente à versão final após a integração.
- [ ] Até 28/12/2026, reunir código, README e PDF académico até cinco páginas, incluindo declaração de IA.
- [ ] Defesa em 04/01/2027, 15 minutos de demonstração e 10 de perguntas.

**Elementos factuais para declarar IA.** O histórico regista apoio de Codex na interpretação e planeamento das etapas, geração e revisão de JavaScript, JSX e SQL, correções, testes de API e navegador e documentação. Nesta etapa incluiu o seed, formulários, controlador de contas, testes e esta matriz. A ilustração do castelo está identificada no projeto como gerada por IA da OpenAI. O aluno definiu o âmbito, aprovou as etapas e autorizou a exceção de instalação e a biblioteca de imagens. Cabe-lhe identificar as alterações que fez pessoalmente, validar o que adotou, confirmar as fontes dos restantes recursos e explicar o código. Ver os registos no guia técnico.
