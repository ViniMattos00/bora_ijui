# Bora: casos de uso, histórias de usuário e validação

Este documento descreve o que o Bora precisa fazer para as caronas acontecerem do jeito certo, e como cada ponto é verificado.
Cada regra tem um código (RN) e cada cenário de tela tem um código (E). Os testes usam os mesmos códigos.

- `npm test` testa as regras de negócio duas vezes: no modo demonstração e no banco real (o `schema.sql` rodando num Postgres em memória).
- `npm run test:e2e` abre o app num navegador sem janela, no tamanho de um celular, e percorre as histórias.

## 1. Atores

| Ator | Quem é | O que quer |
|---|---|---|
| **Motorista** | Estudante que vai de carro e tem lugar sobrando | Dividir o combustível e não ir sozinho, sem dor de cabeça |
| **Passageiro** | Estudante que precisa ir num horário fora do ônibus | Achar alguém indo no seu horário e ter certeza de que tem lugar |
| **Grupo do WhatsApp** | O grupo que já existe, com centenas de pessoas | Continua sendo por onde todo mundo fica sabendo das caronas |

Uma mesma pessoa pode ser motorista num dia e passageira no outro.

## 2. Casos de uso

| Código | Caso de uso | Ator | Resumo |
|---|---|---|---|
| UC01 | Entrar e criar perfil | Todos | Cria conta com e-mail e senha (ou Google, se ativado), recupera a senha por e-mail e informa nome, WhatsApp, instituição e curso |
| UC02 | Procurar carona | Passageiro | Escolhe o sentido (Panambi → Ijuí ou o contrário) e o dia, e vê as caronas por horário |
| UC03 | Pedir lugar | Passageiro | Pede um lugar numa carona; fica "aguardando" até o motorista responder |
| UC04 | Oferecer carona | Motorista | Publica dia, horário, ponto de saída, lugares e valor, avulsa ou repetida toda semana |
| UC05 | Divulgar no grupo | Motorista e passageiro | Gera uma mensagem pronta, com link, para mandar no grupo do WhatsApp |
| UC06 | Responder pedidos | Motorista | Aceita ou recusa quem pediu lugar, sem passar do número de lugares |
| UC07 | Acompanhar viagens | Todos | Vê as próximas viagens, o status de cada pedido e as novidades |
| UC08 | Desistir do lugar | Passageiro | Cancela o pedido ou o lugar confirmado, e o lugar volta a ficar livre |
| UC09 | Cancelar carona | Motorista | Cancela uma carona (ou as próximas de uma carona repetida); os passageiros ficam sabendo |
| UC10 | Pedir carona sem carona disponível | Passageiro | Publica "preciso ir entre 21h e 22h30"; quem tiver lugar manda um convite |
| UC12 | Oferecer lugar a um pedido (convite) | Motorista | Escolhe uma carona sua do dia (ou publica uma já preenchida) e manda pelo WhatsApp um link; a pessoa toca em **Aceitar lugar** e fica confirmada |
| UC11 | Combinar detalhes | Todos | Botões abrem o WhatsApp da outra pessoa com uma mensagem já escrita |

### Fluxo principal: a carona acontecendo

1. A motorista publica "Panambi → Ijuí, sexta 18:00, 3 lugares, R$ 10" (UC04) e manda no grupo (UC05).
2. O passageiro toca no link do grupo, vê a carona e toca em **Pedir lugar** (UC02, UC03).
3. A motorista vê o número na aba **Viagens** e aceita (UC06).
4. O passageiro vê **Confirmado** e a novidade na aba Viagens; os dois combinam pelo WhatsApp (UC07, UC11).
5. Se alguém desiste ou a carona é cancelada, a outra parte vê isso no app (UC08, UC09).

## 3. Histórias de usuário

Formato: *Como… quero… para…*, seguido dos critérios de aceite (o que precisa ser verdade para a história estar pronta).

**H01 · Primeiro acesso.** Como estudante, quero criar meu perfil em menos de um minuto, para começar a usar sem burocracia.
- Pede só nome, WhatsApp, instituição e curso; com Google, o nome e a foto já vêm preenchidos.
- Não deixa salvar WhatsApp sem DDD; aceita número colado com +55.
- A pessoa concorda que a carona é solidária (sem lucro). → **RN01, E01**

**H02 · Achar carona.** Como passageiro, quero ver as caronas do dia e sentido que preciso, para decidir rápido.
- A lista mostra horário, ponto de saída e chegada, valor, motorista e lugares livres.
- Os dias com carona têm uma marquinha; caronas que já saíram somem da lista.
- Quando não há carona, o app sugere publicar um pedido.
- "Pedir carona" e "Oferecer carona" ficam sempre à vista, lado a lado e com o mesmo destaque. → **RN02, E02, E11, E14**

