# Hebi

Contas divididas com histórico: quem deve o quê, a quem, e o que já foi pago.
Nada some ao pagar. Pagamentos totais, parciais e compensações viram registros.

Stack: **React + TypeScript (Vite)** no front, **Supabase** (Postgres, login e tempo real) no back, hospedagem na **Vercel**.

---

## Como o projeto está organizado (e por quê)

| Onde | O que faz |
|---|---|
| `supabase/schema.sql` | Tabelas, permissões (RLS) e as regras de dinheiro em funções do banco |
| `src/lib/` | Cliente Supabase, chamadas da API, cálculos (saldos, compensação) e o interpretador de texto |
| `src/components/` | Peças de interface: cartões, folhas, barra de abas |
| `src/pages/` | Telas: login, grupos, convite, pessoas, painel, ajustes |

**As regras de dinheiro moram no banco, não no app.** Lançar gasto, pagar, desfazer e compensar são
funções Postgres (`create_expense`, `add_payment`, `settle_pair`…). Cada uma roda numa transação só:
ou grava tudo, ou nada. É como um caixa de banco que só fecha a operação quando todas as vias
batem. Se a internet cair no meio de uma compensação, não sobra metade feita.

**Permissões por linha (RLS).** Cada pessoa só enxerga os grupos de que participa. Quem é *admin*
lança e quita, e quem é *member* só acompanha. O próprio banco barra o resto, mesmo que alguém
tente chamar a API por fora do app.

**Pagar não apaga.** "Pago" é calculado: soma dos pagamentos válidos ≥ valor da dívida. "Desfazer"
marca o pagamento como anulado (`voided_at`) em vez de apagar, e o banco não tem permissão de
`delete` em pagamentos.

**Grupos e convites.** Você cria um grupo ("Casa"), cadastra as pessoas e manda o link de convite.
Quem abre o link entra com o e-mail e escolhe quem é na lista. A partir daí, aquela pessoa do
grupo fica ligada à conta dela.

---

## 1. Supabase

1. Crie um projeto em [supabase.com](https://supabase.com) (região **South America (São Paulo)**).
2. **SQL Editor → New query**: cole todo o `supabase/schema.sql` e rode **uma vez**.
3. **Authentication → Sign In / Providers → Email**: deixe ativado.
4. **Authentication → Emails → Templates**: nos modelos **Magic Link** e **Confirm signup**, inclua o
   código no texto, por exemplo:

   ```html
   <h2>Seu código do Hebi</h2>
   <p style="font-size:28px;letter-spacing:4px"><b>{{ .Token }}</b></p>
   <p>Ou toque aqui para entrar: <a href="{{ .ConfirmationURL }}">Entrar no Hebi</a></p>
   ```

   **Por que o código?** No iPhone, o app instalado na tela inicial não compartilha a sessão com o
   Safari. Tocar no link abriria o Safari e o app continuaria deslogado. Digitando o código, o login
   acontece dentro do app.
5. **Authentication → URL Configuration**:
   - *Site URL*: o endereço da Vercel (ex.: `https://hebi.vercel.app`). Pode ajustar depois do deploy.
   - *Redirect URLs*: adicione `http://localhost:5173` e o endereço da Vercel.
6. **Project Settings → API**: copie a **Project URL** e a chave **pública** (*anon* ou *publishable*).
   Nunca use a `service_role` no front.

> O envio de e-mail padrão do Supabase tem um limite baixo por hora. Para você e poucas pessoas
> serve. Se o uso crescer, configure um SMTP próprio (ex.: Resend) em *Authentication → Emails → SMTP*.

## 2. Rodar no computador

```bash
cp .env.example .env.local   # preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm install
npm run dev                  # abre em http://localhost:5173
```

## 3. Publicar na Vercel

1. Suba a pasta para um repositório no GitHub.
2. Na [Vercel](https://vercel.com): **Add New → Project → importe o repositório**. O preset Vite é detectado.
3. Em **Environment Variables**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. **Deploy**. Depois, volte ao Supabase e confira se a *Site URL* e as *Redirect URLs* têm o domínio final.

Cada `git push` na branch principal publica uma versão nova sozinho.

## 4. Primeiro uso

1. Entre com seu e-mail e o código.
2. Crie o grupo (ex.: "Casa") com o seu nome.
3. Toque em **Adicionar pessoa** e cadastre a Bianca.
4. **Ajustes (engrenagem) → Compartilhar convite** e mande o link para ela.
5. Ela entra, escolhe "Bianca" na lista e passa a acompanhar. Para ela também lançar gastos, toque
   em **Tornar admin** nos Ajustes.

## 5. Instalar no iPhone

Abra o site no **Safari → Compartilhar → Adicionar à Tela de Início**. O ícone do Hebi já está
configurado (`public/apple-touch-icon.png`), e o app abre em tela cheia, sem barra do navegador.

## 6. Lojas de aplicativo (próximo passo)

O caminho mais curto é o **Capacitor**, que empacota este mesmo site num app nativo:

```bash
npm i @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
npx cap init Hebi br.com.hebi --web-dir=dist
npm run build && npx cap add ios && npx cap add android
npx cap open ios   # precisa de um Mac com Xcode
```

Custos e cuidados:
- **Apple:** conta de desenvolvedor por US$ 99/ano e um Mac (ou serviço de build na nuvem).
- **Google Play:** taxa única de US$ 25.
- A Apple costuma recusar apps que são "só um site embrulhado". Antes de enviar, vale adicionar algo
  nativo, como notificações de "Bianca registrou um pagamento" ou Face ID para abrir.
- No app nativo, o login por código já funciona sem mudanças.

---

## Mapa rápido do banco

```
groups ─┬─ members (pessoas do grupo; user_id liga à conta)
        ├─ expenses (o gasto: descrição, total, quem pagou)
        │    └─ debts (quem deve a quem, gerado do gasto)
        │         └─ payments (pagamento | compensacao; anulável, nunca apagado)
```
