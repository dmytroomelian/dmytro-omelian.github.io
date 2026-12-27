---
name: site-deploy
description: Complete and publish requested changes to domelian.com.
---

# Site deployment

For every requested site change in this repository:

1. Make the change and run a relevant check. Use Node 20, as the deployment workflow does. Run `npm ci` if local dependencies are stale, then run `npm run build` before publishing.
2. Review the diff and commit only files for this request. Leave unrelated local changes and untracked files alone.
3. Push the commit to `main`. The workflow in `.github/workflows/deploy.yml` publishes `build` to GitHub Pages at `domelian.com`.
4. Wait for the workflow to finish successfully, then verify the requested result on the live site. Report the commit and live result.

The user has authorized immediate deployment of requested site changes. Do not pause for routine deployment approval. If a check, push, workflow, or live verification fails, report the blocker accurately and do not claim the change is live.
