# Arquitetura — ambiente local

O [plano](plano-implementacao.md) é a referência dos requisitos. Fundação, identidade, chamados e conversas estão implementados localmente. Veja [identidade e permissões](identity.md) e o [registro da etapa 4](etapa-4-planejamento.md).

## Limites dos módulos

- `apps/web`: Next.js App Router, interface e API. Páginas são componentes de servidor; navegação ativa, tema e providers são componentes de cliente.
- `apps/worker`: processos `worker` e `dispatcher`, com a mesma imagem. Nesta etapa só expõem liveness; ainda não consomem jobs nem acessam banco.
- `packages/contracts`: contratos que podem ser importados pelo navegador, sem segredos ou dependência de infraestrutura.
- `packages/core`: políticas de usuário ativo, administração, convites e elegibilidade por setor, sem dependência de infraestrutura.
- `packages/database`: schema, migrations e client Prisma/PostgreSQL para identidade/setores, chamados, responsáveis, atividades, anexos, outbox, mensagens, revisões e identificadores de envio.
- `packages/infrastructure`: integração Better Auth/SMTP, consultas e operações transacionais de identidade, chamados e conversas, com autorização e proteção concorrente no PostgreSQL. Anexos possuem reservas, validação de conteúdo, armazenamento privado S3 e recuperação operacional; conversas acrescentam publicação conjunta, revisões e exclusão lógica, conforme os contratos abaixo.
- Consultas de chamados usam transações `RepeatableRead`, com usuário/versão de autenticação e vínculos consultados no mesmo snapshot das páginas e contagens. Predicados de acesso e visibilidade interna são aplicados no PostgreSQL antes da paginação; leituras não usam o lock global das escritas. Respostas HTTP usam `no-store`. [Contratos e limites da 3.5](tarefa-3.5-consultas.md).

O lint impede importação direta de database/infrastructure na interface. Entradas Next.js de servidor usam a barreira `server-only`; a exceção do lint é restrita a lib/server.

A [interface de chamados da 3.7](tarefa-3.7-interface.md) usa páginas de servidor para identidade e componentes de cliente com TanStack Query. Chaves incluem identidade, contexto, filtros e página; mutações invalidam consultas. O editor preserva a versão inicial até recarga explícita. Consultas de opções revalidam sessão/vínculos e retornam dados mínimos paginados; anexos reutilizam a autorização do detalhe. Histórico mantém IDs originais e resolve nomes atuais somente das referências presentes na página autorizada.

## Interface

Paleta: azul `#315dc7`, texto `#24334a`, fundo `#f5f7fb`, superfície branca, borda `#dce3ee`; escuro neutro `#18181b`, superfícies `#202023` e texto `#f4f4f5`. Tipografia Segoe UI com fallback local, sem download de fontes no build. Sidebar de 320 px, recolhível para faixa de ícones de 56 px com Tooltip no desktop; em celular, painel Sheet com fechamento por Escape, botão e seleção de destino. Sem JavaScript, a navegação permanece visível, acima do conteúdo no celular.

A composição prioriza a área de trabalho e estados explicitamente indisponíveis. Não há métricas, usuários ou chamados fictícios apresentados como reais.

Tema usa next-themes com padrão do sistema e escolha em Preferências. O CSS também acompanha o sistema sem JavaScript. A escolha é persistida também por conta, com feedback se a gravação falhar. React Query tem instância por árvore, sem cache global compartilhado entre requisições. A área protegida cria seu provider por identidade; logout limpa consultas e renova a navegação.

