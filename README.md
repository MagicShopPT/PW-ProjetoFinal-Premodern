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

**Etapa 3 preparada para validação local.** O servidor dispõe de esquema SQLite, dados fictícios, repositórios e testes. A página inicial verifica a comunicação com a API e existe uma página 404. O único endpoint continua a ser `GET /api/health`. As operações comerciais e a autenticação ficam para etapas posteriores.

## Executar no Windows

Abrir o PowerShell na raiz do projeto. Ambiente usado para validação: Node.js 26.2.0 e npm 11.13.0.
Na primeira utilização, executar os dois comandos seguintes. Nos arranques seguintes basta o segundo.

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run dev
```

Abrir [a página inicial](http://127.0.0.1:5173/) ou [a API local](http://127.0.0.1:3001/api/health). Usar Ctrl+C para parar os dois processos. Os servidores escutam apenas em 127.0.0.1. Se a porta 5173 estiver ocupada, o Vite assinala o conflito. Para usar a porta 5174, abrir dois terminais na raiz e executar um comando em cada um.

```powershell
npm.cmd run dev -w server
npm.cmd run dev -w client -- --port 5174
```

Com os dois processos ativos, confirmar a resposta direta e a resposta através do proxy no PowerShell.

```powershell
Invoke-RestMethod http://127.0.0.1:3001/api/health
Invoke-RestMethod http://127.0.0.1:5173/api/health
```

Ambos devem apresentar `status` igual a `ok` e `service` igual a `premodern-api`.

O comando `ci --ignore-scripts` usa as versões do ficheiro de bloqueio e omite scripts de instalação. O arranque, o build, os testes e o lint foram verificados assim no Windows. Se o ficheiro de bloqueio mudar, repetir estas verificações, pois uma nova dependência pode exigir um script de instalação.

### Configuração opcional

Os valores predefinidos permitem arrancar sem ficheiro de ambiente. Para personalizar a porta da API, executar uma vez `Copy-Item server/.env.example server/.env` se o destino ainda não existir. Editar `PORT` (por omissão 3001) e reiniciar ambos os processos. O Node lê o ficheiro e o Vite usa a porta no proxy de desenvolvimento. `NODE_ENV=development` mantém HSTS desativado localmente. Reservar `production` para execução com HTTPS. Manter segredos fora das variáveis `VITE_`, acessíveis ao navegador.

### Verificações na raiz

```powershell
npm.cmd test
npm.cmd run lint
npm.cmd run build
npm.cmd audit --audit-level=high
npm.cmd ls --depth=0
```

O teste usa o executor nativo do Node e inicia o Express numa porta local atribuída pelo sistema. O build gera `client/dist/`. O proxy só funciona durante o desenvolvimento. Para servir o build, o alojamento terá de encaminhar `/api` para o Express e as rotas do cliente para `index.html`.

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
    context/              Reservado para estado partilhado
server/
  app.js, server.js       Configuração e arranque
  routes/, controllers/   Caminhos HTTP e respostas
  middleware/             Erros em JSON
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

## Base de dados local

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
