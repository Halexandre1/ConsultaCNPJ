<div align="center">

<img src="assets/img/icon-512.png" width="96" alt="Logotipo HAlexandre">

# Consulta CNPJ

**Dados da empresa, sócios, Simples Nacional e anexo do CNAE em segundos. Consulta individual ou em lote.**

[**Abrir o aplicativo**](https://halexandre1.github.io/ConsultaCNPJ/) · [Recursos](#recursos) · [De onde vêm os dados](#de-onde-vêm-os-dados) · [Novidades](CHANGELOG.md)

![Versão](https://img.shields.io/badge/versão-2.0.3-0a0a0a) ![CNPJ alfanumérico](https://img.shields.io/badge/CNPJ%20alfanumérico-suportado-10b981) ![PWA](https://img.shields.io/badge/PWA-instalável-0ea5e9)

<img src="docs/resultado.png" alt="Resultado de uma consulta de CNPJ" width="860">

<sub>Imagem com dados fictícios.</sub>

</div>

---

## Recursos

- **CNPJ numérico e alfanumérico**: aceita o novo formato com letras, em vigor desde julho de 2026, e valida o dígito verificador enquanto você digita.
- **Cadastro completo**: situação cadastral e há quanto tempo, abertura, natureza jurídica, porte, capital social, matriz ou filial, endereço com link para o mapa, telefones, e-mail e quadro de sócios.
- **Simples Nacional e MEI**: opção e datas de entrada e saída.
- **Anexo de cada CNAE**: anexo do Simples e alíquota inicial de cada atividade, explicando o **Fator R** (Anexo III com folha ≥ 28% da receita, senão Anexo V).
- **Inscrição estadual**: aparece quando a fonte informa. Também há link direto para o Sintegra da UF.
- **Atalhos para consultas oficiais**: comprovante de CNPJ, Consulta Optantes do Simples, certidão federal, regularidade do FGTS e certidão trabalhista.
- **Consulta em lote**: cole vários CNPJs em qualquer formato e exporte a tabela para o Excel (copiar e colar ou CSV).
- **Ações rápidas**: copiar cada campo ou todos os dados de uma vez, imprimir ou salvar em PDF e copiar o link da consulta para enviar à equipe.
- **Histórico** das últimas consultas, tema claro/escuro e instalação como aplicativo.

<table>
<tr>
<td><img src="docs/consulta-em-lote.png" alt="Consulta em lote"></td>
<td><img src="docs/tema-escuro.png" alt="Tema escuro"></td>
</tr>
<tr>
<td align="center"><sub>Consulta em lote com exportação para o Excel</sub></td>
<td align="center"><sub>Tema escuro</sub></td>
</tr>
</table>

## De onde vêm os dados

| Informação | Fonte |
|---|---|
| Cadastro, sócios, Simples e MEI | [BrasilAPI](https://brasilapi.com.br). Se ela falhar, a [CNPJ.ws](https://www.cnpj.ws) (API pública) é usada como reserva. As duas usam os dados abertos da Receita Federal. |
| CNPJ com letras | CNPJ.ws primeiro, porque ela já aceita o formato. A BrasilAPI fica como reserva. |
| Anexo e alíquota inicial do CNAE | `Base_CNAE.csv`, uma tabela de referência montada a partir da lista publicada pela [Contabilizei](https://www.contabilizei.com.br/contabilidade-online/cnae/), atualizada em 14/08/2026 |

- Os dados públicos podem ter **alguns dias de atraso** em relação à Receita Federal.
- Esta **não é uma página oficial**. Para documentos com validade, use o [Comprovante de Inscrição e de Situação Cadastral](https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/cnpjreva_Solicitacao.asp) da Receita Federal. O próprio app traz o link.
- A CNPJ.ws pública aceita poucas consultas por minuto. Na consulta em lote, o app faz uma consulta de cada vez e espera automaticamente quando o limite é atingido.

## Atalhos

| Atalho | Ação |
|---|---|
| `/` | Ir para o campo de busca |
| `Enter` | Consultar |
| Colar vários CNPJs no campo | Abre a consulta em lote já preenchida |
| `?cnpj=00000000000191` no endereço | Abre a consulta direto, útil para mandar link para a equipe |

## Estrutura

```
index.html              Página do aplicativo (com o sprite de ícones embutido)
assets/css/app.css      Estilos (claro/escuro, responsivo, impressão)
assets/js/app.js        Validação, APIs, CNAE, lote, histórico
assets/img/             Logotipo HAlexandre e ícones do app
Base_CNAE.csv           Tabela de referência de CNAEs do Simples (mantida no mesmo lugar por compatibilidade)
manifest.webmanifest    Instalação como aplicativo
sw.js                   Cache dos arquivos do app (não guarda consultas)
tools/build-icons.py    Gera o sprite de ícones a partir do Font Awesome Free
```

Para rodar no computador: `python -m http.server 8000` na pasta do projeto e abra `http://localhost:8000`.

## Créditos

Desenvolvido por **HAlexandre**. Dados: [BrasilAPI](https://brasilapi.com.br) e [CNPJ.ws](https://www.cnpj.ws). Ícones: [Font Awesome Free](https://fontawesome.com) (CC BY 4.0).
