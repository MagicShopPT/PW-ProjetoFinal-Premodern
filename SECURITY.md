# Segurança e confidencialidade

O repositório é público. Manter as configurações privadas e os ficheiros reais de ambiente fora do controlo de versões.

- Nunca guardar segredos no código, na documentação ou nos exemplos. Nunca publicar credenciais reais, tokens, palavras-passe ou chaves privadas.
- Excluir dados pessoais de clientes, bases de dados reais, cópias de segurança, logs e ficheiros temporários. Usar apenas dados de demonstração fictícios e identificá-los como tal.
- Antes de cada commit, verificar os ficheiros novos e ignorados com `git status --short --ignored` e rever o conteúdo preparado com `git diff --cached`. Inspecionar também os ficheiros binários.
- Antes de cada push, rever os commits a publicar e os respetivos ficheiros. Confirmar o destino e a autorização do utilizador.
- Se houver exposição de um segredo, suspender a publicação, avisar o responsável em privado e revogar ou substituir a credencial afetada. Omitir valores sensíveis de relatórios públicos.
