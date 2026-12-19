# FrankenWerx fork of Spokarr

Fork of [BlugDeg/Spokarr](https://github.com/BlugDeg/Spokarr). This file and
`.github/workflows/frankenwerx-image.yml` exist only on `frankenwerx-deploy`.

## Branches

| Branch | What it is |
|---|---|
| `main` | Mirror of upstream `main`. Never commit to it. |
| `feature/*` | One change each, branched from upstream `main`. Each could become a PR upstream as is. |
| `frankenwerx-deploy` | What runs: upstream `main` + the feature branches merged in + this fork's image workflow. |

Current features:

- `feature/hardcover-key-scopes`: *My lists* names the scopes a Hardcover key needs.
- `feature/nzb-handover-setting`: SABnzbd / NZBGet option *Send the NZB file*: Spokarr downloads the
  NZB and hands over the file, for a client behind a VPN container. Default stays *send the link*.

## Image for Portainer

Every push to `frankenwerx-deploy` builds `ghcr.io/frankenwerx/spokarr:deploy` (plus `:sha-<commit>`
for a rollback). In the stack use `image: ghcr.io/frankenwerx/spokarr:deploy` and pull or redeploy
after a build.

## Pulling in upstream updates

```sh
git fetch upstream
git push origin upstream/main:main          # keep the fork's main a mirror
git switch frankenwerx-deploy
git merge upstream/main                     # conflicts, if any, are in the feature changes
git push origin frankenwerx-deploy          # builds the new image
```

To keep a feature branch ready for a PR, rebase it on upstream `main`:
`git switch feature/x && git rebase upstream/main && git push --force-with-lease origin feature/x`.

## Offering a feature upstream later

Open the PR from the `feature/*` branch, never from `frankenwerx-deploy`. Each feature leaves the
existing behaviour as the default, and none touches `CHANGELOG.md` (the maintainer writes it at release).
