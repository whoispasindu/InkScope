# Rules for InkScope

InkScope is a free, open-source, private research app for Windows, Mac and Linux.

- [Plan.md](Plan.md) says what to build and in what order. Read the current phase before starting.
- [design/README.md](design/README.md) holds the approved screens and the shared style. Never code a screen before its design is approved.
- Write to the owner in plain, simple English.

## Branches and pull requests

1. Every phase gets its own new branch, made from the newest `main`: `phase-2-data-core`, `phase-3-worksheet`.
2. Commit small and push often to that branch. Never commit to `main`.
3. When every item of the phase in `Plan.md` is ticked and all checks pass, open one pull request to `main`. Say what was built, how it was tested, and what is not done.
4. The owner reviews and approves it. Never merge or approve a pull request, and never turn on auto-merge.
5. Start the next phase after the merge.
6. Never add a co-author line or "generated with" line to a commit or pull request.

## Code

- One job for each file, in the folder where it belongs:

| Folder | What goes there |
| --- | --- |
| `app/electron/` | Windows, menus, files, starting the Python engine |
| `app/src/` | The screens (React and TypeScript), one folder for each screen |
| `app/src/shared/` | Parts and helpers used by two or more screens |
| `app/tests/` | Tests of the app. `real-app/` uses the real window with mouse and keyboard. |
| `engine/` | Python: reading files, calculations, final figures |
| `latex/` | Our own build of the LaTeX program, and the LaTeX files that come with the app |
| `fixtures/` | Test data |
| `design/` | Design decisions |
| `spikes/`, `app/spikes/` | Old experiments. The app never uses code from here. |
| `reference/` | The original design and PRD. Read only. |

- Names say what the thing does: `readCsvHeader`, not `handleData` or `utils2`. React parts use `PascalCase`, TypeScript functions `camelCase`, Python `snake_case`.
- **No duplicate functions.** Search before writing a new one. If two places need the same code, move it to a shared file and use it from both.
- Do each calculation in one place only. The screen shows the engine's numbers and never calculates them again.
- Delete code that is no longer used. Do not leave old copies or commented-out code.
- Every calculation and file rule gets an automatic test. Fix failing tests before adding features.
- Ask the owner before adding a new package.

## Who does what

**Claude does:** planning, splitting the work, reviewing every change, and everything about security. Claude writes this code itself: `app/electron/`, the connection between app and engine, opening untrusted files, passwords and encryption, packages, and `.github/`.

**Gemini does most of the other coding**, through the `agy` command:

| Model | Use it for |
| --- | --- |
| Neon, `gemini-4-neon-high` | Bigger work: screens, engine features, difficult bugs |
| Hydrogen, `gemini-4-hydrogen-high` | Small, clear work: tests, simple parts, renaming, tidying |

How to give Gemini a task:

1. Commit first, so its changes are easy to see and undo.
2. Write a short task: the goal, the files it may change, existing functions to reuse, and how to know it is done. Ask it to follow this file and not to commit.
3. Run it from the project folder:

   ```bash
   agy -p "<task>" --model gemini-4-neon-high --mode accept-edits --sandbox --add-dir "$PWD"
   ```

4. Two tasks may run at the same time only if they touch different files.
5. Read the whole diff. Check for duplicates, wrong folders, unclear names, security problems and changes outside the task. Run the checks yourself; do not trust "tests pass" in its answer.
6. Fix it or send it back. Only Claude commits.

Never use `--dangerously-skip-permissions`. Gemini sends what it reads to Google, so never give it passwords, keys, or research data that is not public. If `agy` does not work, tell the owner.

## Checks before every commit

```bash
cd app && pnpm lint && pnpm test && pnpm build
cd engine && uv run pytest
```

After a change to a screen, also run `pnpm test:app` in `app/`. It uses the engine from `bash engine/package.sh`.

## Security

- The app works offline. No account, no tracking, and no internet use without asking the user.
- Treat every opened file as unsafe. Never run macros or code from it.
- Screens have no direct access to files or Python. They ask through `app/electron/preload.cjs`, and every request is checked.
- Never commit passwords, keys or private data.
