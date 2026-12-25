# Vortex Code Bridge v1.3.0

Extensão oficial para **Opera GX**, **Google Chrome**, **Microsoft Edge** e **Brave** que conecta o navegador ao aplicativo desktop **Vortex Code**.

## Como instalar ou atualizar para v1.3.0

1. Baixe e extraia o ZIP em **Configurações → Extensão** (ou use a pasta `extension/` deste repositório).
2. Abra `opera://extensions` (Opera GX), `chrome://extensions` (Chrome), `edge://extensions` (Edge) ou `brave://extensions` (Brave).
3. Ative o **Modo do desenvolvedor**.
4. Se for a primeira instalação, clique em **Carregar sem compactação** e selecione a pasta `extension/`.
5. Se já tinha a versão 1.2.0 instalada, clique no ícone de **Recarregar** (seta circular) no card da extensão.

Quando o **Vortex Code** estiver aberto no Windows, o popup mostrará **"Conectado com o Vortex Code!"**.

## Novidades da versão 1.3.0
- **Aba dedicada de música**: guarda o ID da aba e reutiliza sempre a mesma (sem mexer nas suas abas pessoais e sem jogar o navegador para a frente sem necessidade).
- **Spotify Web completo**: pesquisa a faixa exata em `open.spotify.com`, clica no play do resultado correto, confirma que está tocando e avisa se não estiver logado.
- **Fallback na mesma aba**: se o Spotify Web falhar, toca no YouTube reutilizando a mesma aba para não tocar dois áudios ao mesmo tempo.
- **Controles rápidos**: pausar, continuar, próxima, anterior, aumentar/diminuir volume, mutar, repetir, voltar do começo e saber qual música está tocando.
- **Detecção da página e tempo por etapa**: troca esperas fixas por detecção real do DOM, limite de 10s por etapa e no máximo 1 nova tentativa.
- **Reconexão contínua**: keep-alive com `chrome.alarms` e aviso de versão no aplicativo desktop.
