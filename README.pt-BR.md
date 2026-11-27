# Racecraft

**Debriefs de F1** pós-corrida e um **lab de relevo** para frenagem, a partir de dados públicos de
cronometragem. Projeto pessoal (proprietário, ver [LICENSE](LICENSE)). English: [README.md](README.md).

- **Debrief** (`/debrief/<ano>/<corrida>/`): faixa da corrida, resumo, classificação, ritmo no seco,
  posições, estratégia e duelos de pit stop, janelas de troca de pneu com "E se…", gap para o líder,
  duelo de telemetria entre quaisquer dois pilotos, tempos de volta, exportação PNG / 9:16 / texto.
- **Lab de relevo** (`/lab/<ano>/<pista>/`): pista em 3D com a altitude real e volta animada, perfil
  de altitude, duas lições de física, cada zona de frenagem real lida (inclinação, crista/compressão)
  e um desafio de frenagem sobre o relevo real.
- **Experimentos** (`/experimentos/`), com o selo "Experimental" em cada página:
  - **Stock Car** (`/stock-car/<ano>/<etapa>/<corrida>/`): debriefs só com os PDFs oficiais de
    cronometragem da Chronon (posições, tempos de volta e de setor, stints, um provável safety car
    estimado pelos tempos).
  - **Relevo de Curvelo** (`/circuitos/curvelo/`): o Circuito dos Cristais em 3D e o perfil de altitude,
    a partir do Copernicus DEM e do OpenStreetMap, com baixa precisão.
- PT-BR em `/`, inglês em `/en/`.

## Começando

```bash
nvm use && npm install
npm run data   # baixa e guarda em cache os dados públicos (ver Fontes de dados), gera data/
npm run dev    # http://localhost:4321
```

Comandos, estrutura e documentação: ver o [README em inglês](README.md) (fonte única, para não
duplicar). Arquitetura em português: [docs/architecture.pt-BR.md](docs/architecture.pt-BR.md).

## Contato

Bugs, ideias ou pedidos de remoção: [Pablo FELPs no GitHub](https://github.com/PabloFLPs).

## Fontes de dados

`npm run data` baixa o que falta para `.cache/` (fora do git), uma vez por arquivo, e refaz `data/`:

| Fonte | Para quê | Fica em |
| --- | --- | --- |
| TracingInsights (JSON no GitHub, Apache-2.0) | Debriefs de F1 e o lab | `.cache/<ano>/…` |
| PDFs de cronometragem da Chronon (Stock Car) | Debriefs da Stock Car | `.cache/stockcar/<ano>/` (nunca vão para o git nem para o site) |
| API do OpenStreetMap (ODbL) | Traçado de Curvelo | `.cache/osm/curvelo.osm` |
| Copernicus DEM GLO-30, AWS Open Data | Altitude de Curvelo (leitura por partes, só os blocos necessários) | `.cache/dem/curvelo-crop.json` |
| API de resultados do MYLAPS Speedhive | Not So Stock Challenge (uma sessão de 2024, ADR 0020) | `.cache/speedhive/` (JSON; sem ids de transponder) |

Com `--offline`, só o que já está em `.cache/`. Um arquivo faltando ou um download que falhou entra em
`data/report.json` e faz `npm run data` terminar com erro, no seu computador e no CI. O CI
(`.github/workflows/ci.yml`) roda a cada push e pull request, toda quinta, quando acionado à mão e quando
uma checagem de hora em hora (de sexta a terça) vê commits novos no TracingInsights; recupera `.cache/`,
roda `npm run data` com internet (as corridas dos últimos 10 dias são baixadas de novo), verifica e testa
o build e, na `main`, publica esse build na Vercel (configuração e limites: [docs/deploy.md](docs/deploy.md)). Licenças, créditos e limites:
[docs/data-sources.md](docs/data-sources.md); como cada etapa funciona: [docs/data-pipeline.md](docs/data-pipeline.md).

