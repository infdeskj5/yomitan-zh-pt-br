# yomitan-zh-pt-br

Dicionário **chinês → português** para o [Yomitan](https://yomitan.wiki/) e aplicativos compatíveis, com cerca de 125 mil verbetes.

É uma conversão **não oficial** do banco de dados da extensão [Dicionário Chinês Português — Chinês Já](https://chromewebstore.google.com/detail/ghljppnojepokddjgfiofodongcboijm), criada pelo [Chinês Já](https://www.chinesja.com.br/p/tradutor-chines-portugues-dicionario.html). Este projeto não tem vínculo com o Chinês Já nem é endossado por ele.

*English: an unofficial Chinese → Brazilian Portuguese dictionary for Yomitan, converted automatically from the Chinês Já browser extension.*

## Instalação

1. Baixe [yomitan-zh-pt-br.zip](https://github.com/infdeskj5/yomitan-zh-pt-br/releases/latest/download/yomitan-zh-pt-br.zip). Não descompacte.
2. No Yomitan, abra **Configurações → Dicionários → Configurar dicionários instalados → Importar** e escolha o arquivo.

Para atualizar, use **Verificar atualizações** na mesma tela.

> Grande parte das definições foi traduzida do inglês por IA, sem revisão humana integral. Pode haver erros.

## Corrigir erros

As correções ficam em [`corrections.json`](corrections.json) e são aplicadas a cada conversão. Cada correção é um bloco entre `{ }`:

```json
{
  "$schema": "./corrections.schema.json",
  "corrections": [
    {
      "action": "remove",
      "word": "阿根廷",
      "wrong": "Japão",
      "note": "阿根廷 é Argentina, não Japão."
    },
    {
      "action": "replace",
      "word": "例子",
      "wrong": "definição errada",
      "right": "definição certa"
    }
  ]
}
```

| Campo | Uso |
| --- | --- |
| `action` | `"remove"` apaga a definição; `"replace"` troca por `right` |
| `word` | A palavra em chinês, simplificada ou tradicional |
| `wrong` | A definição errada: o item **inteiro** da lista, igual ao que aparece no dicionário |
| `right` | A definição correta (somente com `replace`) |
| `pinyin` | Opcional: aplica a correção a uma só leitura, por exemplo `"xíng"` |
| `note` | Opcional: comentário livre |

Regras do JSON:

- Textos sempre entre aspas duplas: `"assim"`.
- Vírgula **entre** os blocos e entre os campos, mas **não** depois do último.
- Para usar aspas dentro de um texto, escreva `\"`.

Se a única definição de um verbete for removida, o verbete inteiro sai. Se uma correção não encontrar mais o erro, ela é ignorada e gera um aviso no log.

## Como funciona

Todos os dias, o [GitHub Actions](.github/workflows/release.yml) consulta a versão da extensão na Chrome Web Store. Uma nova release é publicada quando a extensão, o `corrections.json` ou o código mudam. Se algo estiver fora do esperado (formato, licença ou queda no número de verbetes), a execução falha e nada é publicado.

Para converter no seu computador, com Node.js 22 ou mais recente:

```sh
npm ci
npm run check   # confere só o corrections.json
npm run build   # gera o dicionário em build/
```

## Licenças e créditos

**Dados do dicionário (releases): [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)**

- [Chinês Já](https://www.chinesja.com.br/p/tradutor-chines-portugues-dicionario.html): base, curadoria e adaptação para o português.
- [CC-CEDICT](https://cc-cedict.org/) e colaboradores, distribuído por [MDBG](https://www.mdbg.net/chinese/dictionary?page=cc-cedict). CEDICT original © 1997, 1998 Paul Andrew Denisowski.
- Colaboradores do [Wiktionary](https://www.wiktionary.org/), via [DBnary](https://kaiko.getalp.org/about-dbnary/), [WikDict](https://www.wikdict.com/page/about) (Karl Bartel) e FreeDict.

Modificações feitas aqui: conversão para o formato Yomitan, pinyin numerado convertido em acentos, links entre palavras e as correções de `corrections.json`. Cada release inclui o arquivo de licença original (`LICENSE-DATA.md`). A marca e o logotipo Chinês Já não fazem parte da licença e não são distribuídos aqui.

**Código deste repositório: [MIT](LICENSE)**

Inspirado em [cc-cedict-yomitan](https://github.com/MarvNC/cc-cedict-yomitan) e feito com [yomichan-dict-builder](https://github.com/MarvNC/yomichan-dict-builder), ambos de MarvNC.
