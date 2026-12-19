<p align="center"><img src="public/logo.svg" width="96" alt="Spokarr logo"></p>

<h1 align="center">Spokarr</h1>

<p align="center">
  A request app for audiobooks, in the spirit of Seerr, for people who run Audiobookshelf.
</p>

<p align="center">
  <a href="https://github.com/BlugDeg/Spokarr/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/BlugDeg/Spokarr"></a>
  <a href="https://github.com/BlugDeg/Spokarr/actions/workflows/docker.yml"><img alt="Docker image" src="https://github.com/BlugDeg/Spokarr/actions/workflows/docker.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

<p align="center"><img src="docs/screenshots/demo.gif" alt="Discover, search, request and listen" width="900"></p>

## What it is

I share my Audiobookshelf server with family and friends. They kept asking me for books, and I kept
getting the wrong recording: another narrator, an abridged version, English instead of German. Spokarr
is what I wrote to stop doing that by hand.

Someone searches the Audible catalog, picks the edition they want and requests it. Spokarr looks for a
matching release on your indexers, sends it to your download client, moves the finished book into the
library and has Audiobookshelf scan it. Admins can approve requests first, as in Seerr.

It is aimed at servers with more than one listener. If you are the only one, you may not need it.

## About this project

I am not a professional developer. Spokarr is a hobby project and large parts of the code were written
with an AI coding assistant (Claude). I would rather say that up front than have you find out later.

