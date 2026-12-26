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

**Etapa 2 preparada para validação.** A página inicial da loja académica verifica a ligação à API. Existe uma página 404 para endereços desconhecidos. SQLite e as funcionalidades comerciais ficam para etapas posteriores, sujeitas a aprovação.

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
  repositories/, db/      Pastas reservadas para persistência
  test/                   Teste da API
docs/                     Documentação futura
```

O npm gere os dois workspaces com um único `package-lock.json`. O concurrently inicia os processos em paralelo. O React Router mantém o cabeçalho e o rodapé durante a navegação. O estado da ligação pertence apenas a ApiStatus, pelo que basta um hook com estado local. O serviço usa um caminho relativo, permitindo ao Vite encaminhar pedidos sem abrir CORS entre origens.

`GET /api/health` devolve HTTP 200 e o seguinte JSON quando o processo responde.

```json
{ "status": "ok", "service": "premodern-api" }
```

O cliente valida ambos os campos e mostra uma mensagem de indisponibilidade se o pedido falhar ou exceder cinco segundos. Para repetir a verificação, recarregar a página. O teste pode importar a aplicação sem abrir a porta 3001 porque o arranque está separado da configuração. O Helmet aplica cabeçalhos de segurança. O Express limita o JSON a 16 KiB e devolve erros uniformes com o campo `error`, sem detalhes internos.

### Versões instaladas

| Área | Dependências |
| --- | --- |
| Interface | React e React DOM 19.3.1, React Router 7.18.8 |
| Desenvolvimento | Vite 8.4.6, @vitejs/plugin-react 6.4.0, concurrently 9.2.5 |
| API | Express 5.3.0, Helmet 8.3.1 |
| Análise estática | ESLint 9.39.5, eslint-plugin-react 7.37.5, eslint-plugin-react-hooks 7.1.1, globals 17.15.1 |

O ESLint verifica erros comuns em JavaScript e os plugins analisam JSX e as regras dos hooks. O pacote globals distingue as variáveis disponíveis no navegador e no Node.

Repositório público [MagicShopPT/PW-ProjetoFinal-Premodern](https://github.com/MagicShopPT/PW-ProjetoFinal-Premodern).
