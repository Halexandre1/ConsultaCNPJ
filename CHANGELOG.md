# Novidades

## 2.0.6 · 2026-12-28
- Empresas de Goiânia/GO: novo cartão "Inscrição municipal (Goiânia)" nas consultas oficiais, que abre a consulta do CAE da Prefeitura com o CNPJ já copiado para colar.

## 2.0.5 · 2026-12-12
- Link para o LinkedIn do autor no rodapé.

## 2.0.4 · 2026-12-09
- Copiar CNPJ agora copia só números e letras, sem pontos, barra e hífen, que é o formato aceito pelos sites oficiais. A versão com pontuação continua disponível no botão "com pontos".

## 2.0.3 · 2026-12-09
- Links oficiais: ao clicar, o CNPJ já vai copiado para colar no formulário do site (Ctrl+V). No comprovante da Receita o CNPJ também segue no endereço.

## 2.0.2 · 2026-12-09
- Barra fixa no topo com o nome, o CNPJ e a situação da empresa consultada (aparece ao rolar), com botões "Copiar CNPJ" e "Nova consulta".
- Empresa individual e MEI: no lugar do quadro de sócios vazio, mostra o titular e explica por que a Receita não publica sócios nesses casos.

## 2.0.1 · 2026-12-09
- Rodapé fino e fixo na parte de baixo da tela, com a assinatura HAlexandre e o texto completo (versão mais curta no celular).
- Os arquivos do app agora têm versão no endereço, para o navegador sempre baixar a atualização mais recente.

## 2.0.0 · 2026-12-09

Reformulação completa, com a mesma identidade visual do Editor de PDF PRO (logotipo HAlexandre e paleta preta).

### Novo
- Suporte ao **CNPJ alfanumérico**, com validação do dígito verificador pela regra oficial (módulo 11 com valor ASCII − 48).
- **API reserva**: se a BrasilAPI falhar, a consulta é feita automaticamente na CNPJ.ws.
- **Consulta em lote** com barra de progresso, botão de parar e exportação para o Excel (copiar ou CSV).
- Novos dados: abertura (e há quanto tempo), natureza jurídica, matriz/filial, motivo da situação e inscrição estadual (quando a fonte informa).
- Anexo do Simples por CNAE com explicação do **Fator R** e filtro nas atividades secundárias.
- Links oficiais: comprovante de CNPJ, Consulta Optantes, certidão federal, FGTS (CRF), certidão trabalhista (CNDT) e Sintegra da UF.
- Copiar campo a campo ou todos os dados, link compartilhável (`?cnpj=`), impressão limpa ou PDF com o logotipo.
- Histórico em "chips" com a cor da situação, instalação como aplicativo e tema escuro.

### Corrigido
- O texto do topo copiava a página da Receita ("Cidadão, esta página tem como objetivo permitir a emissão do Comprovante…") e dava a entender que o app era oficial. Agora há um aviso claro de que não é uma página oficial, com link para o comprovante verdadeiro.
- "Fonte oficial (Contabilizei)": a Contabilizei é uma empresa privada, não fonte oficial. Agora aparece como tabela de referência.
- As mensagens "Consultando Receita Federal…" e "Não foi possível conectar à Receita Federal" eram imprecisas, porque a consulta é feita em APIs que usam os dados abertos da Receita. Agora o app mostra a fonte real.
- CNPJs com dígito verificador errado iam para a API. Agora o app avisa antes de consultar.
- Dados vindos da API eram inseridos na página sem tratamento. Agora todo texto é escapado.
- A alíquota aparecia como "15.5%". Agora aparece no formato brasileiro, "15,5%".

### Removido
- Tailwind (CDN de desenvolvimento), Google Fonts e PapaParse. O app não carrega mais nada de terceiros além das próprias consultas de CNPJ.
