# LLMchat

LLMchat is a desktop VS Code extension by **Hwang** for chatting through FreeLLMAPI or a compatible API endpoint.

- Stream replies, attach UTF-8 text files, and reopen workspace chat history.
- Choose models and view API usage and quota from the chat composer.
- Manage the API endpoint, credential, and agent skills in the Settings editor.
- Use Analyze project to send a bounded inventory and selected source excerpts from a trusted workspace to the configured API.

## Run directly from the repository

Run `npm run chat -- <project-path>` from a clone to open the chat in a dedicated VS Code Extension Development Host. The project path is optional and defaults to the current folder. You can also open this repository in VS Code and press F5 to select **Run LLMchat from source**. A VSIX is only needed for distribution.

## Local FreeLLMAPI

Open **LLMchat → Settings → FreeLLMAPI → Start router**. LLMchat uses an existing FreeLLMAPI router on port 31415 if available, or downloads and starts the official desktop runtime. With the default local endpoint, sending a chat also starts the router if needed. Use **Open dashboard** to configure providers and get a unified API key, then save the key in LLMchat Settings. Keys are stored in VS Code SecretStorage.

The updater supports Windows x64, Linux x64, and macOS x64/arm64. It chooses the matching stable release from [FreeLLMAPI Releases](https://github.com/tashfeenahmed/freellmapi/releases) and verifies the published SHA-256 checksum. Updates are checked when LLMchat activates and every six hours thereafter. The staged version is selected on the next router start. You can also check manually from Settings. The local runtime requires a supported desktop environment. On other architectures, configure an existing compatible API endpoint.

## Build and publish

- Run `npm ci`, then `npm run check`.
- Run `npm run package -- --out llmchat-1.2.0.vsix` to create an installable package.
- To publish, authorize the GitHub workflow in the Visual Studio Marketplace publisher's Trusted Publishing policy for publisher ID `Hwang`. Then run **Publish LLMchat** from GitHub Actions. See the [VS Code publishing documentation](https://code.visualstudio.com/api/working-with-extensions/publishing-extension).

LLMchat is licensed under MIT. FreeLLMAPI is a separate [MIT-licensed project](https://github.com/tashfeenahmed/freellmapi/blob/main/LICENSE).
