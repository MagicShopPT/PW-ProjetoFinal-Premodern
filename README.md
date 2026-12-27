# Premodern Portugal — Loja Online

**PW-ProjetoFinal-Premodern** é o projeto final de Programação Web do 2.º ano da Licenciatura em Informática do ISMT, ano letivo 2026/2027.

Loja académica de artigos de jogo. Cada vendedor gere o seu catálogo e as suas vendas. O comprador pode juntar artigos de várias lojas numa encomenda simulada. Não há pagamentos reais.

## Demonstração no Windows

Abrir o PowerShell na pasta onde pretende criar a cópia do projeto. Ambiente usado para validação: Node.js 26.2.0 e npm 11.13.0. Usar uma cópia limpa em Windows x64, com terminal interativo privado, acesso ao registo npm e as portas 5173 e 3001 livres. Não copiar dependências, uploads, bases ou ficheiros de ambiente de outra instalação.

### 1. Clonar, instalar e verificar os binários

```powershell
git clone https://github.com/MagicShopPT/PW-ProjetoFinal-Premodern.git
Set-Location -LiteralPath '.\PW-ProjetoFinal-Premodern'
npm.cmd ci --ignore-scripts
node -e "const db=require('better-sqlite3')(':memory:');db.exec('CREATE TABLE demo (name TEXT)');db.prepare('INSERT INTO demo VALUES (?)').run('Teste');console.log(db.prepare('SELECT name FROM demo').pluck().get());db.close()"
node -e "const sharp=require('sharp');console.log(sharp.versions.sharp);sharp({create:{width:12,height:8,channels:3,background:'orange'}}).jpeg().toBuffer().then(b=>sharp(b).webp().toBuffer()).then(b=>sharp(b).metadata()).then(m=>console.log(m.format,m.width,m.height))"
```

Esperar `Teste`, a versão de sharp e `webp 12 8`. Manter as dependências opcionais de plataforma. A cache normal do npm pode ser usada.

No mesmo ambiente, **`npm.cmd ci` sem opções falhou**. O npm tentou executar `node-gyp rebuild` para `better-sqlite3@13.2.0` e terminou com código 1 porque não encontrou uma instalação compatível do Visual Studio com as ferramentas C++. O projeto já utilizava este driver antes da Etapa 7.

Tanto `better-sqlite3` como `sharp@0.35.6` utilizam código nativo. A instalação isolada com scripts desativados funcionou com os binários distribuídos para este ambiente pelo npm, sem reutilizar a pasta `node_modules` original nem copiar binários manualmente. A disponibilidade destes binários varia com o sistema operativo, arquitetura e versão do Node. Noutro ambiente pode ser necessário compilar com uma cadeia C++ compatível. Repetir a validação se o ambiente ou o lockfile mudar.

### 2. Criar uma única vez a base de demonstração

```powershell
$env:ACADEMIC_DEMO = '1'
npm.cmd run demo -w server
```

O comando cria exclusivamente `server/db/academica.sqlite`, inicializa o esquema e executa o seed. Recusa um ficheiro existente, produção ou saída redirecionada. O catálogo já está incluído. Evitar os comandos históricos `db:init` e `db:seed`, que apontam para outra base.

**Credenciais de teste.** Para o docente testar os dois perfis, manter este terminal aberto e usar o endereço e a palavra-passe da mesma linha na página **Entrar**. O terminal apresenta uma única vez a palavra-passe aleatória de cada endereço. Guardá-las em privado, sem redirecionar a saída, publicar capturas ou reutilizar credenciais. Todos os dados são fictícios. Se perder as palavras-passe, preparar outra cópia limpa. Uma segunda execução preserva os dados anteriores.

| Perfil | Contas | O que experimentar |
|---|---|---|
| Comprador | comprador1@example.invalid, comprador2@example.invalid | Favoritos, avaliações e histórico |
| Vendedor | vendedor1@example.invalid, vendedor2@example.invalid | Produtos, imagens e vendas próprias |

### 3. Arrancar em cada sessão do PowerShell

```powershell
$env:ACADEMIC_DEMO = '1'
$env:SESSION_SECRET = node -p "require('node:crypto').randomBytes(32).toString('hex')"
npm.cmd run dev
```

