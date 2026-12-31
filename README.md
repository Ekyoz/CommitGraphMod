# Commit graph

A pane for Claude Code desktop that draws the commit graph of a git repo and keeps it live, the way an IDE does. In English or French.

It shows the repo of the session's folder, and follows when the session moves to another one. `/commit-graph` opens it; it also opens by itself in a git repo, unless the settings say otherwise. Outside a repo it shows nothing.

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="docs/graph-dark.png"><img src="docs/graph-light.png" width="560" alt="The pane: colored lines for the branches, their names on the commits, authors and dates"></picture>
</p>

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

| An open commit | The actions of a branch |
| :---: | :---: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/commit-dark.png"><img src="docs/commit-light.png" width="400" alt="An open commit: its title, author, message, and files with the lines added and removed"></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/branches-dark.png"><img src="docs/branches-light.png" width="400" alt="The list of branches, with the menu of one: switch, new branch, rename, copy name, delete"></picture> |

- Press a commit: its full title, who made it and when, its branches, its message, and its files by folder with line counts. Small buttons copy the hash, add it to the prompt, or open it on GitHub, GitLab or Bitbucket.
- Press a file: its diff, in a pane of its own.
- Press the branch chip: go to HEAD, the commit you are on.
- Press the branch menu: all branches, HEAD, or one branch, with a filter to type in. It opens over the graph, and a press beside it closes it.
- Press `…` on a branch for a menu: switch to it, start a new branch from it, rename it, delete it or copy its name. On a remote branch: get it locally, or delete it on the remote.
- Clean up in one go the local branches whose remote branch was deleted. A crossed-out cloud marks them.
- Scroll down: older commits load as you go, up to the 5,000 most recent.
- Search the whole history by message, author or hash.
- The refresh button runs `git fetch --all --prune` and reads the repo again: branches deleted on the remote go, local ones stay. It runs when pressed, or on a timer if you set one.

## What changes the repo

Only the fetch above, and the actions of a branch, each started by a press. Nothing is forced:

- A delete always asks. If commits would be left on no other branch or tag, it says how many and asks again. Afterwards the hash stays in the list, next to a button that makes the branch again.
- What is known here of the remote may be old, so before counting on its copy of a branch, it is asked with `git ls-remote`.
- A branch that moved since the question is kept. On the remote, `--force-with-lease` checks the same.
- The branch in use, here or in another worktree, cannot be deleted. Nor can the main branch of a remote, when git knows which one it is.
- Switching waits until Claude is done in this session. It is refused if it would leave behind commits made on no branch, or overwrite uncommitted changes.

## What it runs, reads and sends

It starts two programs, and no other:

- `git`, in the repo of the session's folder. To show the repo: `status`, `for-each-ref`, `log`, `show`, `diff`, `diff-tree`, `rev-parse`, `rev-list`, `remote` and `check-ref-format`. When you press a button for it: `fetch`, `ls-remote`, `branch`, `switch` and `push`. A fetch also runs on a timer, if you set one.
- `open` on macOS or `xdg-open` on Linux, with the web address of a commit, when you press the button that opens it there.

What it does with your data:

- **Reads:** what git says of the repo. That includes the names and emails of the authors; an email only picks the color of an avatar.
- **Keeps:** your settings and, for the automatic fetch, the folder of each repo with the time of its last fetch. Both stay on this computer.
- **Sends:** nothing of its own, and it has no server. Git talks to the remotes that the repo already has: to fetch, to ask whether a branch is still there before a delete, and to delete a remote branch or bring it back. A commit added to the prompt goes to Claude when you send the prompt.
- **Passwords and keys:** it reads none. Git signs in the way you have set it up. Where it would ask for a password, it fails instead.

It listens to two events of its own pane and passes them on unchanged: closing, so that a pane you closed does not come back by itself, and scrolling, to draw the rows near the screen and load older commits.

## Settings

The button at the top right. They hold for every session.

| Group | Settings |
| --- | --- |
| General | language, open by itself, how often to look for changes, automatic fetch (off by default) |
| Graph | branches at start, order, row height, curved or straight lines, colors |
| Shown on the graph | remote branches, tags, uncommitted changes, avatars, author, hash, dates |
| Diff | lines around a change |

## How it works

While the pane is open, it runs `git status` and `git for-each-ref` every two seconds, or as often as set, without taking git's optional locks. It reads the log again only when one of the two changed. A slow repo is read less often.

Only the rows near the screen are drawn, so a long history scrolls like a short one.

| File | Holds |
| --- | --- |
| `hooks/register.tsx` | hooks, state, timer |
| `hooks/git.ts` | what git is asked to show, and parsing |
| `hooks/branches.ts` | the git commands that change branches |
| `hooks/branch-acts.ts`, `hooks/branch-menu.tsx` | the actions of a branch: what they do, how they look |
| `hooks/layout.ts` | lanes and links, pure |
| `hooks/svg.ts` | the drawings |
| `hooks/view.tsx` | the graph |
| `hooks/commit.tsx`, `hooks/message.ts` | what opens under a commit, and its message in lines |
| `hooks/reveal.ts` | bringing a commit to the middle of the pane |
| `hooks/screens.tsx` | the header, the branch list, the settings |
| `hooks/settings.ts`, `hooks/strings.ts` | the settings, and every word in both languages |

`claude plugin test <folder>` runs the tests.

## License

[MIT](LICENSE)
