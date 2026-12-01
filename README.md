# LLMChat

LLMChat is a standalone local browser chat by **Hwang**. It runs with Node.js and FreeLLMAPI.

## Run locally

```sh
git clone https://github.com/HoangTung108/LLMChat.git
cd LLMChat
npm run chat
```

Use Node.js 22 or newer. The launcher opens a browser window and prints its loopback URL. Press Ctrl+C in the terminal to stop the chat server. To print the URL without opening a browser, run `npm run chat -- --no-open`.

LLMChat uses the configured environment key (`FREELMAPI_API_KEY` or `FREELLMAPI_API_KEY`) if available. Otherwise, enter the unified key under **Connection**, then click **Refresh models**. The entered key stays in the current page. LLMChat reuses FreeLLMAPI at port 31415 or downloads the appropriate official runtime on first use if the router is absent. Runtime downloads are verified against the release checksum. Supported downloads are Windows x64, Linux x64, and macOS x64/arm64.

The browser chat supports selecting models, streaming responses, stopping a response, and starting a new conversation in the current page. The prior VS Code integration remains in the source tree for development.

[MIT License](LICENSE)
