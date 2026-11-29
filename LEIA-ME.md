# Anonyme

Protótipo funcional de uma comunidade anônima organizada por assuntos.

## Iniciar

Requer Node.js 18 ou mais recente. No terminal, dentro desta pasta:

```sh
node server.js
```

Abra `http://127.0.0.1:4173`. As publicações novas são gravadas em `data/posts/AAAA/MM/comunidade/UUID.json`. A criação é independente de visualizações, respostas e curtidas. Os arquivos permanecem até serem removidos diretamente do armazenamento.

## O que está implementado

- Mural responsivo com comunidades, busca, tendências e filtros.
- Publicação anônima com título, texto e comunidade.
- Armazenamento persistente no repositório em arquivos JSON organizados por ano, mês e comunidade, com IDs únicos. Publicações, contagem/estado das curtidas e comentários ficam nesses arquivos. O navegador não armazena o conteúdo, as curtidas nem os comentários; se o servidor estiver parado, essas ações falham sem cópia local.
- Preferências de assuntos e comunidades seguidas guardadas no navegador e usadas para ordenar o mural.
- Curtidas e comentários salvos no repositório. Preferências, identificador anônimo para alternar a própria curtida, comunidades seguidas e itens salvos ficam no navegador.

Este é um MVP local, sem contas, publicação de imagens, moderação ou sincronização entre dispositivos.