What I do about it: every change comes with tests (`npm test`, a few hundred of them), there are no npm
dependencies at all, so nothing gets pulled in that I have not read, and the security-relevant parts are
described under [Security notes](#security-notes). If you find something that looks wrong, please open
an issue. I read all of them.

## How it differs from other tools

- You pick a recording, not a book. Narrator, abridged or unabridged and language come from the Audible
  entry, and every release is scored against it. An English release or a full-cast dramatization is not
  picked when you asked for a German reading.
- Every Audible store works (US, UK, DE, FR, IT, ES, JP and more). Release names in other languages are
  matched properly, umlauts included.
- People sign in with their Audiobookshelf account. There are no separate Spokarr accounts.
- It is one Node.js process with JSON files instead of a database, and it runs on a Raspberry Pi.

Readarr is built around books. Its metadata rarely knows narrators or editions, so getting a particular
recording is guesswork. If you already use [Chaptarr](https://github.com/Chaptarr/chaptarr) to manage
your library, Spokarr can sit in front of it as the request page, see
[Chaptarr as backend](#chaptarr-as-backend).

## Features

For listeners:

- Discover and search the Audible catalog of any store, with covers, narrators, length and series.
- Browse genres, add genre rows to Discover, hide genres you never want to see.
- Request a book with one tap and see where it is: pending, downloading with progress, available.
- Manual requests for books Audible no longer sells or never had (older readings, radio plays, CD
  editions). You enter title, author and narrator and pick the release from a list.
- Follow authors and series. New books show up on Discover or are requested automatically.
- Reading lists from [Hardcover](https://hardcover.app) ("Want to Read") or a Goodreads export.
- "Listen in Audiobookshelf" opens the finished book in your library.
- Works well on a phone and can be installed as a home-screen app. English and German interface.

For admins:

- Approval workflow with per-user permissions: request, auto-approve, manage requests.
- User list with roles and request counts, import of all Audiobookshelf users, invite links for people
  who have no account yet.
- Single sign-on (OIDC) through Authentik, Authelia, Keycloak, Pocket ID and others. Password sign-in
  stays available.
- Indexers through Prowlarr or added directly (Newznab). Usenet goes to SABnzbd or NZBGet, torrents to
  qBittorrent, Transmission or Deluge. Torrents keep seeding, the files are hardlinked or copied.
- Release matching on title, author, narrator, language, abridged or not, dramatizations and size per
  minute. "View releases" shows the score with its reasons and lets you pick by hand. The rules are
  listed under [How releases are scored](#how-releases-are-scored).
- Import to `Author/Title` with `metadata.json` and cover. Audiobookshelf scans and matches the book,
  and it is tagged "Requested by &lt;name&gt;".
- Chapters for releases with one file per track, from the files' title tags or from Audible when the
  runtime matches.
- Requests without a good release are searched again on a schedule, pre-orders wait for their release
  date, stalled downloads are detected and reported.
- Notifications through Discord and ntfy.
- A log in the settings, filterable, with keys and passwords masked, as a download for bug reports.
- All settings in the browser, each connection with a test button.

## Screenshots

| Discover | Book details |
|---|---|
| ![Discover page](docs/screenshots/discover.png) | ![Book details with approval](docs/screenshots/book.png) |
| **Requests** | **Users and invite links** |
| ![Requests with filters](docs/screenshots/requests.png) | ![User management with invite links](docs/screenshots/users.png) |
| **Prowlarr and indexers** | **Download clients** |
| ![Indexer settings](docs/screenshots/settings.png) | ![SABnzbd, NZBGet, qBittorrent and Transmission settings](docs/screenshots/settings-downloads.png) |
| **Notifications** | **Sign in with Audiobookshelf** |
| ![Discord and ntfy notifications](docs/screenshots/settings-notifications.png) | ![Sign in with your Audiobookshelf account](docs/screenshots/login.png) |
| **Manual request: pick the release** | |
| ![Manual request for an edition Audible no longer sells](docs/screenshots/manual-request.png) | |

<p align="center">
  <img src="docs/screenshots/mobile-discover.png" width="200" alt="Discover on a phone">
  &nbsp;
  <img src="docs/screenshots/mobile-book.png" width="200" alt="Book on a phone">
  &nbsp;
  <img src="docs/screenshots/mobile-requests.png" width="200" alt="Requests on a phone">
  &nbsp;
  <img src="docs/screenshots/mobile-invite.png" width="200" alt="Creating an account from an invite link">
</p>

## How it works

```
 Audible catalog ──► you pick an edition ──► Prowlarr / Newznab ──► scored releases
                                                                          │
 Audiobookshelf ◄── scan + match + tag ◄── import to Author/Title ◄── SABnzbd / NZBGet / qBittorrent / Transmission / Deluge
```

## Requirements

- [Audiobookshelf](https://www.audiobookshelf.org/) **2.26 or newer**, used for sign-in and as the library
- A download client: [SABnzbd](https://sabnzbd.org/) or [NZBGet](https://nzbget.com/) (usenet) and/or [qBittorrent](https://www.qbittorrent.org/) 4.1+ or [Transmission](https://transmissionbt.com/) 3.0+ or [Deluge](https://deluge-torrent.org/) 2.x / 1.3 with the web interface (torrents)
- Indexers: [Prowlarr](https://prowlarr.com/) and/or Newznab indexers with an audiobook category
- Docker, or Node.js 20+

## Installation

### Docker

Ready-made images for **amd64** (PC, NAS) and **arm64** (Raspberry Pi 4/5) are published to the GitHub
Container Registry:

| Tag | Meaning |
|---|---|
| `ghcr.io/blugdeg/spokarr:latest` | latest release |
| `ghcr.io/blugdeg/spokarr:0.16` | latest 0.16.x release |
| `ghcr.io/blugdeg/spokarr:edge` | current `main` branch |

```bash
docker run -d --name spokarr --restart unless-stopped \
  -p 5057:5057 \
  -v ./data:/data \
  -v /path/to/media:/media \
  -e LIBRARY_DIR=/media/audiobooks \
  -e PUID=1000 -e PGID=1000 \
  ghcr.io/blugdeg/spokarr:latest
```

### Docker Compose

```yaml
services:
  spokarr:
    image: ghcr.io/blugdeg/spokarr:latest
    container_name: spokarr
    restart: unless-stopped
    ports:
      - "5057:5057"
    volumes:
      - ./data:/data                 # settings, users, requests
      - /path/to/media:/media        # the disk with your downloads and your audiobooks
    environment:
      LIBRARY_DIR: /media/audiobooks # where Spokarr puts finished audiobooks
      PUID: 1000                     # the user that owns your media files
      PGID: 1000
```

```bash
docker compose up -d
```

**Updating:** `docker compose pull && docker compose up -d`. Your settings in `data/` are kept.

### Unraid

Until Spokarr is in Community Applications, install the template once. Open the Unraid terminal and run

```bash
wget -O /boot/config/plugins/dockerMan/templates-user/my-Spokarr.xml \
  https://raw.githubusercontent.com/BlugDeg/Spokarr/main/unraid/spokarr.xml
```

then **Docker → Add Container → Template: Spokarr**. Set *Media* to the share that holds both your
downloads and your Audiobookshelf library (e.g. `/mnt/user/data`) and *Library folder* to the
audiobook folder inside it (e.g. `/media/media/audiobooks`). Spokarr runs as `nobody:users` (99:100).

### Without Docker

```bash
git clone https://github.com/BlugDeg/Spokarr.git
cd Spokarr
DATA_DIR=./data LIBRARY_DIR=/path/to/audiobooks node server.mjs
```

### First start

Open `http://<host>:5057` and follow the setup:

1. **Connect Audiobookshelf**: enter its address as the Spokarr server reaches it.
2. **Sign in as an Audiobookshelf administrator.** You become the owner of Spokarr, and Spokarr creates
   its own API key in Audiobookshelf.
3. Under **Settings**, add your **download clients** (SABnzbd or NZBGet, qBittorrent, Transmission or Deluge), **Prowlarr** or Newznab
   **indexers**, and choose the Audiobookshelf **library**.

In your download clients, create the category Spokarr uses (default `spokarr`). Put the download folders
and the library on the **same disk**: usenet downloads are then moved instantly, and torrents are
hardlinked instead of copied. If a client runs in another container and sees the disk under another
path, set the **path mapping** for that client.

**Categories:** Spokarr searches category `3030` (Audio/Audiobook) by default. Some indexers file
audiobooks only under `3000` (Audio). Add it if a search finds nothing.

Other people can sign in right away with their Audiobookshelf accounts. Import them all under
**Users**, or send an **invite link** (**Users → Invite**) to people who have no account yet.

### Reverse proxy and HTTPS

To reach Spokarr from outside your network, put it behind a reverse proxy with HTTPS (for example
Nginx Proxy Manager, Traefik, Caddy or SWAG) on a **subdomain of its own** (e.g.
`https://spokarr.example.com`; a sub-path like `/spokarr` is not supported).

- Forward the subdomain to `http://<host>:5057`. No websockets or special headers are needed besides the
  usual `X-Forwarded-For` and `X-Forwarded-Proto`, which every proxy above sends by default.
- Set **Settings → General → Spokarr address** to the public address, so links in notifications and
  invite links point there.
- Spokarr trusts `X-Forwarded-*` only from private and loopback addresses (`TRUST_PROXY=auto`). Behind
  HTTPS the session cookie then gets the `Secure` flag, and sign-in limits apply per visitor instead of per
  proxy. Set `TRUST_PROXY=true` if your proxy has a public address, or `false` to ignore the headers.

Caddy example:

```
spokarr.example.com {
    reverse_proxy 192.168.1.10:5057
}
```

Nginx Proxy Manager: *Add Proxy Host* → domain `spokarr.example.com`, scheme `http`, forward host and
port `5057`; on the *SSL* tab request a Let's Encrypt certificate and enable *Force SSL*.

### Chaptarr as backend

If you manage your library with [Chaptarr](https://github.com/Chaptarr/chaptarr), Spokarr can hand
approved requests to it, like Seerr does with Sonarr and Radarr. Your household requests in Spokarr and
never sees Chaptarr; Chaptarr searches, downloads and imports.

1. **Settings → Download clients → Chaptarr**: address and API key (Chaptarr → Settings → General), then
   *Test*. Pick the audiobook root folder (ideally the folder of your Audiobookshelf library), the quality
   and the metadata profile, and save.
2. An approved request is looked up in Chaptarr by title and author (Chaptarr has its own book ids, not
   ASINs; companion books, summaries and box sets are skipped), added as a monitored audiobook and
   searched. Only that book is monitored, not the rest of the author's work.
3. Spokarr shows Chaptarr's queue progress. Once the book has a file in Chaptarr, Spokarr scans
   Audiobookshelf, matches the item to the requested ASIN and adds the "Requested by" tag. If Chaptarr
   sees the library under another path than Spokarr, set the path mapping in the Chaptarr card.

Which edition, language and format Chaptarr grabs is decided by its own profiles.

**Chaptarr as the indexer.** With no indexer and no Prowlarr set up in Spokarr, *View releases* searches
the indexers you have in Chaptarr (MyAnonamouse and the like) and shows what they have, with Spokarr's
own match score; releases Chaptarr's profiles would reject are listed and marked. *Download* has Chaptarr
grab the release you picked, with its own download client, and import it. A search term of your own is
not used here: Chaptarr searches by book. With an indexer or Prowlarr in Spokarr, a release picked by
hand goes through Spokarr's own download clients as before.

Chaptarr is in beta and its API is not documented yet; Spokarr was tested against Chaptarr 0.9.1000.

### Following and reading lists

Everyone has a **My lists** page.

- **Follow** an author or series from its page. Spokarr checks twice a day; new books appear in a row at
  the top of Discover. With *Request new books automatically* they are requested for you, through your
  normal approval, so without auto-approve an admin still decides. Admins can get a notification for new
  books (*Settings → Notifications → New book*).
- **Hardcover**: paste your API token from
  [hardcover.app/account/api](https://hardcover.app/account/api). Spokarr reads your “Want to Read” list
  every 6 hours. The token is stored in `data/users.json` and only used to read that list. The key needs
  the scopes `read:me:content`, `read:library` and `read:catalog:data`: without `read:library` Hardcover
  sends an empty list (“Connected – 0 books”, no error), without `read:me:content` it refuses the key.
- **Goodreads** ended its shelf RSS feeds in November 2026. Export your library instead (*My Books → Import
  and export → Export library*) and import the CSV on *My lists*. Only the “to-read” shelf is used; the
  file is read in your browser and only title, author and ISBN are sent to Spokarr.
- List entries are matched to Audible by title and author, in your content language first. Books that are
  not found are tried again once a week and can be searched by hand.
- With *Request my reading list automatically*, matched books are requested five at a time per run.

Requests without a good release are searched again every 12 hours (*Settings → General → Search again
every*, `0` turns it off). Books that are not released yet wait for their release date.

### Single sign-on (OIDC)

If your Audiobookshelf users sign in through an identity provider, Spokarr can do the same. The
Audiobookshelf accounts stay the source of truth.

1. At the provider, create an OIDC client (confidential, authorization code). Redirect URI:
   `https://spokarr.example.com/api/auth/oidc/callback`. Spokarr shows the exact address under
   **Settings → Audiobookshelf → Single sign-on**.
2. In that card enter the issuer URL (the address that serves `/.well-known/openid-configuration`, e.g.
   `https://auth.example.com/application/o/spokarr/` for Authentik), client ID and secret, then *Test* and
   save. The login page now shows *Sign in with …*.
3. Spokarr matches the person to the Audiobookshelf user with the same username (`preferred_username`,
   configurable), otherwise with the same verified email. People without an Audiobookshelf account are
   turned away: create the account first or send an invite link.

The first setup still needs the password sign-in of an Audiobookshelf admin (Spokarr creates its API key
with it). After that the password form can be hidden behind a link on the login page.

With *Go straight to the provider* on, signed-out visitors skip the login page and land at the provider
(not right after signing out, and not after a failed attempt, so there is no redirect loop). Add
`?autoLaunch=0` to the address (as in Audiobookshelf) to reach the password form, for example when the
provider is down: `https://spokarr.example.com/?autoLaunch=0`.

## Configuration

Everything is configured in the web interface and stored in `data/settings.json`.

| Environment variable | Purpose |
|---|---|
| `PORT` | Port of the web interface (default `5057`) |
| `DATA_DIR` | Folder for settings, users and requests (default `/data`) |
| `LIBRARY_DIR` | Folder where finished audiobooks are placed (default `/audiobooks`) |
| `PUID`, `PGID` | User and group Spokarr runs as (default `1000`; Unraid `99`/`100`). The data folder is handed to this user on start |
| `TRUST_PROXY` | `auto` (default): believe `X-Forwarded-*` from private addresses; `true` / `false` |
| `UPDATE_CHECK` | `false` turns off the check for new releases (one request to the GitHub API twice a day) |

All other variables in [`.env.example`](.env.example) are optional and only read on the very first start
to pre-fill the settings, which is handy for automated deployments.

### Permissions

| Permission | Allows |
|---|---|
| Request audiobooks | Request books. |
| Auto-approve | Requests are downloaded right away instead of waiting for an admin. |
| Manage requests | See all requests, approve or decline them and pick releases by hand. |

Admins have every permission and can change settings. Audiobookshelf administrators become Spokarr admins
on their first sign-in; everyone else gets the default permissions from **Settings → General**.

### How releases are scored

| Signal | Effect |
|---|---|
| Share of title words found in the release name | up to +60; below 75 % a release is never picked automatically |
| Narrator's name in the release | +25 |
| Release names the book's language / another language | +10 / −50 |
| Dramatization, full-cast or radio adaptation for a regular reading | −30 |
| Abridged release for an unabridged book | −25 |
| Implausibly small for the runtime | −30 |
| Torrent without seeders | −40, never picked automatically |
| No download client for the release type (usenet/torrent) | never picked automatically |

A release is picked automatically at 50 points or more. Everything else can be chosen under
**View releases**.

## Security notes

- Passwords are checked by Audiobookshelf and never stored. Sessions are random tokens in an
  `HttpOnly`, `SameSite=Lax` cookie; only their hashes are saved.
- Failed sign-ins are rate-limited (8 attempts per 15 minutes and IP).
- Single sign-on uses the authorization code flow with PKCE, state and nonce. ID tokens are checked
  against the provider's published keys (RSA, ECDSA, EdDSA; `none` and HMAC are refused), issuer,
  audience and expiry. The client secret is never sent to the browser.
- API keys are stored in `data/settings.json` with file mode `600` and never sent to the browser.
- Put Spokarr behind HTTPS (see [Reverse proxy and HTTPS](#reverse-proxy-and-https)) if you expose it to
  the internet.
- Invite links contain a random 192-bit token, expire after 1–30 days and can be limited to one use.
  Creating accounts needs the Audiobookshelf API key of an admin. The key Spokarr creates during setup
  has these rights. Sign-ups are limited to 10 per hour and IP.
- The only outside requests besides Audible, your indexers and download clients are the optional update
  check (GitHub API). There are no analytics and no fonts or scripts from other servers.

## Contributing

Bug reports, ideas and pull requests are welcome, see [CONTRIBUTING.md](CONTRIBUTING.md). Changes are
listed in the [changelog](CHANGELOG.md). Please report security problems privately, see
[SECURITY.md](SECURITY.md).

## Translating

Translations live in [`public/i18n.js`](public/i18n.js). Copy the `en` block, translate it and add the
language to `LANGUAGES`. Pull requests are welcome.

## Legal

Spokarr is a search and automation tool. It does not host, index or provide any content. You are
responsible for complying with the laws of your country and the terms of the services you connect.
Audible is a trademark of Audible, Inc. Spokarr is not affiliated with Audible, Amazon or
Audiobookshelf. Covers in the screenshots are shown for illustration and belong to their publishers.
Service icons from [dashboard-icons](https://github.com/homarr-labs/dashboard-icons) (Apache-2.0); the
logos are trademarks of their projects.

## License

[MIT](LICENSE)
