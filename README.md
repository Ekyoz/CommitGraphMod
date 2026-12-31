# Commit graph

A pane for Claude Code desktop that draws the commit graph of a git repo and keeps it live, the way an IDE does. In English or French.

It shows the repo of the session's folder, and follows when the session moves to another one. It opens by itself in a git repo, unless the settings say otherwise. The `Commits` button under the text box opens and closes it, and `/commit-graph` opens it too. Outside a repo it shows nothing.

## Install

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `Ekyoz/CommitGraphMod`, then Add plugin.

At the prompt of a terminal session:

```
/plugin install commit-graph --marketplace Ekyoz/CommitGraphMod
```

From a shell:

```
claude plugin install commit-graph --marketplace Ekyoz/CommitGraphMod
```

## What it shows

- One continuous vector graph: a color per line, rings for merges, a double ring for HEAD, a dashed line to the uncommitted changes.
- Branches, remote branches and tags on their commits; author, hash and date as the width allows.
- New commits within about two seconds, with a short pulse where they land.

## What it does

- Press a commit: its message and its files with line counts, and buttons to copy the hash, add it to the prompt, or open it on GitHub, GitLab or Bitbucket.
- Press a file: its diff, in a pane of its own.
- Press the branch chip: go to HEAD, the commit you are on.
- Press the branch menu: all branches, HEAD, or one branch, with a filter to type in.
- Scroll down: older commits load as you go, up to the 5,000 most recent.
- Search the whole history by message, author or hash.
- The refresh button runs `git fetch --all --prune` and reads the repo again: branches deleted on the remote go, local ones stay. That fetch is the only command that writes to the repo; it runs when pressed, or on a timer if you set one.

## Settings

The button at the top right. They hold for every session.

| Group | Settings |
| --- | --- |
| General | language, open by itself, button under the text box, how often to look for changes, automatic fetch (off by default) |
| Graph | branches at start, order, row height, curved or straight lines, colors |
| Shown on the graph | remote branches, tags, uncommitted changes, avatars, author, hash, dates |
| Diff | lines around a change |

## How it works

While the pane is open, it runs `git status` and `git for-each-ref` every two seconds, or as often as set, without taking git's optional locks. It reads the log again only when one of the two changed. A slow repo is read less often. While the pane is closed, it only checks whether the session's folder is a repo, for the button.

Only the rows near the screen are drawn, so a long history scrolls like a short one.

| File | Holds |
| --- | --- |
| `hooks/register.tsx` | hooks, state, timer |
| `hooks/git.ts` | git calls and parsing |
| `hooks/layout.ts` | lanes and links, pure |
| `hooks/svg.ts` | the drawings |
| `hooks/view.tsx` | the graph |
| `hooks/reveal.ts` | bringing a commit to the middle of the pane |
| `hooks/screens.tsx` | the header, the branch list, the settings |
| `hooks/settings.ts`, `hooks/strings.ts` | the settings, and every word in both languages |

`claude plugin test <folder>` runs the tests. Nothing leaves the machine except what the refresh button asks of the repo's own remotes.

## License

[MIT](LICENSE)
