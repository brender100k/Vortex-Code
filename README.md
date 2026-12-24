# Vortex Code

Assistente de IA desktop para Windows com modo ligação por voz (esfera vermelha), blocos de código coloridos com download, painel flutuante com captura de tela, sistema de permissões, extensão para Chrome/Edge e build automático `.exe` via GitHub Actions.

## Build automático para Windows (`.exe`)

Ao publicar este repositório no GitHub (branch `main` ou `master`), o workflow **`.github/workflows/build-windows.yml`** roda automaticamente em `windows-latest` e compila:
- Instalador Windows NSIS (`Vortex-Code-Setup.exe`)
- Executável portátil (`Vortex-Code-Portable.exe`)

Para baixar o executável pronto:
1. Abra o repositório no GitHub.
2. Clique na aba **Actions**.
3. Selecione o último build **Build Vortex Code Windows (.exe)**.
4. Baixe o artefato **Vortex-Code-Windows-Executable**.

## Configuração do Login E-mail/Senha no Firebase

O Vortex Code não usa login Google. Para ativar cadastro, login e recuperação de senha:
1. Acesse o [Firebase Console](https://console.firebase.google.com/).
2. Abra **Authentication → Sign-in method**.
3. Ative **E-mail/senha** e salve.

## Extensão do navegador (Chrome / Edge)

Dentro do aplicativo, vá em **Configurações → Extensão** e clique em **Baixar extensão (.zip)**. Extraia a pasta, abra `chrome://extensions` (ou `edge://extensions`), ative o **Modo do desenvolvedor** e clique em **Carregar sem compactação**.
