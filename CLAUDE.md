# Working on this repository

- Start with [docs/code-guide.md](docs/code-guide.md): how the keeper check works, where things are, and where to start for common changes.
- Before you finish a change, reread the parts of that guide it touches, and update them in the same pull request if they are no
  longer true. A test catches names that are gone, not explanations that have become wrong. Take most care with "How the keeper check
  works" and "What the check can't promise": players read those to decide whether to trust the site.
- Keep the guide short. It explains what a reader can't get from a file's own first comment.
- Before changing a setting, its default or what it means, read [docs/compatibility.md](docs/compatibility.md).
- When a change touches tapping, typing, focus or copying, put the list under "Trying it on a real iPad and phone" in the guide into the
  pull request, and ask for it to be tried before merging.
