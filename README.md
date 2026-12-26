# Premodern Portugal — Loja Online

**PW-ProjetoFinal-Premodern** é o projeto final de Programação Web do 2.º ano da Licenciatura em Informática do ISMT, ano letivo 2026/2027.

## Objetivos académicos

Desenvolver de raiz uma loja online de acordo com o enunciado `ProjetoFinal_loja_online_Fullstack.pdf`. O projeto visa praticar a integração de uma interface web com uma API, a persistência de dados relacionais e a validação do comportamento da aplicação com testes automatizados.

## Tecnologias e funcionalidades previstas

- Frontend em React com Vite.
- Backend em Node.js com Express.
- Base de dados SQLite com SQL explícito, sem ORM.
- Avaliações e comentários, favoritos, estados de encomenda e upload de imagens.

## Estado atual

**Etapa 7 em validação local.** O catálogo inclui avaliações públicas de compras não canceladas. Os compradores podem gerir favoritos e avaliações. Os vendedores podem carregar imagens e gerir os estados das encomendas que lhes pertencem integralmente.

## Executar no Windows

Abrir o PowerShell na raiz do projeto. Ambiente usado para validação: Node.js 26.2.0 e npm 11.13.0.
Instalar uma vez com o primeiro comando. Em cada novo terminal, gerar o segredo no ambiente do processo e iniciar o projeto. O comando de geração não imprime o segredo nem o grava no repositório.

```powershell
npm.cmd ci --ignore-scripts
$env:SESSION_SECRET = node -p "require('node:crypto').randomBytes(32).toString('hex')"
npm.cmd run dev
```