**H03 · Pedir lugar.** Como passageiro, quero pedir um lugar com um toque, para garantir minha ida.
- O pedido fica "aguardando" e aparece em Viagens.
- Não dá para pedir duas vezes, nem na própria carona, nem numa carona lotada, cancelada ou que já saiu.
- Há um botão para avisar o motorista no WhatsApp. → **RN06, RN15, E02**

**H04 · Uma carona por vez.** Como motorista, quero que quem confirmou comigo não fique "guardando lugar" em outras caronas, para não ter passageiro fantasma.
- Quem tem lugar confirmado não consegue pedir outra carona no mesmo dia e sentido.
- Ao ser confirmado, os outros pedidos pendentes da pessoa naquele dia e sentido são liberados, e o pedido de carona dela sai da lista. → **RN10, RN11, E12**

**H05 · Oferecer carona.** Como motorista, quero publicar minha carona, inclusive a de toda semana, em poucos toques.
- Escolho sentido, dia, horário (com sugestões), ponto de saída, lugares e valor.
- Posso repetir em dias da semana por 2, 4 ou 8 semanas, e o app mostra quantas caronas vai criar.
- O app lembra meu último ponto de saída. → **RN02 a RN05, E05**

**H06 · Sem carona duplicada.** Como motorista, quero que o app me impeça de publicar duas caronas no mesmo horário, para não confundir ninguém (e evitar o duplo toque).
- Duas caronas minhas no mesmo dia precisam de pelo menos 45 minutos de diferença.
- Numa carona repetida, se uma das datas dá conflito, nada é criado e o app diz qual é. → **RN05, RN05b, E06**

**H07 · Divulgar no grupo.** Como motorista, quero uma mensagem pronta para colar no grupo, para que mais gente fique sabendo.
- Depois de publicar, aparece uma prévia da mensagem e o botão "Enviar no grupo do WhatsApp".
- O link da mensagem abre direto aquela carona no app. → **E02, E05**

**H08 · Responder pedidos.** Como motorista, quero aceitar ou recusar quem pediu lugar, para controlar quem vai comigo.
- O número de pedidos aparece na aba Viagens.
- Não dá para aceitar mais gente do que há lugares; quando lota, o botão de aceitar fica desativado.
- Só o motorista responde, e só pedidos que ainda estão pendentes. → **RN07, RN08, E03, E04**

**H09 · Saber o que aconteceu.** Como passageiro, quero ver quando meu pedido foi aceito, recusado ou a carona foi cancelada, para não ficar esperando à toa.
- A aba Viagens mostra um número quando há novidade, e a viagem fica destacada.
- Carona cancelada aparece riscada, com a etiqueta "Cancelada" e as opções de pedir carona ou falar com o motorista. → **RN13, E03, E07**

**H10 · Desistir.** Como passageiro, quero desistir do lugar se meus planos mudarem, para liberar a vaga para outra pessoa.
- O lugar volta a ficar livre na hora.
- Quem desistiu pode pedir de novo; quem foi recusado não. → **RN09, RN12**

**H11 · Cancelar carona.** Como motorista, quero cancelar uma carona (ou todas as próximas de uma carona repetida), avisando quem estava confirmado.
- O app avisa quantas pessoas estão confirmadas antes de cancelar.
- A carona sai da lista; ninguém mais consegue pedir lugar nela; ela não pode ser reativada. → **RN13, RN14, E07**

**H12 · Pedido de carona.** Como passageiro, quero avisar que preciso ir num horário, para que quem tiver lugar me chame.
- Informo dia, sentido e um intervalo de horário; o horário final não pode ser antes do inicial.
- As sugestões de horário preenchem o campo que estou editando ("A partir de" ou "Até"). → **E15**
- Um pedido por pessoa, dia e sentido; só eu removo o meu.
- Quem tem lugar toca em "Oferecer lugar" e me manda um convite pelo WhatsApp (H14). → **RN16, E08**

**H14 · Convite de carona.** Como motorista, quero oferecer um lugar a quem pediu carona e que a pessoa aceite pelo link da mensagem, para a carona ficar combinada no app e não só na conversa.
- "Oferecer lugar" mostra minhas caronas do mesmo dia e sentido; sem nenhuma, abre "Oferecer carona" já com sentido, dia e horário do pedido.
- A mensagem do WhatsApp vai para a pessoa, com o link da carona; o pedido fica marcado como "Convite enviado".
- Quem recebe vê o convite na aba Viagens (com número na aba) e, pelo link, toca em **Aceitar lugar** ou **Não preciso mais**.
- O convite não ocupa lugar até ser aceito; ao aceitar valem as mesmas regras de confirmação (lotação, um lugar por horário) e o pedido de carona sai da lista.
- Se a pessoa já tinha pedido lugar naquela carona, oferecer confirma na hora.
- O motorista pode retirar um convite ainda não respondido.
- Quem abre o link sem estar logado entra (ou cria a conta) e cai direto na carona. → **RN18 a RN20, E08, E20 a E22**

