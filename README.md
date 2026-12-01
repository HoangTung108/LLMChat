# LLMChat Studio

Chat with your code and review changes in VS Code using FreeLLMAPI.

## Open a project

```sh
git clone https://github.com/HoangTung108/LLMChat.git
cd LLMChat
npm run chat -- "/path/to/project"
```

## Read and edit code

- Open a source file or select a region to give LLMChat editor context. Use **+** to add other files or the **Analyze project** skill to gather selected workspace excerpts.
- Ask for a change, then click **Review edit** on the proposal. VS Code opens a diff. Click **Apply edit** to apply it, then save the document.
- Edits require a trusted workspace. LLMChat applies a proposal only if the original excerpt matches exactly once and the file has not changed since the preview.

[MIT License](LICENSE)
