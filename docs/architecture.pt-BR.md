# Arquitetura

Status: corresponde ao código na v0.40 (com os experimentos). Decisões: [adr/](adr/). English: [architecture.md](architecture.md).

## O formato em uma figura

```mermaid
flowchart LR
  subgraph Build
    TI[(TracingInsights<br/>JSON no GitHub)] -->|fetch + .cache/| P[src/pipeline<br/>client · adapters · CLI]
    EX[(PDFs da Chronon · API do OSM<br/>Copernicus DEM na AWS)] -->|fetch + .cache/| P
    P -->|RaceSession, LapTrace| A[src/application<br/>buildDebrief · buildTrackPage]
    A --> C[src/core<br/>corrida · pista · física]
    A -->|JSON Debrief / TrackPage| D[(data/)]
    D -->|content collections| W[src/pages + components<br/>Astro SSG]
    C --> W
    I18N[src/i18n] --> W
  end
  W -->|HTML + ilhas pequenas| B[Navegador]
  W -->|/data/telemetry/*.json| B
  C -.->|física, duelo, E se…| B
```

Duas metades, ligadas por arquivos:

1. **`npm run data`** (Node) lê os dados públicos, roda o domínio e grava um JSON por corrida e por
   pista em `data/`. Lento, depende de rede, roda depois de cada GP.
   Também gera os experimentos: debriefs da Stock Car a partir dos PDFs de cronometragem da Chronon
   (`buildTimingDebrief`, `series: 'stock-car'`, bloco `timingOnly`) e o relevo de Curvelo a partir do
   OSM e do Copernicus (`buildReliefPage`). Esses arquivos também vão para `.cache/`; ver
   [data-pipeline.md](data-pipeline.md).
2. **`npm run build`** (Astro) lê `data/` via content collections e gera todas as páginas nos dois
   idiomas como HTML estático. Rápido, sem rede, determinístico.

O navegador recebe HTML primeiro. Só as partes interativas (seletores de piloto, duelo, "E se…",
relevo 3D, lições, desafio, exportação) hidratam como ilhas React, e elas chamam as mesmas funções de
`core` que o pipeline e os testes usam: cada regra tem uma única implementação.

## Camadas

| Camada | Pasta | Responsabilidade | Depende de |
| --- | --- | --- | --- |
| Domínio | `src/core/race`, `src/core/track` | Classificação, fases, janelas de troca, stints, paradas e duelos, telemetria, insights (fatos), duelo, "E se…"; perfil de altitude, física de frenagem, leitura das zonas, julgamento do desafio | nada |
| Aplicação | `src/application` | Casos de uso com portas e relógio injetado (`buildDebrief`, `buildTrackPage`, `buildTimingDebrief`, `buildReliefPage`); contratos dos datasets e versões de schema | core |
| Infraestrutura | `src/pipeline` | Cliente HTTP + cache, parsing colunar, adapters (JSON do TracingInsights, PDF da Chronon com `pdfjs-dist`, XML do OSM, GeoTIFF com `geotiff`), CLI com concorrência limitada, fallback para o classificatório, relatório | core, aplicação, Node |
| Apresentação | `src/pages`, `src/components`, `src/islands`, `src/layouts`, `src/lib`, `src/i18n`, `src/content` | Rotas, view models, gráficos, ilhas, textos | core, tipos da aplicação |

`tests/unit/architecture.test.ts` lê todos os imports e falha se uma camada sair da sua coluna.

## Princípios

- **O core decide o quê; o i18n decide como dizer.** Nada de texto para o usuário no domínio.
- **Determinismo:** relógio injetado; mesma entrada → dataset idêntico byte a byte (teste com o GP de São Paulo).
- **Problema de dado vira dado:** volta faltando = `TelemetryGap` com código de motivo; corrida que
  falha = `data/report.json` + saída com erro. Erro de programação nunca é tratado como problema de dado.
- **Gráfico é componente React SVG:** renderiza no servidor quando é estático e é reaproveitado pela ilha quando é interativo.

Fluxos detalhados (página de corrida, página de pista, erros) e a tabela "por que cada tecnologia":
ver a [versão em inglês](architecture.md), que é a referência.
