# LLMChat

LLMChat is a desktop VS Code extension by **Hwang**. It streams replies from FreeLLMAPI or a compatible API and keeps your chat beside your project.

## Quick start

Clone the repository, then open the project you want to chat about:

```sh
git clone https://github.com/HoangTung108/LLMChat.git
cd LLMChat
npm run chat -- "/path/to/your/project"
```

This opens a dedicated **Extension Development Host** window. Select **LLMChat** in its Activity Bar. Omit the project path to open the current folder. You can also open this repository in VS Code and use **F5 → Run LLMChat from source**.

## Connect to a model

1. Open **LLMChat → ⚙ → FreeLLMAPI**.
2. Choose **Open dashboard** to start the local router if needed, set up your providers, and get a unified API key.
3. Save the key in LLMChat Settings, then pick a model in the composer. You can also enter an existing Responses or Chat Completions API endpoint.

The default endpoint is `http://127.0.0.1:31415/v1/responses`. LLMChat starts the local router when a message needs it. Credentials are stored in VS Code SecretStorage by endpoint origin.

## Chat with your project

- Click **+** to attach up to five UTF-8 text files, each up to 32 KiB.
- Use chat history to reopen a conversation in the current workspace.
- Open **API quota** above the composer to see usage and any limits reported by the API.
- Select **Analyze project** in **Settings → Agent skills** to send a source inventory and selected excerpts from the trusted workspace to your configured endpoint.

## FreeLLMAPI runtime updates

LLMChat selects the official runtime for Windows x64, Linux x64, or macOS x64/arm64. It verifies the published SHA-256 checksum, checks for updates on activation and every six hours, and uses the staged version when the router next starts. You can also check manually in Settings. Other architectures can connect to an existing API endpoint. [FreeLLMAPI releases](https://github.com/tashfeenahmed/freellmapi/releases)

## Build and publish

```sh
npm ci
npm run check
npm run package -- --out llmchat.vsix
```

The **Publish LLMChat** workflow uses Marketplace Trusted Publishing. In [Marketplace publisher management](https://marketplace.visualstudio.com/manage/publishers/), authorize the workflow for publisher `Hwang` using owner `HoangTung108`, repository `LLMChat`, workflow `publish.yml`, and environment `marketplace`. Then run it from [GitHub Actions](https://github.com/HoangTung108/LLMChat/actions/workflows/publish.yml).

[MIT License](LICENSE)
