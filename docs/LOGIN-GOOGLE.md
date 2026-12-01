# Configurar o login com Google (uma vez só)

O Turbine Hub só aceita a **conta Google da agência**. Depois do login, cada pessoa escolhe o próprio **perfil** e digita seu **código interno** (4 a 8 números).

## 1. Criar as credenciais no Google (≈5 min)

1. Entre em **console.cloud.google.com** com a conta Google da Turbine.
2. Crie um projeto (ex.: `turbine-hub`).
3. **APIs e serviços → Tela de consentimento OAuth**
   - Tipo: **Externo** → nome do app: `Turbine Hub` → e-mail de suporte: o da agência → Salvar.
   - Em **Usuários de teste**, adicione o e-mail da agência. (Não precisa publicar o app.)
4. **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**
   - Tipo: **Aplicativo da Web**
   - **URIs de redirecionamento autorizados**, adicione:
     - `http://localhost:8090/api/oauth2-redirect` (para testar no seu PC)
     - `https://SEU-DOMINIO/api/oauth2-redirect` (quando tiver o servidor)
5. Copie o **ID do cliente** e a **Chave secreta do cliente**.

## 2. Informar ao Turbine Hub

**No pacote do Windows:** copie `config.exemplo.bat` para `config.bat` e preencha:

```bat
set GOOGLE_CLIENT_ID=xxxxxxxx.apps.googleusercontent.com
set GOOGLE_CLIENT_SECRET=xxxxxxxx
set TURBINE_EMAILS=agencia.turbinetech@gmail.com
```

**No servidor (Docker/Coolify):** as mesmas três variáveis de ambiente.

Ao iniciar, o Turbine Hub liga o Google e libera **só** os e-mails de `TURBINE_EMAILS`. Qualquer outra conta Google recebe "Este e-mail não tem acesso".

> Alternativa sem variáveis: painel `/_/` → coleção **users** → ⚙ → **OAuth2** → ativar Google e colar as chaves; depois crie um registro em **users** com o e-mail da agência.

## 3. Primeiro acesso

1. Abra `http://localhost:8090` → **Entrar com a conta Google da Turbine**.
2. Tela "Quem está usando?" → **Adicionar perfil** para cada pessoa (nome, cor, funções, código).
3. Cada um clica no seu perfil e digita o código. O perfil fica lembrado naquele aparelho até clicar em **Trocar**.

## Limite importante

O Google só aceita login em **`localhost`** ou em **endereço `https://` com domínio**. Por isso, colegas acessando pelo IP do seu PC (`http://192.168...`) **não conseguem** entrar com Google. Para a equipe usar de qualquer lugar, suba o servidor (Docker + domínio com HTTPS — ver README).
