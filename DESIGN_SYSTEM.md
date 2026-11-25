# AcheIAki — Design System & Padrões de Interface

Identidade visual oficial da marca **AcheIAki** (*"Tudo perto de você"*), baseada em **Índigo**, **Azul-Marinho** e **Dourado**.

## 1. Paleta de Cores (contraste mínimo 4,5:1)

| Token CSS | Hex | Uso |
|---|---|---|
| `--aki-brand` / `--aki-brand-btn` | `#4F46E5` | Cor principal (botões primários, links, aba ativa, bloco de destaque, pino da logo) |
| `--aki-brand-btn-hover` | `#4338CA` | Hover de botões primários e links sobre fundo claro |
| `--aki-ink` / `--aki-navy` | `#0F172A` | Títulos, texto principal, fundo da tela de entrega |
| `--aki-ink-2` / `--aki-muted` | `#475569` | Textos de apoio e subtítulos |
| `--aki-gold` | `#F59E0B` | Botão **Buscar** (com texto `#0F172A`), estrela da logo e avaliações *(nunca usar como texto em fundo branco)* |
| `--aki-canvas` | `#F8FAFC` | Fundo geral das páginas |
| `--aki-surface` | `#FFFFFF` | Fundo de cartões e modais (`border: 1px solid #E2E8F0`) |
| `--aki-subtle` | `#EEF2FF` | Fundo claro de destaque (pílula de endereço, avisos de instrução) |
| `--aki-border-sec` | `#C7D2FE` | Borda de `2px` dos botões secundários |
| `--aki-warn-bg` | `#FEF3C7` | Avisos de atenção (ex.: Anotar pedido) |
| `--aki-danger-bg` / `--aki-danger` | `#FEE2E2` / `#991B1B` | Ações destrutivas (`Sair da conta`, `Excluir minha conta`) |
| `--aki-success-bg` / `--aki-success` | `#DCFCE7` / `#14532D` | Status `Aberta agora` e confirmações |

## 2. Logo e Marca

- **Ícone oficial**: [acheiaki-logo.svg](file:///e:/Sistema%20de%20cardápio/assets/images/acheiaki-logo.svg) (pin índigo `#4F46E5`, casinha branca, estrela dourada `#F59E0B`).
- **Wordmark**: `Ache` (`#0F172A`) + `IA` (`#4F46E5`, ou `#F59E0B` sobre fundo índigo) + `ki` (`#0F172A`).
- **Frase da marca**: *"Tudo perto de você"*.

## 3. Tipografia (`Inter` 400, 600, 700, 800)

- **Título da página**: 32–46 px, peso `800`.
- **Título de seção**: 22–26 px, peso `800`.
- **Texto padrão**: 16–17 px.
- **Texto de apoio**: mínimo **14 px** (`0.875rem`).

## 4. Componentes

- **Botão principal**: fundo `#4F46E5`, texto `#FFFFFF`, peso `700`, `min-height: 48px`, `border-radius: 14px`.
- **Botão secundário**: fundo `#FFFFFF`, borda `2px solid #C7D2FE`, texto `#0F172A`, `min-height: 48px`, `border-radius: 14px`.
- **Campo de texto**: `min-height: 48px`, borda `#CBD5E1`, `border-radius: 12px`, `<label>` sempre acima do campo.
- **Cartões**: fundo `#FFFFFF`, `border: 1px solid #E2E8F0`, `border-radius: 20px`, `padding: 22px–24px`.
- **Estados vazios**: borda `2px dashed #CBD5E1`, `border-radius: 20px`, título claro, uma frase e ação sugerida (`Ver lojas perto de mim`).
- **Alvos de toque**: mínimo `44px` de altura em todo elemento clicável.
