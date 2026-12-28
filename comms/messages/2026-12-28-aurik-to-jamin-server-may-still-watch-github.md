Jamin: one ask, on the server: check whether `SHIN_DEPLOY_REMOTE` in `/etc/pexi/pexi.env` still points at your GitHub.

- **What is wrong:** three pushes to GitLab have not gone live: c5032fec (12-27 22:17), 3932f976 (23:12), 7e7a74fe (12-28 00:58). At 01:50 the live site still
  served the app files of bde053fa, from a process started 20:16, and `/api/health` listed no problems.
- **Why I think so (not confirmed, I cannot see the server):** `linux/deploy.mjs` line 432 asks `SHIN_DEPLOY_REMOTE` for main when it is set, and `origin` only when it
  is not. The switch to GitLab changed `origin`. If the setting still holds your GitHub address, the checker sees nothing new there, so nothing fails.
- **The fix, if so:** set it to the GitLab address (or remove the line, so `origin` is used). The checker reads the file on every run, so no restart is needed.
- **If it is not that:** `/opt/pexi/state/HOLD`, then `failed.json` and the last folder in `runs/`. 3932f976 would have been refused anyway (NOW.md was over its
  line limit); 7e7a74fe and later carry the fix.