Abrir [a página inicial](http://127.0.0.1:5173/) ou [a API local](http://127.0.0.1:3001/api/health). Usar Ctrl+C para parar os dois processos. Os servidores escutam apenas em 127.0.0.1. Se a porta 5173 estiver ocupada, o Vite assinala o conflito. Para usar a porta 5174, abrir dois terminais na raiz e executar um comando em cada um.

```powershell
$env:APP_ORIGIN = 'http://127.0.0.1:5174'
npm.cmd run dev -w server
npm.cmd run dev -w client -- --port 5174
```

Com os dois processos ativos, confirmar a resposta direta e a resposta através do proxy no PowerShell.

```powershell
Invoke-RestMethod http://127.0.0.1:3001/api/health
Invoke-RestMethod http://127.0.0.1:5173/api/health
```

Ambos devem apresentar `status` igual a `ok` e `service` igual a `premodern-api`.

### Instalação limpa no Windows e módulos nativos

O procedimento oficial validado neste projeto é `npm.cmd ci --ignore-scripts` no Windows x64, com Node.js **26.2.0**, npm **11.13.0** e o `package-lock.json` da Etapa 7. Executar na raiz de uma cópia nova, preservando o ficheiro de bloqueio e as dependências opcionais de plataforma. O npm instala as versões bloqueadas e omite os scripts de ciclo de vida da instalação. Os comandos explícitos de teste, lint e build continuam disponíveis.

No mesmo ambiente, **`npm.cmd ci` sem opções falhou**. O npm tentou executar `node-gyp rebuild` para `better-sqlite3@13.2.0` e terminou com código 1 porque não encontrou uma instalação compatível do Visual Studio com as ferramentas C++. O projeto já utilizava este driver antes da Etapa 7.

Tanto `better-sqlite3` como `sharp@0.35.6` utilizam código nativo. A instalação isolada com scripts desativados funcionou com os binários distribuídos para este ambiente pelo npm, sem reutilizar a pasta `node_modules` original nem copiar binários manualmente. A disponibilidade destes binários varia com o sistema operativo, arquitetura e versão do Node. Noutro ambiente pode ser necessário compilar com uma cadeia C++ compatível. Repetir a validação se o ambiente ou o lockfile mudar.

Para testar os dois módulos a partir da raiz, no PowerShell, executar os comandos seguintes. O primeiro escreve e lê apenas em SQLite em memória. O segundo cria um JPEG sintético, converte-o em WebP e lê as dimensões do resultado.

```powershell
node -e "const db=require('better-sqlite3')(':memory:');db.exec('CREATE TABLE demo (name TEXT)');db.prepare('INSERT INTO demo VALUES (?)').run('Teste');console.log(db.prepare('SELECT name FROM demo').pluck().get());db.close()"
node -e "const sharp=require('sharp');console.log(sharp.versions.sharp);sharp({create:{width:12,height:8,channels:3,background:'orange'}}).jpeg().toBuffer().then(b=>sharp(b).webp().toBuffer()).then(b=>sharp(b).metadata()).then(m=>console.log(m.format,m.width,m.height))"
```

Resultados esperados: `Teste`, versão `0.35.6` e `webp 12 8`. A seguir executar os comandos da secção de verificação na raiz.

### Configuração do servidor

`SESSION_SECRET` é obrigatório. Gerar 32 bytes aleatórios conforme indicado acima no PowerShell que inicia a API. Em alternativa, copiar `server/.env.example` para `server/.env` apenas se ainda não existir e preencher localmente. O valor deve ser privado, único por ambiente e ficar fora de Git e do prefixo `VITE_`. Para retirar a variável da sessão do PowerShell depois de parar o servidor, usar `Remove-Item Env:SESSION_SECRET`.

`PORT` define a porta do Express (3001). O Vite lê essa porta para o proxy. `APP_ORIGIN` deve coincidir com a origem aberta no navegador, incluindo esquema, endereço e porta, sem barra final. Para desenvolvimento usar `http://127.0.0.1:5173`. Se usar a porta 5174, definir a origem alternativa no terminal da API antes do arranque. Em produção usar `NODE_ENV=production` e uma origem HTTPS explícita, com o proxy HTTPS a encaminhar a API na mesma origem. `ACADEMIC_DEMO=0` seleciona a base local.

### Verificações na raiz

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
npm.cmd audit --audit-level=high
npm.cmd ls --depth=0
```

O teste usa o executor nativo do Node e inicia o Express numa porta local atribuída pelo sistema. O build gera `client/dist/`. O proxy só funciona durante o desenvolvimento. Para servir o build, o alojamento terá de encaminhar `/api` para o Express e as rotas do cliente para `index.html`.

## Etapa 7 — funcionalidades avançadas

### Relação com o enunciado

A secção 4.2 apresenta sugestões e a secção 4.3 pede pelo menos três funcionalidades avançadas num projeto individual. As cinco opções escolhidas são avaliações com média, favoritos, gestão de estados pelo vendedor, envio de imagens para o servidor e testes automatizados. As secções 4.2 e 8.3 distinguem a implementação da atribuição da bonificação. A escolha de biblioteca e os limites seguintes são decisões do projeto.

### Avaliações e favoritos

| Pedido a partir de `/api` | Acesso e finalidade |
| --- | --- |
| `GET /products/:id/reviews` | Público. Média, contagem e avaliações de um artigo ativo. |
| `GET /products/:id/reviews/me` | Comprador. Devolve a elegibilidade e a sua avaliação, se existir. |
| `PUT /products/:id/reviews/me` | Comprador com compra não cancelada. Exemplo: `{"rating":4,"comment":"Boa apresentação."}`. |
| `DELETE /products/:id/reviews/me` | Comprador. Remove apenas a avaliação própria. |
| `GET /favorites` | Comprador. Lista pessoal guardada no SQLite. |
| `PUT /favorites/:id`, `DELETE /favorites/:id` | Comprador. Guardar ou remover pelo identificador do produto. |

Enviar `{}` nos PUT de favoritos e nos DELETE. Os pedidos de escrita seguem as regras de origem, sessão e cabeçalho CSRF indicadas na Etapa 6. O servidor retira a identidade da sessão e o produto do caminho. A lista pública apresenta apenas o primeiro nome, a data de criação, as estrelas e o comentário. A nota é inteira de 1 a 5, com texto simples opcional até 600 caracteres, apresentado como texto React. Sem notas, a média é `null`.

A escolha de aceitar qualquer encomenda não cancelada decorre do pedido da etapa. Uma consulta EXISTS verifica a presença do produto no histórico do comprador, mesmo antes da entrega. A chave única do par impede duplicações. O PUT cria ou atualiza a mesma avaliação, conservando a data original. Se a última compra válida for cancelada, o comentário deixa de contar e de aparecer publicamente. Continua guardado até ser eliminado pelo autor ou voltar a existir uma compra válida. O vendedor não pode avaliar.

Os favoritos pertencem à conta e mantêm-se depois de sair ou reiniciar a API com a mesma base. A chave composta torna as escritas repetíveis. Produtos sem stock continuam identificados como esgotados. Para um produto desativado a lista dá apenas a referência existente e o sinal de indisponibilidade, com opção de retirar. Uma eliminação física remove o favorito por cascata. Marcar um coração não mexe no carrinho nem reserva stock.

### Estados das encomendas

O vendedor consulta o detalhe em `GET /api/seller/orders/:id` e recebe a lista de transições permitidas. O pedido `PATCH /api/seller/orders/:id/status` aceita unicamente o estado pretendido, por exemplo `{"status":"processing"}`. O comprador consulta o resultado em `GET /api/orders` e `GET /api/orders/:id`.

| Estado atual | Destinos permitidos numa encomenda só desse vendedor |
| --- | --- |
| Pendente (`pending`) | Em preparação (`processing`) ou Cancelada (`cancelled`) |
| Em preparação (`processing`) | Enviada (`shipped`) |
| Enviada (`shipped`) | Entregue (`delivered`) |
| Entregue (`delivered`) | Nenhum |
| Cancelada (`cancelled`) | Nenhum |

O checkout começa em pendente. Uma encomenda com vários vendedores guarda um único estado em `orders`. Permitir que um vendedor alterasse esse estado também mudaria a venda dos restantes. Por isso, todos têm apenas consulta da sua parte. O teste de propriedade conta vendedores sobre todas as linhas históricas antes de autorizar a transição. Não há novo perfil nem estado por linha.

O serviço inicia uma transação imediata, valida o perfil e a propriedade e exige que a escrita condicional altere uma única encomenda no estado de origem. O cancelamento só é permitido a partir de pendente. Repõe as quantidades agrupadas pelo produto original sem reativar artigos nem ultrapassar 1 000 000 unidades por produto. Se uma reposição falhar, tudo reverte. Uma segunda tentativa de cancelamento encontra um estado terminal e devolve 409. As linhas, o total e o comprador ficam intactos. Estado desconhecido devolve 400, encomenda alheia 404 e tentativa unilateral numa venda conjunta 403.

### Imagens de vendedor

- `POST /api/seller/products/with-image` cria o produto com uma imagem. `PUT /api/seller/products/:id/image` substitui a imagem de um produto do vendedor. O pedido é JSON com `fields` (campos normais do produto, sem `imagePath`) e `file` (nome em `name`, tipo MIME em `type`, base64 canónico sem prefixo em `content`). Na substituição, `fields` pode ser `{}`. O transporte em JSON facilita reutilizar a API sem um parser multipart. Implica cerca de um terço de tamanho adicional em trânsito.
- Só estas rotas admitem até 7 MiB de JSON, após autenticação, perfil, origem e cabeçalho. A aplicação limita a dois pedidos de processamento de imagem em simultâneo. O limite habitual dos restantes pedidos continua em 16 KiB.
- Aceita uma imagem estática por artigo, até 5 MB (5 000 000 bytes), 4096 px por lado e 12 megapíxeis. Nome simples com extensão .jpg, .jpeg, .png ou .webp, sem caminhos ou extensões duplas. Verifica tipo declarado, assinatura, limites e descodificação real. A pré-visualização no cliente é provisória.
- O servidor usa [sharp](https://sharp.pixelplumbing.com/) 0.35.6 (Apache-2.0, Node a partir de 20.9.0) para rodar segundo a orientação, limitar a 1200 px por lado sem ampliar e recodificar em WebP. Os testes usam imagens sintéticas com EXIF e verificam a saída sem EXIF, ICC ou XMP. As nove ilustrações locais e a substituição permanecem disponíveis.
- O servidor cria um nome aleatório de 128 bits e abre um ficheiro novo em `server/uploads/`, excluído pelo Git. O campo existente `products.image_path` contém uma referência interna. O cliente nunca pode indicar um caminho de servidor ou um URL externo. A edição pode manter a imagem ao omitir o campo, escolher uma das chaves locais ou usar `PATCH /api/products/:id` com `{"imagePath":null}`.
- `GET /api/product-images/:name` exige o formato interno de 32 dígitos hexadecimais minúsculos e extensão .webp, uma referência num produto publicado e um ficheiro regular. A resposta é `image/webp`, com `nosniff`. Não existe exposição estática da pasta. Um produto inativo deixa de disponibilizar a sua imagem exclusiva publicamente.
- A escrita exclusiva precede a mudança de referência e só após o commit se tenta remover a anterior. Em caso de erro a nova imagem sem referência é retirada. Cada limpeza verifica referências de todos os produtos, incluindo inativos. Uma falha de energia ou do sistema de ficheiros pode deixar um órfão. Para manutenção, parar a API, salvaguardar a pasta e a base correspondente, comparar os nomes internos com `SELECT DISTINCT image_path FROM products WHERE image_path IS NOT NULL` e rever manualmente os ficheiros sem correspondência antes de os retirar. Nunca apagar a pasta em bloco. A demonstração pressupõe uma instância com disco local persistente. O controlo de concorrência é local ao processo e não substitui quotas de disco.
- A plataforma usa a mesma pasta para o catálogo local e a demonstração por omissão. Evitar executar instâncias com bases distintas sobre a mesma pasta. Os testes injetam uma pasta temporária exclusiva.

- `GET /api/seller/products/:id/image` exige o vendedor proprietário e permite a pré-visualização de referências carregadas mesmo quando o produto está inativo.

### Demonstração e validação

1. Seguir as instruções de demonstração académica da Etapa 5 com os dados fictícios isolados. Os comandos anteriores de instalação devem incluir dependências opcionais de plataforma para o sharp. Confirmar com `node -p "require('sharp').versions.sharp"`. Usar apenas as credenciais geradas localmente, em perfis de navegador diferentes.
2. Como comprador, escolher o coração no catálogo. Abrir **Favoritos**, terminar sessão e voltar a entrar. Seguir a ligação para os detalhes, retirar dos favoritos e experimentar adicionar ao carrinho em separado.
3. Simular a compra de um artigo. Nos detalhes selecionar as estrelas com Tab e as setas, guardar um comentário fictício, editar e apagar. Abrir a página pública e confirmar a média. Comparar com uma conta sem compra.
4. Como vendedor, abrir **Vendas** e selecionar a encomenda. Confirmar uma transição e consultar o histórico do comprador. Numa nova encomenda pendente de vendedor único, testar o cancelamento e conferir o stock. Comprar artigos de dois vendedores numa só encomenda para demonstrar o bloqueio por ambos.
5. Editar um artigo próprio ou criar um novo. Selecionar uma imagem de utilização autorizada, observar a pré-visualização e guardar. Conferir os detalhes públicos, substituir a imagem e regressar à galeria local. Experimentar um formato proibido. Preservar os direitos das imagens e evitar dados reais.
6. Executar `npm.cmd test -w server -- test/advanced.test.js`, `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run build` e `npm.cmd audit --audit-level=high`. Os ensaios usam SQLite isolado e ficheiros fictícios temporários. O esquema, os triggers e a versão permanecem os da Etapa 3.
7. Registo para a defesa: o Codex apoiou a leitura do enunciado, a comparação das opções de estados para encomendas mistas, a implementação em JavaScript e SQL, os ensaios HTTP e automatizados no Edge e a documentação. Os dados e imagens dos testes são sintéticos. Distinguir esta assistência da implementação e validação pessoal demonstradas pelo estudante.

## Etapa 6 — carrinho, compra simulada e histórico (RF8–RF10)

### Demonstração local

1. Usar os comandos de instalação e arranque acima e a **demonstração académica da Etapa 5** abaixo. Preparar as contas fictícias e o catálogo apenas na base académica isolada, com a API parada. Se já existirem, reutilizar as contas locais. Dispensar os comandos de inicialização e povoamento da Etapa 3.
2. Em `/produtos`, entrar como comprador, adicionar artigos de dois vendedores, abrir um detalhe e voltar ao carrinho. Recarregar a página. Alterar a quantidade, premir **Atualizar**, remover um artigo e voltar a adicioná-lo. **Limpar carrinho** remove todas as linhas.
3. Abrir `/checkout`, rever os artigos e indicar apenas uma morada fictícia, por exemplo «Rua do Exemplo, 1, Vila Fictícia». Confirmar a compra simulada. A confirmação apresenta o número, o estado inicial pendente e o total efetivo. Não há cobrança, expedição nem campos bancários.
4. Consultar `/encomendas` e abrir o detalhe. Com outra conta de comprador verificar o isolamento. Entrar com cada vendedor em `/vendedor/encomendas` e comparar os seus artigos e subtotais. Para comparar sessões em simultâneo usar perfis de navegador separados.
5. Para demonstrar falta de stock, deixar o checkout aberto e reduzir o stock pelo formulário do vendedor noutro perfil. Confirmar a compra, rever a mensagem e corrigir ou remover a linha no carrinho. Cada simulação bem-sucedida desconta stock na base académica e fica no histórico.

### API e persistência do carrinho (RF8)

| Pedido em `/api` | Corpo ou resultado |
| --- | --- |
| `GET /cart` | Versão, linhas, disponibilidade e estimativa em cêntimos. |
| `PUT /cart/:id` | `{"version":"<versão recebida>","quantity":2}` adiciona o produto ou define a quantidade absoluta. |
| `DELETE /cart/:id` | `{"version":"<versão recebida>"}` retira o artigo. |
| `DELETE /cart` | Mesmo corpo, limpa o carrinho. |
| `POST /orders` | Confirma a versão revista com uma morada fictícia (RF9). |
| `GET /orders`, `GET /orders/:id` | Histórico e detalhe do próprio comprador (RF10). |
| `GET /seller/orders`, `GET /seller/orders/:id` | Vendas e linhas do próprio vendedor (RF10). |

O carrinho está na memória do servidor, na sessão autenticada de comprador. Mantém-se ao navegar e recarregar até ao logout, rotação, expiração ou reinício do processo. O React descarta o estado ao mudar de conta. O cookie HttpOnly identifica a sessão. O navegador não guarda artigos, credenciais ou moradas em localStorage ou sessionStorage. O catálogo e os detalhes continuam públicos.

Cada escrita exige a origem prevista, o cabeçalho `X-PW-Request: 1`, JSON e a versão atual. O servidor só aceita os campos documentados. Perfis incorretos recebem 403, sessões em falta 401, dados inválidos 400 e referências privadas alheias 404. Usar a nova versão devolvida após cada alteração. É possível ter 50 produtos distintos e 1 a 99 unidades por artigo, dentro do stock. O stock não fica reservado. Um artigo removido ou inativo recebe uma indicação de indisponibilidade e pode ser retirado do carrinho.

### Checkout simulado (RF9)

Ao abrir o checkout pelo carrinho, a aplicação volta a consultar o catálogo. Se o preço unitário mudou, o servidor renova a versão e conserva o preço da primeira seleção para comparação. A interface indica o preço anterior e o atual e exige uma confirmação adicional para o novo total. A API valida a versão no servidor. A caixa de confirmação pertence à interface. Se o preço mudar após a revisão, a transação recusa a versão anterior (409), sem consumir o carrinho.

**Identidade do produto.** O SQLite pode reutilizar o id de um produto eliminado sem histórico. O serviço compara também o vendedor, o nome e o preço. Isto reduz o risco de troca de artigos nesta demonstração. Um artigo recriado com exatamente o mesmo id, vendedor, nome e preço continua indistinguível para estas verificações. Distinguir todas as recriações exigiria um identificador permanente adicional.

Exemplo abreviado de uma linha após PUT e da confirmação correspondente. Substituir o marcador pela versão devolvida pela API, que muda após cada edição.

```json
{"version":"<versão recebida>","items":[{"productId":1,"name":"Artigo fictício","quantity":2,"priceCents":1990,"subtotalCents":3980,"available":true}],"totalCents":3980}
```

`POST /api/orders` recebe apenas o seguinte objeto. Produtos e quantidades já estão na sessão.

```json
{"version":"<versão recebida>","shippingAddress":"Rua do Exemplo, 1, Vila Fictícia"}
```

Exemplo de resposta HTTP 201 com identificador ilustrativo:

```json
{"order":{"id":1,"totalCents":3980}}
```

- A identidade vem da sessão. O servidor lê preço, atividade, vendedor e stock no SQLite. Quantidade e preço são inteiros. O máximo de 50 × 99 × 999 999 999 cêntimos cabe num inteiro seguro. O total resulta da soma dos subtotais e é conferido com as linhas geradas pelo SQLite.
- A transação síncrona usa `BEGIN IMMEDIATE` antes da primeira leitura do catálogo. O desconto condicional exige produto ativo e stock suficiente, com uma linha alterada por artigo. Descontos, cabeçalho, linhas e verificação do total ficam na mesma transação. Uma falha reverte tudo e preserva o carrinho. Stock insuficiente, versão antiga ou preço alterado devolvem 409. Confirmar de novo apenas após rever os artigos.
- A operação usa a versão aleatória do carrinho na sessão do comprador. Após o commit, guarda em memória o último resultado e a impressão da morada normalizada e consome o carrinho. O reenvio da mesma versão com os mesmos dados devolve 200 e a mesma confirmação. Uma morada diferente com essa versão devolve 409. Versões consumidas mais antigas deixam de corresponder ao carrinho.
- **Limite de idempotência.** A última resposta só pode ser recuperada na sessão atual, numa instância. Não há registo persistente da chave no SQLite. Reinício, expiração, múltiplos processos ou falha entre commit e resposta impedem garantir a recuperação da confirmação. Em caso de dúvida consultar o histórico antes de repetir. Bloqueios SQLite devolvem 503 sem repetição automática.

### Históricos e defesa oral (RF10)

As consultas parametrizadas filtram pela identidade da sessão antes de agregar. A lista inclui número, data, estado e total. No detalhe, o comprador vê a entrega fictícia e todas as linhas. O vendedor vê apenas as suas linhas e a respetiva soma, sem a morada, o comprador ou artigos alheios. Não há operação para alterar estados.

Os valores históricos vêm de `order_items`. Os triggers verificam o produto na inserção e impedem editar ou eliminar linhas. O SQLite calcula cada subtotal e as chaves estrangeiras protegem produtos encomendados. A aplicação garante a existência de linhas, a correspondência do total e a ausência de operações para substituir o comprador ou o total. Uma escrita SQL direta aos cabeçalhos fora do serviço não tem todas estas garantias. O esquema mantém-se inalterado.

**Validação.** Na raiz executar `npm.cmd test -w server -- test/orders.test.js`, `npm.cmd test`, `npm.cmd run lint`, `npm.cmd run build` e `npm.cmd audit --audit-level=high`. Os ensaios usam SQLite em memória e, para reproduzir contenção entre ligações, uma cópia temporária dos dados fictícios criada a partir da memória. O histórico académico é apresentado sem paginação.

**Apoio de IA.** O Codex apoiou a leitura do enunciado e do esquema, o desenvolvimento da API e do React, a preparação de dados fictícios, os testes de concorrência, os percursos automatizados no Edge e esta documentação. Na defesa, distinguir os ensaios automatizados das verificações pessoais realizadas pelo estudante.

## Etapa 5 — catálogo e gestão de produtos (RF5–RF7)

### Ensaio local com dados fictícios

Na raiz, após instalar as dependências, parar a API. Seguir as precauções da demonstração académica da Etapa 4. Se já tiver as contas académicas, omitir o primeiro comando e utilizar as credenciais guardadas.

```powershell
npm.cmd run demo -w server
$env:ACADEMIC_DEMO = '1'
npm.cmd run demo:catalog -w server
$env:SESSION_SECRET = node -p "require('node:crypto').randomBytes(32).toString('hex')"
npm.cmd run dev
```

O segundo script de demonstração exige os dois vendedores fictícios em `server/db/academica.sqlite`. Insere seis categorias e nove produtos numa transação, incluindo um esgotado. Se já houver categorias ou artigos, preserva o catálogo. A base local vazia precisa de categorias e vendedores para permitir a criação de artigos. Dispensar `db:init` e `db:seed` da Etapa 3 para proteger a base original.

Abrir `http://127.0.0.1:5173/produtos`, pesquisar por «Bon», ordenar por preço e abrir um detalhe em `/produtos/:id`. Voltar através da ligação para recuperar os filtros. Com uma conta de vendedor, abrir **Os meus produtos** em `/vendedor/produtos`. Criar em `/vendedor/produtos/novo`, editar em `/vendedor/produtos/:id/editar` e experimentar desativar e reativar. Confirmar a visibilidade numa janela privada e comparar com o acesso de um comprador.

Com a aplicação parada, executar na raiz `npm.cmd test -w server -- test/products.test.js` para o catálogo ou `npm.cmd test` para todos os testes. Usar também os comandos de lint, build e auditoria acima. Os testes de produtos criam contas efémeras e usam SQLite em memória.

### API e exemplos

| Pedido | Resultado |
| --- | --- |
| `GET /api/categories` | Lista `categories` e mapa de referências locais `images`. |
| `GET /api/products` | Página pública de artigos ativos. Stock zero implica `available: false`. |
| `GET /api/products/:id` | Objeto `product` com descrição, categoria, preço, stock, disponibilidade, imagem e primeiro nome público do vendedor. Artigos ocultos ou inexistentes devolvem 404. |
| `GET /api/seller/products` e `GET /api/seller/products/:id` | Lista paginada ou detalhe do próprio vendedor, incluindo artigos inativos e indicadores `isActive` e `hasHistory`. |
| `POST /api/products` | Cria e devolve `product` (201). |
| `PATCH /api/products/:id` | Atualiza os campos enviados e devolve `product` (200). |
| `DELETE /api/products/:id` | Enviar `{}`. Devolve `{"action":"deleted"}` ou `{"action":"deactivated"}` (200). |

Exemplo sem resultados para `GET /api/products?search=inexistente&category=1&sort=price_asc&page=1&limit=6` na demonstração.

```json
{"products":[],"page":1,"limit":6,"total":0,"totalPages":0}
```

Exemplo de corpo de criação com a categoria 1 da demonstração.

```json
{"name":"T-shirt Torre","description":"Algodão preto","categoryId":1,"price":"19,90","stock":4,"imagePath":"t-shirt-preta"}
```

A resposta inclui `priceCents` igual a 1990. Para esgotar um artigo, enviar `{"stock":0}` por PATCH. Para o ocultar, enviar `{"isActive":false}`. As escritas usam a sessão HttpOnly, a origem configurada, `X-PW-Request: 1` e `Content-Type: application/json`. Exemplo de erro de validação (400) para campos adicionais como `seller_id`:

```json
{"error":"Campo não autorizado."}
```

### Decisões para a defesa oral e limitações

- O React mantém os filtros no URL. A API pesquisa no nome e descrição (até 100 caracteres de pesquisa), trata `!`, `%` e `_` literalmente e filtra pelo identificador positivo da categoria. O LIKE e NOCASE nativos do SQLite distinguem algumas variantes acentuadas de maiúsculas e minúsculas.
- O servidor associa `recent` (predefinição), `name`, `price_asc` e `price_desc` a expressões SQL fixas. O identificador desempata os resultados. A contagem e a página partilham a mesma transação de leitura. LIMIT e OFFSET usam `limit` (1–48, por omissão 6) e `page` (1–100000, por omissão 1). Uma página além do fim devolve a lista vazia.
- O servidor aceita preço em texto entre 0 e 9999999,99 euros, com ponto ou vírgula e até duas casas decimais. Converte as partes inteiras em cêntimos sem arredondar frações binárias. Valida nome (1–120 caracteres), descrição (1–3000), categoria existente e stock inteiro (0–1000000).
- A sessão fornece o proprietário. A API exige o perfil de vendedor e restringe o SQL ao proprietário (404 para artigo alheio). Desativar é reversível. Eliminar sem histórico é definitivo. Com linhas de encomenda, DELETE desativa dentro de uma transação de escrita imediata que evita alterações concorrentes entre a verificação e a decisão. Mantêm-se as chaves estrangeiras e os triggers históricos.
- Na Etapa 5, o formulário aceita uma chave de ilustração da lista fechada ou `null`. O cliente mostra uma das nove posições de `artigos.png` ou uma imagem de substituição. Referências antigas desconhecidas recebem a substituição. Não há pedidos a URLs fornecidos por utilizadores.
- A seleção local da Etapa 5 coexiste com as imagens enviadas na Etapa 7. A compra continua simulada.
- Para o relatório académico, registar o apoio do Codex no desenvolvimento e validação e a geração da ilustração local por IA para a demonstração. Distinguir os ensaios automatizados no Edge da revisão pessoal pelo estudante.

## Etapa 4 — contas e permissões

### Utilizar a aplicação

1. Abrir **Criar conta** (`/criar-conta`). Introduzir nome próprio e apelido (1 a 60 caracteres cada), email e palavra-passe de 12 a 128 caracteres. Usar apenas informação fictícia. O servidor retira os espaços exteriores do email e converte-o para minúsculas. A palavra-passe é preservada tal como foi escrita antes da derivação.
2. Em **Entrar** (`/entrar`), usar o email e a palavra-passe do registo. O navegador recebe um cookie e o React volta a consultar a sessão ao recarregar a página.
3. **Perfil** (`/perfil`) mostra email e perfil e permite alterar apenas os nomes. O vendedor tem uma indicação própria na navegação. **Terminar sessão** revoga a sessão atual no servidor e expira o cookie.

### Pedidos à API

| Método e caminho | Corpo e resultado |
| --- | --- |
| `POST /api/auth/register` | `firstName`, `lastName`, `email`, `password`. Cria um comprador (201). Email duplicado devolve 409. |
| `POST /api/auth/login` | `email`, `password`. Valida a palavra-passe, roda a sessão e devolve o utilizador (200). |
| `POST /api/auth/logout` | Objeto vazio `{}`. Revoga a sessão atual (200). |
| `GET /api/auth/me` | Restaura a identidade da sessão (200). |
| `GET /api/users/me` | Lê o perfil da própria conta (200). |
| `PATCH /api/users/me` | Aceita apenas `firstName` e/ou `lastName`. Devolve o perfil atualizado (200). |

As respostas de conta usam `user` com id, nomes, email e perfil. Os erros têm um campo `error`. Pedidos inválidos devolvem 400, sessões inválidas 401, falta de permissão ou falha da proteção de origem 403 e excesso de tentativas 429 com `Retry-After`. O login devolve o mesmo erro para email desconhecido e palavra-passe incorreta.

### Chave e capacidade das sessões

Gerar `SESSION_SECRET` com o comando PowerShell da secção de arranque. A API valida o segredo **antes de abrir o SQLite**. São obrigatórios exatamente 64 caracteres hexadecimais (32 bytes depois da descodificação), sem espaços. O servidor rejeita valores ausentes, blocos repetidos, menos de 16 bytes distintos e sequências de passo constante. Estas regras detetam formatos e padrões inseguros, **mas não comprovam que a chave foi gerada aleatoriamente**. Usar sempre o gerador criptográfico do Node, sem escolher o valor à mão.

Cada processo aceita até **1 000 sessões**. O servidor verifica a validade em cada acesso protegido e limpa entradas expiradas a cada minuto, mesmo sem novos logins. Ao atingir o limite volta a limpar antes de admitir outra sessão. Sem vaga, responde com HTTP 503 e `Retry-After: 60`. O cliente pode tentar novamente após esse intervalo, sem garantia de disponibilidade. A rotação da sessão do próprio navegador substitui apenas a sua entrada. Nenhuma sessão de terceiros é expulsa. O logout liberta a vaga imediatamente.

O temporizador usa `unref()` para permitir a saída do Node. Ao encerrar o servidor, a API cancela a limpeza e esvazia o mapa de sessões. Este limite protege a memória de uma instância académica. Para vários processos seria necessário um armazenamento comum com expiração e controlo de capacidade.

### Segurança e decisões para a defesa

- **Autenticação.** O Node executa scrypt assíncrono (N=131072, r=8, p=1) com sal aleatório de 16 bytes e chave de 64 bytes. Compara os resultados com `timingSafeEqual`. Para um email desconhecido executa a mesma derivação. Só a consulta privada de credenciais lê o hash. O servidor usa instruções preparadas e a restrição UNIQUE protege registos concorrentes.
- **Sessões.** Um identificador opaco de 32 bytes aleatórios fica no cookie HttpOnly, SameSite=Strict, Path=/, durante uma hora sem renovação automática. Em produção é Secure com prefixo `__Host-` e exige HTTPS. A API guarda em memória o HMAC-SHA-256 do identificador como chave, a referência ao utilizador e a expiração. O React conserva apenas os dados públicos em memória. Não há tokens no localStorage. Reiniciar o processo invalida todas as sessões. Terminar uma sessão não revoga as de outros dispositivos.
- **CSRF e CORS.** As escritas exigem origem igual a `APP_ORIGIN`, JSON e `X-PW-Request: 1`. O navegador usa caminhos relativos pelo proxy Vite sem CORS aberto. O servidor aplica Helmet e as respostas de conta usam `no-store`. Nunca registar corpo de autenticação ou cookies nos logs do servidor ou proxy.
- **Autorização.** O registo público ignora o perfil pedido e usa o valor predefinido `buyer`. Em cada acesso protegido o servidor lê o utilizador pelo id da sessão. O PATCH usa esse id e rejeita campos adicionais, incluindo email e perfil. O middleware de perfil pode ser encadeado depois do de sessão para exigir `seller`. Estas permissões são testadas sem rotas comerciais. A proteção React apenas orienta a navegação.
- **Limites.** Por janela de 15 minutos há até 30 pedidos de registo/login por IP e 5 tentativas de login por email normalizado, incluindo sucessos. A limitação e as sessões são locais a um processo. O proxy de desenvolvimento pode concentrar os pedidos no mesmo IP. Uma instalação distribuída exigiria armazenamento partilhado, regras de proxy confiável, TLS e revisão dos limites. O registo duplicado é assinalado com 409. Não existe recuperação de palavra-passe nem mudança de email.
- **Testes.** `npm.cmd test -w server -- test/auth.test.js` executa os testes de contas com SQLite em memória, segredos efémeros e portas locais atribuídas pelo sistema. `npm.cmd test` inclui também os testes anteriores.

Para fundamentar estes parâmetros na defesa, consultar as recomendações da OWASP sobre [armazenamento de palavras-passe](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) e [gestão de sessões](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

### Demonstração académica local

Na raiz, com a API parada, usar um terminal PowerShell interativo privado, sem gravação, partilha de ecrã nem redirecionamento de saída. Preparar o segredo da sessão como indicado acima. Executar o primeiro comando apenas uma vez, com a base académica ainda inexistente.

```powershell
npm.cmd run demo -w server
$env:ACADEMIC_DEMO = '1'
npm.cmd run dev
```

O comando reserva em exclusivo `server/db/academica.sqlite` e cria dois compradores e dois vendedores numa transação. As contas usam o domínio reservado `example.invalid`. Cada palavra-passe aleatória é apresentada uma vez no terminal. O avaliador pode gerar as credenciais na sua máquina ou recebê-las individualmente por canal privado. Usar um gestor de palavras-passe para as guardar e fechar o terminal depois da entrega. Nunca anexar credenciais ao relatório, Git, screenshots ou logs. Não as reutilizar noutros ambientes.

O comando recusa um destino existente, a execução em produção e saída redirecionada. Se as credenciais se perderem, preparar outra cópia limpa do projeto para avaliação. O comando não repõe contas nem promove utilizadores. Para voltar ao modo habitual, parar os processos, definir `$env:ACADEMIC_DEMO = '0'` e voltar a arrancar. Os hashes académicos da Etapa 3 permanecem intactos.

### Isolamento, cópia de segurança e compatibilidade

O servidor usa por omissão `server/db/etapa4.sqlite`, criado vazio na primeira execução. A demonstração usa exclusivamente o ficheiro académico separado. O esquema, as sete tabelas, o catálogo de validação e a versão 2 mantêm-se. Os metadados em memória da sessão dispensam uma tabela adicional. O arranque recusa a versão 1 em vez de a migrar. Os comandos `db:init` e `db:seed` da Etapa 3 continuam a apontar para `premodern.sqlite`. Não são necessários para autenticação.

Para verificar uma base antiga, fechar as aplicações que lhe acedem e confirmar que não há ligações abertas. Abrir a origem com `readonly: true` e `fileMustExist: true` no better-sqlite3. Usar `await db.backup(destino)` para um nome novo numa pasta privada fora do Git e fechar a origem. Guardar esta cópia intacta. Duplicá-la para ensaio, confirmar a versão e o catálogo e executar `initialize` só na duplicação. Conferir os registos das sete tabelas, `integrity_check` e `foreign_key_check` antes de considerar qualquer intervenção na origem. A atualização da base original exige autorização adicional.

### Registo de utilização de IA para o relatório

Na Etapa 4, o Codex apoiou a leitura do enunciado, a análise da cópia SQLite, a implementação da API e dos formulários React, os testes de autenticação e autorização, os ensaios no Edge e a documentação. O ensaio do logout motivou o ajuste da navegação após revogação. Para a defesa, identificar também as alterações e verificações realizadas pessoalmente pelo estudante.

## Arquitetura e decisões técnicas

```text
client/
  index.html, vite.config.js, package.json
  public/                 Ilustração decorativa do castelo gerada com IA (OpenAI)
  src/
    main.jsx              Entrada e rotas
    components/           Estrutura comum e estado da API
    pages/                Início e página 404
    hooks/                Ciclo de vida da consulta
    services/             Pedidos HTTP
    styles/               CSS responsivo
    context/              Sessão partilhada pela navegação e páginas de conta
server/
  app.js, server.js       Configuração e arranque
  routes/, controllers/   Caminhos HTTP e respostas
  middleware/             Sessões, permissões, limites e erros em JSON
  services/               Derivação de hashes e validação de dados
  repositories/           Consultas parametrizadas por entidade
  db/                     Ligação, esquema SQL e dados de demonstração
  test/                   Testes da API e do SQLite
docs/                     Modelo relacional e regras de integridade
```

O npm gere os dois workspaces com um único `package-lock.json`. O concurrently inicia os processos em paralelo. O React Router mantém o cabeçalho e o rodapé durante a navegação. O estado da ligação pertence apenas a ApiStatus, pelo que basta um hook com estado local. O serviço usa um caminho relativo, permitindo ao Vite encaminhar pedidos sem abrir CORS entre origens.

`GET /api/health` devolve HTTP 200 e o seguinte JSON quando o processo responde.

```json
{ "status": "ok", "service": "premodern-api" }
```

O cliente valida ambos os campos e mostra uma mensagem de indisponibilidade se o pedido falhar ou exceder cinco segundos. Para repetir a verificação, recarregar a página. O teste pode importar a aplicação sem abrir a porta 3001 porque o arranque está separado da configuração. O Helmet aplica cabeçalhos de segurança. O Express limita o JSON a 16 KiB e devolve erros uniformes com o campo `error`, sem detalhes internos.

## Base de dados local da Etapa 3 (procedimento separado)

**Atenção:** para as Etapas 4 e 5, dispensar os comandos de inicialização e seed abaixo. Executá-los sobre a base de desenvolvimento antiga pode iniciar uma atualização e requer aprovação prévia.

Usar Node.js 26.2.0 x64 no Windows, como na validação. Na raiz de uma cópia nova, executar `npm.cmd ci --ignore-scripts` antes dos comandos seguintes. O driver nativo better-sqlite3 13.2.0 inclui o binário Windows x64 no pacote e carregou SQLite 3.54.1 sem compilação local. Para confirmar a versão do motor após instalar, executar:

```powershell
node -e "const db=require('better-sqlite3')(':memory:'); console.log(db.prepare('SELECT sqlite_version()').get()); db.close()"
npm.cmd run db:init
npm.cmd run db:seed
npm.cmd run test:db
```

- `db:init` abre `server/db/premodern.sqlite`, ignorado pelo Git. Numa base vazia cria o esquema de versão 2 com a identificação PWMP. Numa base original da Etapa 3 (versão 1 sem identificação), só após validar toda a estrutura e a integridade acrescenta o trigger de proteção e grava a identificação e a versão numa única transação. As bases incompatíveis são recusadas. Antes de executar este comando ou o seed sobre uma base antiga, guardar uma cópia de segurança com as ligações fechadas.
- `db:seed` é opcional. Também inicializa o esquema. Só insere a demonstração se não existirem utilizadores nem categorias. Preserva dados existentes e nunca repõe artigos editados. As contas, moradas e compras são fictícias, exclusivamente para fins académicos. Cada conta tem um hash scrypt com sal próprio e um segredo aleatório descartado. Não existem credenciais de acesso para estas contas.
- `test:db` usa ficheiros SQLite isolados na pasta temporária do sistema. `npm.cmd test` inclui também o teste HTTP. Para validar sem atualizar uma base de desenvolvimento antiga, executar apenas os testes e omitir `db:init` e `db:seed`.

### Como ler o modelo

Consultar o [diagrama entidade-relacionamento e as regras de persistência](docs/modelo-relacional.md). Cada produto pertence a uma categoria e a um vendedor. Cada encomenda pertence a um comprador e contém linhas com o vendedor, nome e preço da compra. A tabela intermédia permite encontrar as encomendas de um vendedor mesmo quando há vários vendedores na mesma compra. Avaliações e favoritos associam compradores a produtos.

Os montantes são inteiros em cêntimos para evitar arredondamentos binários. As tabelas `STRICT`, as chaves estrangeiras ativas em cada ligação e as restrições de domínio rejeitam referências ou valores inválidos. Os repositórios recebem a ligação e associam parâmetros a SQL explícito. Os scripts usam transações síncronas para confirmar todas as escritas em conjunto ou reverter o bloco se ocorrer um erro. Esta abordagem simplifica a defesa e é adequada a consultas locais curtas.

### Versões instaladas

| Área | Dependências |
| --- | --- |
| Interface | React e React DOM 19.3.1, React Router 7.18.8 |
| Desenvolvimento | Vite 8.4.6, @vitejs/plugin-react 6.4.0, concurrently 9.2.5 |
| API | Express 5.3.0, Helmet 8.3.1 |
| Persistência | better-sqlite3 13.2.0, SQLite 3.54.1 |
| Análise estática | ESLint 9.39.5, eslint-plugin-react 7.37.5, eslint-plugin-react-hooks 7.1.1, globals 17.15.1 |

O ESLint verifica erros comuns em JavaScript e os plugins analisam JSX e as regras dos hooks. O pacote globals distingue as variáveis disponíveis no navegador e no Node.

Repositório público [MagicShopPT/PW-ProjetoFinal-Premodern](https://github.com/MagicShopPT/PW-ProjetoFinal-Premodern).