**H13 · Confiança e privacidade.** Como estudante, quero ver nome, curso e foto de quem vai comigo, e que meu número não fique exposto na tela.
- Nome, curso e instituição aparecem nos cartões; o número só é usado pelos botões do WhatsApp.
- Textos digitados por outras pessoas nunca viram código na tela. → **E09**

## 4. Regras de negócio

Cada regra vale nos dois modos: no demonstração (`js/store-local.js` e `js/rules.js`) e no banco real (`supabase/schema.sql`), que é quem garante a regra para valer.

| Regra | Descrição | Teste (modo demo) | Teste (banco real) |
|---|---|---|---|
| RN01 | Perfil exige nome (2 a 60 letras) e WhatsApp com DDD; só cria o próprio perfil | ✔ | ✔ |
| RN02 | Carona publicada aparece para todos no dia e sentido; ninguém publica em nome de outro | ✔ | ✔ |
| RN03 | Não se publica carona com horário que já passou | ✔ | ✔ |
| RN04 | Lugares de 1 a 8; valor de R$ 0 a R$ 100; horário e ponto de saída obrigatórios | ✔ | ✔ |
| RN05 | O mesmo motorista não pode ter duas caronas com menos de 45 min de diferença no mesmo dia | ✔ | ✔ |
| RN05b | Carona repetida é criada inteira ou não é criada (sem metade) | ✔ | (insert único) |
| RN06 | Pedido de lugar nasce "aguardando"; não pode duplicar, nem ser na própria carona | ✔ | ✔ |
| RN07 | Aceitar só até o número de lugares; carona lotada não recebe pedidos | ✔ | ✔ (com trava contra dois aceites ao mesmo tempo) |
| RN08 | Só o motorista responde; só pedidos pendentes; o passageiro não se aceita sozinho | ✔ | ✔ |
| RN09 | Recusado não pede de novo na mesma carona; quem cancelou pode | ✔ | ✔ |
| RN10 | Com lugar confirmado, não pede lugar em outra carona no mesmo dia e sentido | ✔ | ✔ |
| RN11 | Ao confirmar, os outros pedidos pendentes da pessoa (mesmo dia e sentido) e o pedido de carona dela são liberados | ✔ | ✔ |
| RN12 | Desistência libera o lugar na hora | ✔ | ✔ |
| RN13 | Carona cancelada some da lista, não recebe pedidos, não volta e não pode ser editada; o passageiro continua vendo o cancelamento | ✔ | ✔ |
| RN14 | Carona repetida: cancelar "só esta" ou "esta e as próximas" | ✔ | (mesmo `update`) |
| RN15 | Não se pede lugar em carona que já saiu | ✔ | ✔ |
| RN16 | Pedido de carona: horário coerente, não no passado, um por pessoa/dia/sentido, só o dono remove | ✔ | ✔ |
| RN17 | "Minhas viagens" reúne o que a pessoa dirige, onde pediu lugar e seus pedidos | ✔ | (consulta) |
| RN18 | Convite: o motorista oferece um lugar a uma pessoa; não ocupa lugar até ela aceitar; ao aceitar, valem as regras de confirmação (RN11) | ✔ | ✔ |
| RN19 | Só o motorista da carona convida; não na própria carona, nem lotada, nem para quem já está confirmado no horário; quem já tinha pedido lugar é confirmado na hora | ✔ | ✔ |
| RN20 | A pessoa dispensa o convite ou o motorista o retira; só quem foi convidado aceita; dá para convidar de novo | ✔ | ✔ |

## 5. Cenários de ponta a ponta (navegador, celular de 360 px)

