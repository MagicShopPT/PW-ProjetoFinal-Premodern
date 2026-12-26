# Modelo relacional da Etapa 3

O diagrama representa as chaves, os campos de negócio e as cardinalidades. O [esquema executável](../server/db/schema.sql) inclui também as datas UTC, os índices e os triggers.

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

    users {
        INTEGER id PK
        TEXT first_name
        TEXT last_name
        TEXT email UK
        TEXT password_hash
        TEXT role
    }
    categories {
        INTEGER id PK
        TEXT name UK
        TEXT slug UK
    }
    products {
        INTEGER id PK
        INTEGER seller_id FK
        INTEGER category_id FK
        TEXT name
        TEXT description
        INTEGER price_cents
        INTEGER stock
        TEXT image_path
        INTEGER is_active
    }
    orders {
        INTEGER id PK
        INTEGER buyer_id FK
        TEXT status
        TEXT shipping_address
        INTEGER total_cents
    }
    order_items {
        INTEGER id PK
        INTEGER order_id FK
        INTEGER product_id FK
        INTEGER seller_id FK
        TEXT product_name
        INTEGER quantity
        INTEGER unit_price_cents
        INTEGER subtotal_cents
    }
    reviews {
        INTEGER id PK
        INTEGER user_id FK
        INTEGER product_id FK
        INTEGER rating
        TEXT comment
    }
    favorites {
        INTEGER user_id PK, FK
        INTEGER product_id PK, FK
    }
