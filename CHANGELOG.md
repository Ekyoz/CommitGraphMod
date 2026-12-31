# Changelog

Versions follow [Semantic Versioning](https://semver.org). Before 1.0.0, a minor version may change settings or behavior.

## 0.1.0 (2026-12-31)

First official release.

- A live commit graph of the session's repo, in a pane beside the chat: branches, remote branches, tags, merges, HEAD and the uncommitted changes.
- Press a commit for its full title, its message and its files by folder, and a file for its diff. Copy the hash, add the commit to the prompt, or open it on GitHub, GitLab or Bitbucket.
- Show all branches, HEAD, or a single one. Search the whole history by message, author or hash.
- Older commits load while scrolling, up to the 5,000 most recent.
- The refresh button fetches every remote and drops the branches deleted there. Local branches stay.
- Opens by itself in a git repo, including in conversations the desktop app starts ahead of time.
- Settings for the language (English or French), the graph, the columns and the automatic fetch.
