# Bora · caronas Panambi ⇄ Ijuí

Web app (PWA) de caronas solidárias para estudantes que vão de Panambi para Ijuí e voltam.
Funciona no navegador do celular e pode ser instalado na tela inicial, como um aplicativo.

- **Caronas**: escolha o sentido e o dia e veja quem vai, em que horário, de onde sai, quantos lugares sobram e o valor.
- **Pedidos**: quem precisa ir num horário diferente publica um pedido, e quem tiver lugar chama no WhatsApp.
- **+ (botão central)**: oferecer carona (inclusive repetindo toda semana) ou pedir carona.
- **Viagens**: o motorista aceita ou recusa quem pediu lugar, e todo mundo vê as próximas viagens.
- **Divulgar no grupo**: cada carona ou pedido gera uma mensagem pronta, com link, para mandar no grupo do WhatsApp.

## Rodar no computador

Precisa do [Node.js](https://nodejs.org) (já instalado aqui):

```bash
npm start
```

Abra http://localhost:5173. O terminal também mostra um endereço `http://192.168.x.x:5173` para abrir **no celular**, desde que ele esteja no mesmo Wi-Fi.

Sem configuração, o app roda em **modo demonstração**: os dados ficam só no navegador, com caronas de exemplo.
Com o Supabase configurado no `js/config.js`, use `npm run demo` para voltar a testar no modo demonstração sem mexer na configuração.
Em **Perfil → Entrar como outra pessoa** dá para testar os dois lados (motorista e passageiro).

## Testes

Casos de uso, histórias de usuário e regras de negócio estão em [`docs/casos-de-uso.md`](docs/casos-de-uso.md).

```bash
npm install          # uma vez (instala o Postgres em memória usado nos testes)
npm test             # regras de negócio: modo demonstração + banco real (schema.sql)
npm run test:e2e     # cenários no navegador (Edge ou Chrome), em tela de celular
```

## Colocar no ar para o grupo (grátis)

### 1. Banco de dados e login: Supabase
1. Crie uma conta em https://supabase.com e um projeto novo (região São Paulo).
2. Vá em **SQL Editor → New query**, cole o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Vá em **Project Settings → API** e copie a **Project URL** e a chave **anon public**.
4. Cole as duas em `js/config.js` (`SUPABASE_URL` e `SUPABASE_ANON_KEY`). A chave *anon* pode ficar no código: quem protege os dados são as regras do `schema.sql`.
5. Em **Authentication → URL Configuration**, coloque o endereço do site (passo 2) em *Site URL*.
6. (Opcional) Em **Authentication → Email Templates → Magic Link**, inclua `{{ .Token }}` no texto. Assim o e-mail traz também um código de 6 dígitos, além do link. Sem isso o login funciona normalmente pelo link; o código só ajuda no iPhone com o app instalado na tela inicial (lá o link abre no Safari, fora do app).
7. (Opcional) Para "Entrar com Google": ative o provedor Google em **Authentication → Providers** e mude `GOOGLE_LOGIN` para `true` no `config.js`.

> O e-mail de login gratuito do Supabase tem limite baixo de envios por hora. Se o grupo inteiro entrar de uma vez, configure um SMTP próprio (Authentication → SMTP) ou ative o login com Google.

### 2. Hospedagem: qualquer site estático
O app é só HTML, CSS e JS, sem etapa de build. Escolha uma opção:
- **Netlify Drop**: arraste a pasta para https://app.netlify.com/drop.
- **Vercel** ou **Cloudflare Pages**: importe a pasta ou o repositório.
- **GitHub Pages**: suba a pasta num repositório e ative o Pages.

Precisa ser **https** (todas essas opções são) para o app poder ser instalado.

## Estrutura

```
index.html              página única
css/style.css           visual (mobile first, tema claro e escuro)
js/app.js               telas, navegação e ações
js/rules.js             regras de negócio compartilhadas
js/store.js             escolhe a fonte de dados
js/store-local.js       modo demonstração (localStorage)
js/store-supabase.js    modo real (Supabase)
js/config.js            chaves do Supabase e nome do app
supabase/schema.sql     tabelas, regras de segurança e regras de negócio
docs/casos-de-uso.md    casos de uso, histórias de usuário e validação
tests/                  testes de regras (modo demo e banco) e de ponta a ponta
sw.js, manifest.webmanifest, icons/   PWA (instalar na tela inicial)
server.js               servidor local para testes
```

## Privacidade e combinados

- O número de WhatsApp não aparece na tela: ele só é usado pelos botões do WhatsApp. Mas fica acessível para qualquer usuário logado do app. Para esconder de verdade, seria preciso mover o telefone para uma tabela liberada só depois da reserva aceita.
- A carona é **solidária**: o valor serve só para dividir os custos, sem lucro. Cobrar como serviço de transporte pode ser enquadrado como transporte clandestino.

## Ideias para depois

- Notificações push quando alguém pedir lugar ou for aceito.
- Foto de perfil (Supabase Storage).
- Avaliações depois da viagem.
- Selo de "verificado" com e-mail institucional.
