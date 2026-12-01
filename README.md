# LLMChat Studio

Chat with your code and review changes in VS Code using FreeLLMAPI.

## Open a project with npm

Install Node.js 22 or newer and make the VS Code command-line launcher available as `code`.
Run this in the project folder:

```sh
npm exec --yes --package=https://codeload.github.com/HoangTung108/LLMChat/tar.gz/refs/heads/main -- llmchat
```

npm downloads the GitHub archive and launches VS Code with LLMChat. Select **LLMChat** in the Activity Bar. To open a different project, add its path after `llmchat`. You can also use `npm run chat -- "/path/to/project"` or **F5** from a local checkout.

## Read and edit code

- Open a source file or select a region to give LLMChat editor context. Use **+** to add other files or the **Analyze project** skill to gather selected workspace excerpts.
- Ask for a change, then click **Review edit** on the proposal. VS Code opens a diff. Click **Apply edit** to apply it, then save the document.
- Edits require a trusted workspace. LLMChat applies a proposal only if the original excerpt matches exactly once and the file has not changed since the preview.

[MIT License](LICENSE)
