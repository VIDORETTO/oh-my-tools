# oh-my-tools (codename)

> Local-first capability catalog for AI agents: any agent, in any harness, finds the tools you already have, built or starred, at the right moment, and offers to reuse them.

**Status:** F0, F1 and F2 done (`docs/spikes/F1-exit.md`, `docs/spikes/F2-exit.md`). Install: `npm install -g @oh-my-tools/cli` (see [`packages/cli/README.md`](packages/cli/README.md)). The name is a codename until the public launch (F3).

## Documentos

| Documento | Conteúdo |
| --- | --- |
| [`MASTER.md`](MASTER.md) | Documento master do produto: objetivo, análise, requisitos, arquitetura, roadmap, riscos, decisões e ADRs |
| [`docs/project/vision.md`](docs/project/vision.md) | Visão, hipóteses e critério de continuar/parar |
| [`roadmap.md`](roadmap.md) | Fases F0–F7 como candidatos (CAND-001..007) |
| [`specs/001-catalogo-local/`](specs/001-catalogo-local/) | Effort atual (F0+F1): `spec.md`, `plan.md`, 18 tickets em `tickets/`, `todo.md` gerado |
| [`backlog.md`](backlog.md) | Backlog gerado a partir do roadmap e dos efforts |

## Como continuar

O planejamento usa o kit Hybrid (`.agents/skills/hybrid-*`, runner em `.hybrid/hybrid.py`). Próximo passo: em uma sessão nova, usar `hybrid-start` no effort `001-catalogo-local` e seguir o ticket que o `next` indicar.

```powershell
python .hybrid/hybrid.py next --project . --effort 001-catalogo-local --json
```

## Development

Requires Node.js >= 24.15 (npm workspaces; no native build tools).

```sh
npm install
npm run check        # typecheck + tests
npx omt find "record the screen and make a GIF" --json
```

Packages: `packages/core` (`@oh-my-tools/core`, the library) and `packages/cli` (`@oh-my-tools/cli`, the `omt` binary). Data lives in the per-user data directory; set `OMT_DATA_DIR` to override it.

## License

[Apache-2.0](LICENSE)
