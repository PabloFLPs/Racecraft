# Racecraft

**Debriefs de F1** pós-corrida e um **lab de relevo** para frenagem, a partir de dados públicos de
cronometragem. Projeto pessoal (proprietário, ver [LICENSE](LICENSE)). English: [README.md](README.md).

- **Debrief** (`/debrief/<ano>/<corrida>/`): faixa da corrida, resumo, classificação, ritmo no seco,
  posições, estratégia e duelos de pit stop, janelas de troca de pneu com "E se…", gap para o líder,
  duelo de telemetria entre quaisquer dois pilotos, tempos de volta, exportação PNG / 9:16 / texto.
- **Lab de relevo** (`/lab/<ano>/<pista>/`): pista em 3D com a altitude real e volta animada, perfil
  de altitude, duas lições de física, cada zona de frenagem real lida (inclinação, crista/compressão)
  e um desafio de frenagem sobre o relevo real.
- PT-BR em `/`, inglês em `/en/`.

## Começando

```bash
nvm use && npm install
npm run data   # baixa e guarda em cache os dados públicos, gera data/
npm run dev    # http://localhost:4321
```

Comandos, estrutura e documentação: ver o [README em inglês](README.md) (fonte única, para não
duplicar). Arquitetura em português: [docs/architecture.pt-BR.md](docs/architecture.pt-BR.md).

## Contato

Bugs, ideias ou pedidos de remoção: [Pablo FELPs no GitHub](https://github.com/PabloFLPs).