shadcn/ui foi configurado manualmente (`components.json`). Button, Sidebar, Select, Sheet, Tooltip, Separator, Input, Skeleton, Label, Badge, Card, Avatar e Breadcrumb foram incorporados do [registro oficial new-york-v4](https://ui.shadcn.com/r/styles/new-york-v4/sidebar.json), variante Radix, em 12/11/2026. Código está em `apps/web/src/components/ui`, sem CLI ou download remoto em execução e sem novas dependências nesta adaptação. A composição usa Sidebar/Menu, Select/Label, Card, Badge e Avatar; os demais componentes são dependências do Sidebar. Licença MIT: [shadcn/ui](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md).

Adaptações locais: aliases de importação, textos acessíveis em português, botão de fechamento visível no Sheet, restauração de foco ao acionador, `aria-expanded`; a variante offcanvas usa `inert` quando oculta, enquanto a faixa de ícones permanece interativa. O hook de breakpoint usa `useSyncExternalStore`; Skeleton tem largura determinística para preservar pureza de renderização. Tokens Card/Popover/Sidebar acompanham a paleta existente. O select mantém a persistência do next-themes e a opção automática. Os testes E2E cobrem teclado, Escape, foco, navegação móvel e fallback sem JavaScript.

Feedback de ações usa Sonner 2.0.8, com adaptador shadcn/ui em `components/ui/sonner.tsx` e API compartilhada em `lib/feedback.ts`. Uma região global anuncia as mensagens; erros permanecem até fechamento e também no contexto da ação. Sucessos duram seis segundos, com resultado consultável na tela. O toast acompanha o tema, oferece fechamento por teclado e respeita movimento reduzido. Usa a camada nativa de popover quando disponível e posicionamento fixo nos demais navegadores. Estados de carregamento, falha de consulta e recuperação de conflitos continuam junto ao conteúdo. As telas de acesso reutilizam logo, fonte local e componentes existentes. Veja a atualização em [base visual](base-visual.md#telas-de-acesso-e-feedback--16112026).

## Execução e isolamento

Compose é exclusivamente local. Rede `entry` conecta proxy/web e a interface local Mailpit no override de desenvolvimento; rede `internal`, com saída externa bloqueada, conecta serviços de dados. Somente proxy e interface Mailpit publicam portas, em loopback, pelo override de desenvolvimento. Os processos não recebem segredos de integrações que ainda não usam.

Cache e filas usam Redis separados: cache descartável com `allkeys-lru`; filas com `noeviction`, AOF e volume. SeaweedFS reúne master/volume/filer/S3 no ambiente local, com volume próprio e configuração S3 autenticada. Abertura e conversas reutilizam buckets privados e upload/download autorizados. Downloads passam pelo servidor sem URL pública ou presign. IO S3 ocorre fora das transações; falhas preservam chamado e reservas até limpeza confirmada após janela de graça.

Migrations são explícitas e locais; não há acesso a produção ou envio SMTP externo. O healthcheck web/worker é liveness, não teste de prontidão de fluxos de negócio.

Referências: [Next.js](https://nextjs.org/docs/app/getting-started/installation), [shadcn/ui](https://ui.shadcn.com/docs/installation/manual), [next-themes](https://github.com/pacocoursey/next-themes), [SeaweedFS S3](https://github.com/seaweedfs/seaweedfs/wiki/Amazon-S3-API).

### Base visual e troca de tema

Cabeçalho de 56 px com Breadcrumb contextual e indicação única de prévia. Conteúdo alinhado à esquerda com 32 px no desktop e 16 px no celular; preferências limitadas a 880 px. Notificações e Preferências ficam no rodapé da sidebar. Elementos interativos continuam usando shadcn/ui.

A troca manual usa View Transitions e Web Animations para revelar o novo tema com clip-path circular, partindo do centro do SelectTrigger até o canto mais distante da viewport, em 550 ms. A lista fecha e o foco retorna ao acionador antes da captura. O estado next-themes é sincronizado com flushSync; a preferência continua persistida. Escolhas feitas durante a animação são consolidadas na última escolha e processadas ao concluir. Sem API, com movimento reduzido ou sem mudança efetiva de cores, a preferência muda imediatamente. Mudanças automáticas do sistema não iniciam animação.
Logo oficial fornecida pelo usuário em PNG transparente, preservada sem recorte em apps/web/src/assets/logo-cifra.png. Favicon servido pela convenção Next app/icon.png. A marca permanece visível na faixa de ícones, sem o texto Equipe Cifra. No celular, painel de até 320 px, limitado pela viewport.

## Operações de chamados — tarefa 3.6

Operações reutilizam a transação e o advisory lock da identidade, revalidam setor/integrantes e comparam a versão antes de gravar. Estado, atribuições, histórico e outbox são atômicos; motivos internos ficam separados do histórico compartilhado. Remoção de vínculo/desativação atualiza atribuições na transação administrativa. Consultas derivam `needsReassignment` para IN_PROGRESS/REVIEW/DONE sem responsáveis. [Contrato e limites](tarefa-3.6-operacoes.md), incluindo contenção global e timeout de remoções em volume; sem migration ou serviço novo.

## Persistência de conversas — tarefa 4.1

`TicketMessage` mantém autor, chamado, Markdown, visibilidade `SHARED`/`INTERNAL`, versão positiva, datas e exclusão lógica. Reutiliza o enum de visibilidade existente. Os índices por chamado/data/id e chamado/visibilidade/data/id sustentam paginação estável; as revisões têm unicidade por mensagem/versão. O banco limita o texto a 10.000 caracteres. Texto vazio é permitido no modelo para envio somente com arquivos; criação e edição impedem publicação totalmente vazia. O controle de edição/versão está descrito na 4.4 abaixo.

`TicketAttachment.messageId` e `removedAt` são opcionais. A chave estrangeira composta `(messageId, ticketId)` impede associar arquivo e mensagem de chamados diferentes, inclusive em atualizações. Anexos da abertura conservam ambos os campos nulos e seguem compartilhados. Remoção lógica não altera tamanho, chave ou estado de armazenamento: os bytes permanecem retidos e entram na quota existente enquanto o estado não for `FAILED`.

`TicketMessageRevision` guarda texto e um snapshot JSON completo `[{ id, originalName }]`, sem chave de armazenamento. Uma linha imutável evita que inclusões/remoções em tabelas filhas alterem a composição histórica. O trigger da migration rejeita `UPDATE`/`DELETE`, snapshots malformados, duplicatas, mais de cinco arquivos, nomes divergentes e arquivos indisponíveis, removidos ou de outra mensagem. Na inserção, bloqueia os arquivos consultados com `FOR SHARE` até encerrar a transação. O snapshot preserva os nomes após remoção e não concede download; a API de revisões consulta o estado e a autorização atuais. Essas garantias SQL não são expressas integralmente pelo schema Prisma: preservar o trigger e os checks nas migrations futuras.

A migration é aditiva e foi aplicada somente em bancos sintéticos. A 4.1 não adicionou endpoints nem alterou permissões; a 4.2 habilitou texto autorizado e a 4.3 abaixo acrescenta arquivos com isolamento nos caminhos legados. A 4.4 reutiliza o modelo para edição, exclusão e consulta de versões. [Evidências e limites da persistência](etapa-4-planejamento.md#execução-da-41--17112026).

## Conversas com isolamento — tarefa 4.2

`GET /api/tickets/{id}/messages` retorna `items`, `total`, `page`, `pageSize`, `canSend` e `canSendInternal`. Padrão de 20 itens, máximo de 100, ordem decrescente por `createdAt` e `id`. Identidade, vínculo com o setor atual, itens e contagem usam o mesmo snapshot `RepeatableRead`. O solicitante vê mensagens compartilhadas; integrantes atuais também veem notas internas. Administradores sem vínculo e terceiros recebem 404. A autoria não preserva acesso após transferência ou remoção do vínculo. Paginação por offset pode deslocar itens entre requisições se houver novas mensagens; não representa um snapshot contínuo entre páginas.

`POST` aceita multipart com `markdown`, `visibility` (`SHARED`/`INTERNAL`) e, desde a 4.3, `submissionId` obrigatório e `files` opcionais. Limite de 10.000 unidades UTF-16 no texto, preservando a indentação Markdown. Autor vem da sessão. Origem é validada e o limite de tentativas existente usa chave por usuário. Retorna 201; consultas e erros usam `Cache-Control: no-store`. Os limites do corpo e a publicação de arquivos estão descritos abaixo.

Criação revalida conta, versão da sessão e vínculo dentro da transação com o mesmo advisory lock das alterações de identidade/chamados. Grava mensagem, revisão inicial com a composição dos anexos, atividade com a mesma visibilidade e outbox juntos. Não altera status nem versão operacional do chamado: FECHADO aceita conversa, enquanto setor desativado permite somente leitura. Usuários inativos não leem nem enviam. Mensagens removidas retornam marcador com `markdown: null`; a consulta de revisões foi acrescentada na 4.4.

Atividades guardam somente o ID da mensagem e respeitam o filtro de visibilidade existente. O evento `ticket.message_created.v1` contém somente `ticketId`, `messageId` e `visibility`, sem texto ou nomes de arquivos. Futuros consumidores devem revalidar os destinatários pelo setor atual; o evento interno não é uma autorização de transmissão a todos os participantes. Não há entrega de notificações nesta etapa. O lock global preserva o padrão existente, mas serializa escritas e pode gerar contenção.

O contrato inicial somente texto foi ampliado pela 4.3 abaixo e pelas operações da 4.4; a interface está descrita na 4.5. [Execução e validação da 4.2](etapa-4-planejamento.md#execução-da-42--17112026).

## Publicação conjunta e idempotência — tarefa 4.3

O cliente fornece `submissionId` UUID e preserva esse identificador ao repetir o mesmo envio. `markdown` e `visibility` continuam obrigatórios; texto vazio/somente espaços exige pelo menos um arquivo. São aceitos até cinco campos `files`, de até 20 MiB cada, com validação real do conteúdo existente. O corpo multipart é limitado pelos bytes recebidos a 100 MiB + 64 KiB, independentemente de `Content-Length`. Campos desconhecidos, metadados repetidos, autor forjado e arquivos enviados como texto são rejeitados.

`MessageSubmission` guarda chave única `(ticketId, authorId, clientId)`, SHA-256 de texto/visibilidade e metadados/bytes/ordem dos arquivos, identificador da tentativa e referência à mensagem publicada. A migration `202611170002_message_submissions` é aditiva; os vínculos compostos impedem reservar anexos ou associar uma mensagem de outro chamado. `TicketAttachment.submissionId` diferencia reservas de conversa dos anexos antigos da abertura, sem publicar mensagem provisória.

Fluxo: autorizar → reservar quota e tentativa em transação → enviar bytes sem transação aberta → reautorizar e publicar mensagem, anexos, revisão inicial, atividade, evento e referência do envio em uma única transação. A quota de 200 MiB inclui reservas e arquivos retidos; somente `FAILED` deixa de contar. Usa o mesmo lock de identidade/chamados e uploads legados. Assim, falha parcial ou falha no evento não publica parte da conversa. A criação não altera o estado do chamado.

Repetição de envio publicado devolve sua mensagem atual, sem nova revisão/evento/upload, após autorização atual. Conteúdo diferente com a mesma chave retorna 409. Tentativa em andamento retorna 409; após falha tratada pode haver nova tentativa com a mesma chave, conservando quota dos objetos pendentes de limpeza. Tentativas interrompidas expiram após 30 minutos. Um novo identificador de tentativa impede que a execução antiga publique ou apague os arquivos do reenvio. A chave não é apagada pela limpeza e continua vinculada ao conteúdo original. Não trocar a chave apenas porque a resposta se perdeu.

Listagem geral e download filtram mensagens internas pelo setor atual, mensagens excluídas e anexos removidos. Reservas sem mensagem publicada não aparecem nem na contagem. Download revalida acesso depois de buscar os bytes. Respostas de conversa incluem até cinco anexos ativos, sem chaves privadas; marcador de exclusão retorna `markdown: null` e `attachments: []`, inclusive em reenvio. Anexos antigos sem mensagem/envio mantêm o comportamento compartilhado.

A limpeza existente processa até 100 reservas por chamada, após 30 minutos, e só libera quota depois de exclusão confirmada. Limites: depende de execução operacional; uma escrita remota concluída depois da última exclusão, seguida de queda do processo, ainda pode deixar objeto órfão (limitação herdada, não cancelamento remoto garantido pelo timeout). O multipart permanece em memória e o lock global pode limitar concorrência. Não houve ensaio de carga nem de cancelamento tardio real do S3 nesta tarefa. [Evidências da 4.3](etapa-4-planejamento.md#execução-da-43--17112026).

## Edição, revisões e exclusão — tarefa 4.4

`PATCH /api/tickets/{id}/messages/{messageId}` aceita multipart com `expectedVersion` (inteiro positivo decimal), `markdown`, `retainedAttachmentIds` (array JSON de UUIDs, inclusive `[]`) e até cinco novos `files` opcionais. Texto e composição final são obrigatórios, mesmo quando vazios; a combinação deve conter texto ou algum arquivo. Aplicam-se os limites da criação: 10.000 unidades UTF-16, 20 MiB por arquivo, 100 MiB + 64 KiB por corpo e 200 MiB por chamado. Soma de mantidos e novos não pode ultrapassar cinco. IDs mantidos devem ser únicos e pertencer aos anexos ativos da própria mensagem; arquivos removidos não podem ser restaurados pelo ID. Visibilidade e autor não são campos editáveis.

Fluxo: validar autoria/acesso/versão → reservar quota dos novos anexos, já vinculados à mensagem e invisíveis como `PENDING_UPLOAD` → enviar bytes sem transação aberta → revalidar acesso/versão e publicar texto, arquivos, remoções, revisão, atividade e evento juntos. Usa o lock transacional compartilhado com identidade/chamados. Falha conserva a publicação anterior e encaminha somente as reservas desta edição à limpeza. Reservas expiradas há 30 minutos ou recolhidas pela limpeza não publicam. Não há migration nova nem registro de envio adicional para edição: a versão esperada impede reaplicar uma edição concluída. Em perda de resposta, consultar a conversa antes de tentar novamente.

Somente o autor com acesso atual pode editar/excluir; notas internas exigem vínculo atual com o setor responsável, mesmo quando o autor é também o solicitante. Outro participante autorizado recebe 403; mensagem interna inacessível, excluída ou de outro chamado retorna 404. Sessão vencida retorna 401. Setor desativado permite consultar versões, mas impede mutações; FECHADO aceita ambas sem reabertura. Versão divergente retorna 409 sem sobrescrita. Edição que não altera texto nem conjunto de IDs não incrementa versão, não muda datas e não gera revisão/atividade/evento; a ordem dos IDs mantidos é irrelevante. Edição efetiva incrementa a versão da mensagem, sem alterar a versão operacional do chamado.

`DELETE` no mesmo caminho exige JSON `{ "expectedVersion": 2 }`. Incrementa versão, registra `deletedAt`, atividade e evento, preservando texto, revisões e arquivos no banco/armazenamento. Não cria revisão de conteúdo para a exclusão. A resposta é o marcador com `markdown: null`, `attachments: []` e capacidades falsas; a mensagem permanece na paginação autorizada. Conteúdo retido não tem endpoint administrativo. Downloads antigos são bloqueados, inclusive quando exclusão/remoção ocorre durante a leitura do armazenamento, pela revalidação já existente. Bytes já entregues ao cliente não são recuperáveis.

`GET /api/tickets/{id}/messages/{messageId}/revisions` usa a autorização atual antes da contagem/paginação, no mesmo snapshot `RepeatableRead`. Retorna `{ items, total, page, pageSize }`, padrão 20, máximo 100, ordem por versão decrescente, incluindo a inicial e a atual. Cada item contém `id`, `messageId`, `version`, `markdown`, `createdAt` e anexos `{ id, originalName, available }`. Nomes permanecem no histórico; `available` reflete os anexos atualmente ativos, sem conceder download por si só. Removidos ficam indisponíveis em todas as revisões, com bytes retidos e quota mantida. Mensagem excluída não permite consultar versões.

Respostas de mensagens acrescentam `canEdit`, `canDelete` e `canViewRevisions`, calculados por usuário/acesso/estado; o servidor sempre revalida a operação. PATCH e DELETE exigem mesma origem, sessão e limite de tentativas compartilhado com criação; retornam 200. Respostas/erros/versões usam `Cache-Control: no-store`. Atividades `ticket.message_edited`/`ticket.message_deleted` e eventos `.v1` preservam a visibilidade original; registram IDs/versão, sem texto ou nomes de arquivos. A limitação de paginação por offset entre requisições e os limites operacionais da 4.3 permanecem.

## Interface da conversa — tarefa 4.5

O detalhe inclui conversa e histórico operacional separados. A conversa lista 20 mensagens por página, mais recentes primeiro, com autor, visibilidade, data, indicação de edição, anexos ativos e marcador de exclusão. Editor, prévia, confirmação de exclusão e versões reutilizam shadcn/ui. Somente as capacidades retornadas pelo servidor habilitam envio, nota interna, edição, exclusão e revisões; cada operação continua sujeita à autorização atual da API. Revisões carregam sob demanda, em páginas de 20, e não mantêm conteúdo visível em erros de consulta.

`MessageMarkdown` é compartilhado entre prévia, mensagens e versões: `react-markdown@10.1.0`, `skipHtml`, imagens desabilitadas e transformação padrão de URLs, sem plugins, MDX ou execução de blocos de código. Títulos usam nível local de heading para não substituir o título do chamado. Texto e arquivos são enviados juntos em multipart; a seleção limita cinco arquivos ativos e 20 MiB por novo arquivo. A validação de conteúdo e quota continua no servidor. A interface avisa que remoção/exclusão não libera os 200 MiB.

O editor mantém rascunho e objetos `File` em memória. Em criação com resposta incerta, bloqueia alterações e conserva `submissionId`, texto, visibilidade, arquivos e ordem; “Tentar o mesmo envio” repete esse conteúdo. Para corrigir o rascunho, uma confirmação informa que o próximo envio será uma nova mensagem e orienta conferir a conversa primeiro. Rejeições definitivas de validação/acesso mantêm o rascunho editável. Recarregar a página, sair ou navegar para outro chamado não conserva o rascunho; não há persistência em armazenamento do navegador.

Edição captura a versão inicial e não a substitui em atualizações da consulta. Conflito ou resposta incerta preserva o rascunho e bloqueia nova gravação até consultar a revisão atual e escolher explicitamente usá-la como base. Essa escolha mantém texto/novos arquivos do rascunho e atualiza os anexos existentes para os ativos da versão consultada; arquivos novos já publicados devem ser removidos manualmente antes de repetir. Cancelar edição também atualiza a conversa. Exclusão captura a versão ao abrir a confirmação e exige nova conferência após erro.

Consultas incluem usuário/chamado/página na chave; mutações e o botão “Atualizar chamado” invalidam os dados. Erros transitórios de consulta não remontam os editores nem apagam seus rascunhos; negação de acesso remove o conteúdo da tela. Não há promessa de tempo real. [Roteiro de operação](operations.md#interface-de-conversa--tarefa-45).

Perda parcial de capacidade não converte uma nota em mensagem compartilhada. Se o solicitante perde vínculo com o setor, o rascunho interno permanece em memória, com envio bloqueado e aviso; o seletor permite escolher explicitamente a visibilidade compartilhada após revisar o conteúdo. Edição que perdeu capacidade fica oculta, com ação externa “Encerrar edição” para liberar navegação, inclusive se o setor foi desativado. Nenhum texto de nota publicada é exibido nesse aviso.

O foco após validação/envio/cancelamento é restaurado em efeito do React, depois de atualizar os elementos: campo de texto já habilitado e painel visível; gatilho de edição habilitado, ou título da conversa se o gatilho saiu da tela. Isso evita tentar focar controles ainda desabilitados durante a publicação ou fechamento do editor.

Na abertura para outra pessoa, o criador precisa ter vínculo ativo e escolhe o departamento da pessoa atendida entre todos os departamentos ativos. Na abertura para si, a origem deve ser um dos próprios vínculos ativos.