| Cenário | O que é verificado | Resultado |
|---|---|---|
| E01 | Primeiro acesso: tela com Google, cadastro bloqueia sem WhatsApp, máscara aceita +55, entra no app | ✔ |
| E02 | Link do grupo abre a carona; pedir lugar; botão do WhatsApp do motorista correto; aparece "Aguardando" | ✔ |
| E03 | Motorista vê o número na aba, aceita; passageira vê a novidade destacada; o número some depois de visto | ✔ |
| E04 | Carona de 1 lugar: aceita um, o outro fica com o botão desativado; terceiro vê "Carona lotada" | ✔ |
| E05 | Oferecer: avisos de horário e ponto de saída; repetição cria 4 caronas; mensagem do grupo com link | ✔ |
| E06 | Segunda carona no mesmo horário é bloqueada com mensagem clara | ✔ |
| E07 | Motorista cancela avisando quantos estão confirmados; a passageira vê "Cancelada" e as opções | ✔ |
| E08 | Pedido de carona com horário errado é bloqueado; publicado, aparece para o motorista; "Oferecer lugar" sem carona no dia abre o formulário preenchido e gera o convite para o WhatsApp da pessoa | ✔ |
| E09 | Nome com código malicioso aparece como texto e não executa | ✔ |
| E10 | Link de carona inexistente mostra aviso amigável | ✔ |
| E11 | Caronas, Pedidos, Viagens, Perfil e Pedir cabem em 360 px sem rolar para o lado | ✔ |
| E12 | Quem já está confirmado não consegue pedir lugar em outra carona no mesmo horário | ✔ |
| E13 | "Como funciona" e "Instalar no celular" mostram o texto corrido, sem quebrar palavra por palavra | ✔ |
| E14 | "Pedir carona" e "Oferecer carona" aparecem lado a lado, sem rolar, nas abas Caronas e Pedidos, e abrem os formulários | ✔ |
| E15 | Pedir carona: as sugestões de horário preenchem o campo ativo ("A partir de" ou "Até"); depois do início, passam para o "Até" e desativam horários anteriores | ✔ |
| E16 | Criar conta com e-mail e senha: senha curta avisa; mostrar/esconder senha; perfil; chega no início | ✔ |
| E17 | Entrar: senha errada avisa e mantém o e-mail; senha certa vai ao início; sair volta ao login | ✔ |
| E18 | Esqueci minha senha: envia o link; o link abre "Crie uma senha nova"; a senha nova passa a valer | ✔ |
| E19 | Com confirmação de e-mail ligada: avisa para abrir o link; antes disso não entra; e-mail repetido avisa | ✔ |
| E20 | Convite: conta na aba Viagens; o link abre a carona com "Aceitar lugar"; aceito, fica confirmado e o pedido de carona some | ✔ |
| E21 | Motorista com carona no dia escolhe qual; quem já tinha pedido lugar é confirmado; convite pode ser retirado | ✔ |
| E22 | Link do convite aberto por quem não entrou: depois do cadastro, abre a carona do link | ✔ |

Todos os cenários também falham se aparecer qualquer erro no console do navegador.

## 6. O que a validação encontrou e foi corrigido

| Problema encontrado | Risco para a carona | Correção |
|---|---|---|
| Quando o motorista cancelava, a carona sumia sem aviso para quem estava confirmado | Passageiro esperando no ponto à toa | Carona cancelada continua em Viagens, riscada e com "Cancelada"; o detalhe explica e oferece alternativas (RN13) |
| Passageiro não tinha como saber que foi aceito sem abrir a carona | Pedido esquecido, lugar perdido | Número de novidades na aba Viagens e destaque na viagem (H09) |
| A pessoa podia ficar confirmada em uma carona e pendente em outras do mesmo horário | Motorista esperando passageiro que já foi com outro | RN10 e RN11 |
| Motorista podia publicar duas vezes a mesma carona (duplo toque ou engano) | Lista confusa, lugares duplicados | RN05 |
| Dava para pedir lugar numa carona que já tinha saído (nos 20 min em que ela ainda aparece) | Pedido sem resposta | RN15 e botão "Essa carona já saiu" |
| Motorista podia "aceitar" um pedido já recusado ou cancelado | Estados inconsistentes | RN08 |
| A prévia "vai criar N caronas" contava datas com horário já passado | Número diferente do que foi criado | Prévia desconta essas datas |
| Número colado com +55 era cortado errado | WhatsApp abrindo para número errado | Normalização do telefone (RN01) |
| Horário inválido gerava erro técnico do banco | Mensagem incompreensível | Gatilho valida antes e responde "Horário inválido" |
| Data e trajeto apareciam cortados em celular pequeno | Motorista aceitar sem ver qual carona | Texto quebra linha em vez de cortar |
| Sem internet, nada avisava | Pessoa achando que o app travou | Aviso de "Sem internet" e de "Conexão de volta" |

## 7. Limites conhecidos (próximos passos)

- **Notificações push:** hoje as novidades aparecem quando a pessoa abre o app; o WhatsApp é o canal de aviso imediato. Push no celular seria o próximo passo.
- **Editar carona:** para mudar horário ou lugares, o motorista cancela e publica de novo (os passageiros veem o cancelamento). É mais simples e evita mudar algo combinado sem avisar.
- **Telefone visível pelo banco:** a tela não mostra o número, mas qualquer usuário logado consegue lê-lo direto pelo banco. Para esconder de verdade, o telefone teria que ir para uma tabela liberada só depois do aceite.
- **Login real:** as telas de login com senha são testadas com um Supabase simulado (E16 a E19, `tests/fake-supabase.js`), e as regras do banco com o `schema.sql` de verdade. O envio dos e-mails (recuperar senha, confirmar conta) depende da configuração do Supabase (README).
