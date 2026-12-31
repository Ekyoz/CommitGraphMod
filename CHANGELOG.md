# Changelog

Versions follow [Semantic Versioning](https://semver.org). Before 1.0.0, a minor version may change settings or behavior.

## 0.1.1 (2026-12-31)

### Branches

- Press `…` on a branch to switch to it, start a new branch from it, rename it, delete it or copy its name. A remote branch can be brought here, or deleted on the remote.
- A delete always asks, and asks again when commits would be left on no other branch or tag. What was deleted can be made again from the list.
- Clean up in one go the local branches whose remote branch was deleted. A crossed-out cloud marks them.
- The branch list opens over the graph, and its button shows whether it is open.

### Commits

- An open commit shows its subject as a title, in full, with small icon buttons beside the author.
- Its message is laid out again: lines are joined, lists and code keep their shape. A long one opens with a press.
- Its files are grouped by folder, with an icon for what happened to each. A long list opens up to 1,000 lines, where it used to stop at 40 files.
- Branches and tags whose names are cut in the row are listed with their whole names.

### Fixed

- Commits with thousands of files, or hundreds of tags, fit in the pane.
- Opening another commit from under a long one no longer leaves the pane somewhere else.
- Scrolling through an open commit no longer loads older ones.
- In a narrow pane, the count of uncommitted files stays on one line.

## 0.1.0 (2026-12-31)

First official release.

- A live commit graph of the session's repo, in a pane beside the chat: branches, remote branches, tags, merges, HEAD and the uncommitted changes.
- Press a commit for its message and files, and a file for its diff. Copy the hash, add the commit to the prompt, or open it on GitHub, GitLab or Bitbucket.
- Show all branches, HEAD, or a single one. Search the whole history by message, author or hash.
- Older commits load while scrolling, up to the 5,000 most recent.
- The refresh button fetches every remote and drops the branches deleted there. Local branches stay.
- Opens by itself in a git repo, including in conversations the desktop app starts ahead of time.
- Settings for the language (English or French), the graph, the columns and the automatic fetch.