```

## Decisões de integridade

- **Perfis.** A criação de compradores usa uma lista explícita de campos e o valor por omissão `buyer`. O repositório ignora um eventual `role` fornecido pelo cliente. O perfil é imutável por UPDATE. Apenas o script académico insere vendedores nesta etapa. No futuro, o provisionamento de vendedores deverá ser uma operação administrativa restrita e auditada, com autorização verificada no servidor. Nunca aceitar o perfil ou a identidade autenticada diretamente do corpo HTTP.
- **Catálogo.** Preços e stock são inteiros não negativos. Zero unidades significa esgotado. Desativar com `is_active = 0` retira o artigo das consultas públicas por categoria e mantém o histórico. O vendedor permanece associado. A chave estrangeira impede apagar produtos encomendados. Se forem necessárias variantes, uma tabela futura poderá discriminar tamanho, cor, preço e stock por produto.
- **Encomendas.** A morada é uma cópia textual não vazia, que poderá reunir rua, código postal, localidade e país em várias linhas. Alterações posteriores ao perfil não reescrevem o destino. Os estados possíveis são `pending`, `processing`, `shipped`, `delivered` e `cancelled`. O esquema valida o domínio. As transições ficam para uma etapa posterior.
- **Linhas.** Na inserção, o vendedor, o nome e o preço têm de corresponder ao produto. O subtotal é gerado pelo SQLite a partir da quantidade positiva e do preço unitário. A linha fica protegida contra edições. O total guardado pertence à encomenda completa. O seed usa totais conhecidos, conferidos pelos testes. No futuro, o servidor terá de calcular o total e validar o stock dentro da mesma transação. As consultas de vendedores devolvem identificadores e estados sem expor moradas ou totais de terceiros.
- **Avaliações e favoritos.** Cada comprador pode avaliar cada artigo uma vez, de 1 a 5, com comentário opcional. A restrição UNIQUE sobre o par impede duplicações. O favorito usa o próprio par como chave primária. A remoção de um produto sem histórico elimina as associações dependentes por CASCADE.
- **Datas.** CURRENT_TIMESTAMP define os instantes iniciais em UTC. Nas futuras operações de edição, o SQL de atualização deverá também definir `updated_at`.

## Acesso e falhas

Cada ligação ativa e confirma `foreign_keys`. As instruções preparadas usam marcadores `?` para os valores. A aplicação executa apenas SQL estático no esquema. Os repositórios propagam erros SQLite para que uma exceção saia da transação e anule todas as escritas. Os scripts fecham a ligação mesmo em caso de falha e devolvem um código de saída não nulo. Não devolver mensagens internas SQLite em futuras respostas HTTP.

Uma transação imediata reserva o acesso de escrita antes de verificar se há dados. Isto evita que duas execuções concorrentes decidam inserir os mesmos exemplos. Os testes simulam uma segunda escrita inválida e confirmam que a primeira desaparece após o rollback.

## Identificação da base de dados

O inicializador compara o catálogo de `main.sqlite_schema` com uma referência criada em memória a partir de `schema.sql`. Compara tipo, nome, tabela associada e definição SQL de cada objeto, incluindo índices, restrições, colunas geradas e triggers. Só normaliza terminações de linha CRLF. O identificador é uma marca de compatibilidade. Não autentica a origem do ficheiro.

| application_id | user_version | Estrutura admitida e operação |
| --- | --- | --- |
| 0 | 0 | Catálogo vazio. Criar as sete tabelas, índices e triggers e identificar a base. |
| 0 | 1 | Catálogo original da Etapa 3, exatamente igual ao atual exceto pela ausência de `prevent_item_delete`. Adicionar esse trigger e atualizar os dois campos do cabeçalho. |
| `0x50574D50` (PWMP) | 2 | Catálogo atual completo. Validar e reabrir sem reescrever o esquema. |

Qualquer outra combinação ou divergência interrompe a operação. Uma vista adicional, um índice em falta ou um trigger homónimo com corpo diferente impedem a identificação. Uma definição SQL equivalente mas escrita de outra forma também pode ser recusada. Não se tenta reconstruir tabelas ou eliminar dados para fazer coincidir a estrutura.

A comparação e a identificação decorrem numa transação imediata. Em bases existentes, `integrity_check` deve devolver `ok` e `foreign_key_check` deve devolver zero linhas antes de escrever. A estrutura final e a integridade são verificadas antes de gravar a marca e a versão. Uma exceção reverte também as alterações do cabeçalho. O seed chama o mesmo inicializador dentro da sua transação.

## Histórico protegido na Etapa 3

O trigger `fixed_item` rejeita UPDATE e `prevent_item_delete` rejeita DELETE em `order_items`. As ligações do projeto ativam `recursive_triggers` para cobrir a eliminação implícita de `INSERT OR REPLACE`. A inserção de novas linhas continua permitida dentro de uma transação. Um erro com RAISE(ABORT) interrompe a instrução. A exceção deve sair da função transacional para reverter também as escritas anteriores.

Alterar o catálogo ou desativar o produto mantém o nome, o vendedor, o preço unitário e a quantidade da compra. A eliminação da encomenda, do produto ou do vendedor referenciado é restringida por RESTRICT. O comprador da encomenda e a categoria de um produto também têm referências protegidas. CASCADE aplica-se às avaliações e favoritos dependentes quando a eliminação do utilizador ou produto é permitida. Se uma referência histórica impedir a eliminação, a instrução inteira falha, preservando as associações.

## Política para o futuro checkout

Estas regras ficam a cargo do futuro serviço. O esquema atual permite preparar o cabeçalho e inserir as linhas na mesma transação. Ainda não define uma operação de confirmação nem fecha a encomenda contra novas linhas.

1. Obter o comprador autenticado no servidor e validar quantidades positivas. Ler preços e vendedores na base. Calcular sempre os totais no servidor em cêntimos, sem aceitar preços ou totais fornecidos pelo navegador.
2. Na mesma transação imediata, criar a encomenda, inserir as linhas e descontar o stock de cada produto ativo apenas se houver unidades suficientes. Cada desconto deve afetar exatamente uma linha.
3. Antes de confirmar, exigir pelo menos uma linha e verificar o total contra a soma dos subtotais. Qualquer falha, incluindo falta de stock, deve provocar rollback integral da encomenda, das linhas e de todos os descontos.
4. Após a confirmação, impedir a substituição do comprador, a adição de linhas e alterações arbitrárias do total. O esquema já protege as linhas registadas. A proteção do cabeçalho e do momento de fecho depende das regras futuras de autorização e transição de estados.

## Contas académicas e preparação futura

Os hashes e as contas fictícias atuais servem para relacionar os dados de exemplo. Na Etapa 4 será necessário documentar um comando administrativo local reproduzível, limitado a uma base académica identificada. Deverá verificar os perfis e identificadores fictícios, recusar produção e gerar um segredo exclusivo por conta, apresentado uma única vez ao avaliador em privado. Guardar apenas hashes com sais individuais. Repetir a preparação deve conservar os identificadores e hashes, salvo rotação explícita. Excluir credenciais do Git, de argumentos de comandos, de logs e de documentação pública.

## Índices e consultas

| Índice | Consulta apoiada |
| --- | --- |
| products_category | Categoria e visibilidade, com ordenação por preço |
| products_seller | Artigos de cada vendedor |
| orders_buyer | Histórico por comprador e data |
| items_order | Linhas de uma encomenda |
| items_product | Referências históricas de um produto |
| items_seller | Encomendas distintas por vendedor |
| reviews_product | Comentários recentes por artigo |
| favorites_product | Referências inversas dos favoritos |

As chaves únicas já indexam o email, o nome e o slug da categoria e os pares de utilizador e produto. A consulta por vendedor usa DISTINCT para evitar repetir uma encomenda que inclua várias linhas desse vendedor.
