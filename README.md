# PokeIdle Multi

Várias contas do [PokeIdle](https://pokeidle.io) numa janela só, cada uma num navegador isolado, para deixar todas farmando ao mesmo tempo. Roda no **Windows** e no **Linux**.

- **Cada conta tem seu navegador**, com cookies e dados salvos separados. Logar numa não afeta as outras, e o login fica salvo entre aberturas.
- **Abas como no Chrome**: "Todas" mostra a grade, e cada conta tem sua aba. Atalhos: `Ctrl+Tab` / `Ctrl+Shift+Tab` passam de aba, `Ctrl+1…9` vão direto para uma conta e `Ctrl+0` volta à grade. Dá para arrastar as abas para reordenar.
- **Não pausa em segundo plano**: as contas continuam rodando mesmo fora de vista ou com a janela minimizada.
- **Extensões do jogo**: se você tiver a extensão **"/hunt for PokeIdle"** (do Liang) instalada no Chrome, Chromium, Brave, Edge ou Vivaldi, o app copia ela e ativa em todas as contas. Para atualizar, use o menu **Extensões ▾**.
- **Guia**: painel lateral com o [pokeidleguide.io](https://pokeidleguide.io/#hunt).
- Pop-ups de login (Google, Discord) abrem com a sessão da própria conta. Se uma conta travar, ela recarrega sozinha. Também tem auto-recarregar opcional e uma opção para não deixar o PC dormir.
- Por conta: recarregar, voltar ao jogo, som, zoom (também `Ctrl + roda`), ver só ela, deslogar e remover. Duplo clique no nome renomeia.

## Download

Os arquivos ficam em **[Releases](https://github.com/jgmagnani/pokeidle-multi/releases/latest)**.

### Windows
Baixe `PokeIdle-Multi-…-windows-portable.exe` e abra. Não precisa instalar.

### Linux

**Arch / CachyOS / Manjaro**: pacote nativo:
```bash
sudo pacman -U PokeIdle-Multi-*-linux-x64.pacman
pokeidle-multi
```

**Qualquer distro**: AppImage:
```bash
chmod +x PokeIdle-Multi-*-linux-x86_64.AppImage
./PokeIdle-Multi-*-linux-x86_64.AppImage
```
Se reclamar de FUSE, instale o `fuse2` (`sudo pacman -S fuse2`) ou rode com `--appimage-extract-and-run`.

Também tem um `.tar.gz`: é só extrair e rodar `./pokeidle-multi`.

## Extensão /hunt

A extensão não vem junto: ela é de outro autor. Instale **"/hunt for PokeIdle"** pela Chrome Web Store num navegador baseado em Chromium (Chrome, Chromium, Brave…) e abra o PokeIdle Multi. Ela é copiada automaticamente. Para pegar uma versão nova, use **Extensões ▾ → Atualizar dos navegadores**.

Também dá para colocar qualquer extensão descompactada em **Extensões ▾ → Abrir pasta das extensões**.

## Onde ficam os dados

| Sistema | Pasta |
|---|---|
| Windows | `%APPDATA%\PokeIdle Multi` |
| Linux | `~/.config/PokeIdle Multi` |

Lá ficam `config.json` (contas e opções), os perfis de navegador de cada conta, as extensões e o `erros.log`.

## Desenvolvimento

```bash
npm install
npm start           # roda
npm run dist:linux  # AppImage, pacman e tar.gz em dist/
npm run dist:win    # .exe portátil em dist/
```

Para publicar uma versão, mude `version` no `package.json` e envie uma tag (`git tag v1.0.1 && git push --tags`). O GitHub Actions compila Windows e Linux e anexa tudo na release.

---

Projeto de fã, sem ligação com o PokeIdle. Verifique as regras do jogo sobre múltiplas contas.
