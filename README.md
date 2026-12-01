# LLMChat

LLMChat is a VS Code chat for reading and editing code in the open workspace. It runs directly from this repository with Node.js 22 or newer.

## Open a project

```sh
git clone https://github.com/HoangTung108/LLMChat.git
cd LLMChat
npm run chat -- "/path/to/project"
```

Select **LLMChat** in the Activity Bar of the new VS Code window. Omit the path to open the current folder, or press **F5** in the repo and select **Run LLMChat from source**. No VSIX is required.

## Read and edit code

- Open a source file or select a region to give LLMChat editor context. Use **+** to add other files or the **Analyze project** skill to gather selected workspace excerpts.
- Ask for a change, then click **Review edit** on the proposal. VS Code opens a diff. Click **Apply edit** to apply it, then save the document.
- Edits require a trusted workspace. LLMChat applies a proposal only if the original excerpt matches exactly once and the file has not changed since the preview.

## Graphics skills

In **Settings ? Agent skills**, select **Build 2D graphics** for SVG, Canvas, or Unity 2D, or **Build 3D graphics** for Unity, Three.js, or Blender Python. These skills guide the model to generate code and integration steps for the current project. Review proposed file edits in VS Code.

## FreeLLMAPI

In **LLMChat → Settings → FreeLLMAPI**, open the dashboard to configure providers and copy a unified API key. Save it in Settings, or use the existing `FREELMAPI_API_KEY`/`FREELLMAPI_API_KEY` environment variable with the default router. Sending a chat to the default endpoint starts the router if needed.

The optional `npm run chat:browser` launcher opens a browser-only chat. It has no workspace editor access.

[MIT License](LICENSE)