Abrir [a loja](http://127.0.0.1:5173/) e verificar [a API Express](http://127.0.0.1:3001/api/health) e [o proxy do Vite](http://127.0.0.1:5173/api/health). Ambos os pedidos de saúde devem indicar `ok`. Usar Ctrl+C para parar. Os processos escutam localmente.

`SESSION_SECRET` é obrigatório. Gerar 32 bytes aleatórios conforme indicado acima no PowerShell que inicia a API. Em alternativa, copiar `server/.env.example` para `server/.env` apenas se ainda não existir e preencher localmente. O valor deve ser privado, único por ambiente e ficar fora de Git e do prefixo `VITE_`. Para retirar a variável da sessão do PowerShell depois de parar o servidor, usar `Remove-Item Env:SESSION_SECRET`.

`PORT` define a porta do Express (3001). O Vite lê essa porta para o proxy. `APP_ORIGIN` deve coincidir com a origem aberta no navegador, incluindo esquema, endereço e porta, sem barra final. Para desenvolvimento usar `http://127.0.0.1:5173`. Se usar a porta 5174, definir a origem alternativa no terminal da API antes do arranque. Em produção usar `NODE_ENV=production` e uma origem HTTPS explícita, com o proxy HTTPS a encaminhar a API na mesma origem. `ACADEMIC_DEMO=0` seleciona a base local.

### 4. Experimentar a loja

1. Pesquisar no catálogo, ordenar por preço e abrir um produto. Há seis categorias, nove artigos públicos (um esgotado) e um inativo na gestão do vendedor.
2. Entrar como comprador 1. Consultar a compra entregue e editar a avaliação. Marcar um favorito, adicionar os produtos 1 e 2 ao carrinho, ajustar a quantidade, recarregar e confirmar a compra com uma morada fictícia. Conferir o total no histórico.
3. Noutro perfil do navegador, entrar como vendedor 1. Criar e editar um produto com imagem. Nas vendas, comparar a encomenda 4, partilhada e só de leitura, com a 3, que admite cancelamento e reposição de stock. O vendedor 2 pode avançar a encomenda 2.
4. Para repetir com os dados iniciais usar outra cópia limpa. Para retomar os dados atuais repetir apenas o passo 3.

**Diagnóstico.** Se faltar uma tabela ou o catálogo aparecer vazio, confirmar a pasta e a variável de demonstração no terminal da API. Se o login falhar, conferir a origem exata, cookies, credenciais da mesma cópia e eventuais limites de tentativas. Se faltar um binário, confirmar arquitetura, versões, dependências opcionais e os dois ensaios do passo 1. A instalação foi validada apenas neste ambiente.

### Verificações na raiz

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
npm.cmd audit --audit-level=high
npm.cmd ls --depth=0
```

O teste usa o executor nativo do Node e inicia o Express numa porta local atribuída pelo sistema. O build gera `client/dist/`. O proxy só funciona durante o desenvolvimento. Para servir o build, o alojamento terá de encaminhar `/api` para o Express e as rotas do cliente para `index.html`.

## Funcionalidades e arquitetura

- **RF1–RF4** Registo de comprador, autenticação dos dois perfis, autorização por proprietário e edição da conta. Os vendedores são provisionados fora do registo público.
- **RF5–RF7** Gestão de artigos, pesquisa, categoria, preço/data, paginação e detalhe com vendedor.
- **RF8–RF10** Carrinho por sessão, checkout transacional e históricos por perfil. O servidor calcula cêntimos e valida stock. Guarda os dados das linhas no momento da compra.
- **Avançadas** Avaliações com média, favoritos persistentes, estados por vendedor, imagens e testes automatizados.

React e Vite usam React Router para manter filtros no URL. Context partilha sessão e carrinho. Estado local controla os campos para poder validar e apresentar erros junto do formulário. O navegador gere a seleção de ficheiros. Os serviços concentram os pedidos HTTP. Express separa middleware, operações de negócio e repositórios com SQL explícito. better-sqlite3 permite transações síncronas locais. Consultar o [diagrama ER](docs/modelo-relacional.md).

As palavras-passe usam scrypt com salt. Uma sessão dura uma hora em memória (máximo de 1 000), com cookie HttpOnly, SameSite Strict e Secure em produção. O logout, a expiração ou o reinício invalidam a sessão e o carrinho. A proteção contra repetição usa a versão do carrinho na sessão. As escritas exigem origem autorizada e cabeçalho próprio. Helmet aplica cabeçalhos de segurança.

O sharp descodifica a imagem e produz WebP sem metadados. Uma imagem estática JPEG, PNG ou WebP por artigo, até 5 MB, 4096 px por lado e 12 megapíxeis. Os ficheiros em `server/uploads/` dependem do armazenamento local. Usar imagens fictícias ou autorizadas.

### Modelo relacional

```mermaid
erDiagram
    users ||--o{ products : vende
    categories ||--o{ products : classifica
    users ||--o{ orders : encomenda
    orders ||--o{ order_items : inclui
    products ||--o{ order_items : origina
    users ||--o{ order_items : fornece
    users ||--o{ reviews : escreve
    products ||--o{ reviews : recebe
    users ||--o{ favorites : guarda
    products ||--o{ favorites : integra
```

## API REST

Prefixo comum `/api`. Cada método aplica-se apenas aos caminhos da sua linha.

| Método | Caminhos |
|---|---|
| GET | /health, /auth/me, /users/me |
| POST | /auth/register, /auth/login, /auth/logout |
| PATCH | /users/me |
| GET | /categories, /products, /products/:id, /seller/products, /seller/products/:id |
| POST | /products, /seller/products/with-image |
| PATCH, DELETE | /products/:id |
| GET, PUT | /seller/products/:id/image |
| GET | /product-images/:name |
| GET | /favorites |
| PUT, DELETE | /favorites/:id |
| GET | /products/:id/reviews |
| GET, PUT, DELETE | /products/:id/reviews/me |
| GET, DELETE | /cart |
| PUT, DELETE | /cart/:id |
| GET, POST | /orders |
| GET | /orders/:id, /seller/orders, /seller/orders/:id |
| PATCH | /seller/orders/:id/status |

Consultar os [contratos, decisões e limitações](docs/guia-tecnico.md) e a [matriz de validação](docs/validacao-etapa-8.md).
