# VibeSom API — revisão técnica e arquitetura-alvo

## Stack preservada
- Node.js 24 e JavaScript ES Modules
- Fastify, Axios e Swagger/OpenAPI
- Deploy serverless atual: Vercel
- Nenhuma migração para Kotlin, Python ou outro runtime

## Referências de engenharia
- Spotube: separação entre metadados e fonte de áudio, providers substituíveis, fila e controle local de reprodução. O projeto atual Spotube usa Compose Multiplatform/Kotlin; seu código não deve ser transplantado para o VibeSom.
- Spotify: UX de catálogo, busca, biblioteca, playlists, player e estado de reprodução. As APIs oficiais do Spotify não são uma fonte de áudio para um serviço de streaming de terceiros e possuem restrições próprias.

## Contrato canônico de faixa
A API e o app devem convergir para:
```json
{
  "source": "Audius",
  "id": "provider-track-id",
  "titulo": "Nome da faixa",
  "artista": "Nome do artista",
  "album": null,
  "capa": "https://...",
  "duracao": 180,
  "streamUrl": "/audius/stream/provider-track-id",
  "playbackType": "direct",
  "isPlayable": true
}
```
`playbackType` deve distinguir `direct`, `hls`, `official_player` e `external`. Nunca anunciar uma faixa como reproduzível sem validar a capacidade real do provider.

## Regras de providers
1. Cada provider implementa busca, normalização de metadados, disponibilidade e resolução de stream separadamente.
2. YouTube permanece no player oficial incorporado; não extrair nem contornar mecanismos de proteção ou restrições de reprodução.
3. Priorizar catálogos com streaming autorizado e URLs estáveis/temporárias renováveis (por exemplo, Audius, Jamendo e Internet Archive conforme licença/termos da faixa).
4. SoundCloud público não deve depender de client IDs raspados ou IDs de contingência não oficiais. Quando OAuth/API oficial não estiver configurado, sinalizar provider indisponível sem quebrar a busca agregada.
5. Não usar URL de stream vencida como cache permanente. Guardar metadados separadamente e resolver a URL perto do início da reprodução.

## Robustez e segurança
- Validar hostnames por igualdade ou sufixo DNS, nunca por substring.
- Restringir redirects a HTTP/HTTPS e não aceitar esquemas arbitrários.
- Preservar Range, Content-Range, Accept-Ranges, MIME real e status 206.
- Tratar HLS como manifesto, normalizar URIs relativos e não classificar playlists como MP3.
- Timeouts por provider, Promise.allSettled, resultados parciais e logs sem tokens/cookies.
- Não enviar URLs privadas, tokens ou credenciais para o app.
- Evitar SSRF: hosts de origem devem vir de providers conhecidos ou allowlists específicas por rota.

## Plano de implementação
### P0 — reprodução confiável
- Auditar /resolver e cada endpoint de stream.
- Corrigir URLs temporárias, redirects, Range e MIME.
- Unificar o comportamento do player para esperar a fonte carregar antes de executar play.
- Instrumentar falhas por provider e motivo.

### P1 — busca e catálogo
- Busca paralela com timeout independente por provider.
- Normalização, deduplicação por artista/título/duração e ranking determinístico.
- Separar resultados reproduzíveis de resultados que abrem em player oficial.
- Paginação e limites consistentes.

### P2 — experiência de música
- Fila persistente, repetir, aleatório, histórico e favoritos.
- Biblioteca local e downloads somente quando a fonte/licença permitir.
- Letras sincronizadas somente de provedores autorizados.
- Recomendações baseadas em histórico local e metadados disponíveis.

### P3 — operação
- Testes unitários e integração de cada provider.
- Smoke test de produção e monitoramento de latência/erro.
- Cache curto de metadados e cache de resolução com TTL explícito.
- Build Android preview e validação física antes de declarar release.

## Estado desta revisão
- Criada branch `refactor/vibesom-complete-review`.
- Endurecida a validação de hostnames de CDN no proxy e adicionados testes contra domínios maliciosos que apenas contêm o nome de um CDN.
- O player aguarda o estado de fonte carregada antes de iniciar a reprodução, removendo um comando play antecipado que concorria com o carregamento.
- O deploy Preview da Vercel associado à PR foi reportado como Ready; isso não equivale a deploy de produção nem valida reprodução ponta a ponta.
- Foram adicionados workflows de CI e build Android Preview. Até a última consulta, o GitHub Actions não registrava execuções para a branch; confirmar a habilitação de Actions e os secrets necessários.
- Ainda é necessário executar a suíte Node, validar cada fonte ao vivo e testar no Android real. Não considerar produção validada até essas etapas passarem.
