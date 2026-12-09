# Bardic Inspiration tracker

A list of your party showing who has Bardic Inspiration. Tap a character to add or remove it, or press **🌙 Long rest** to clear everyone.
Everyone who opens the app sees the same state, refreshed every 3 seconds.

## Character images

Give an image URL when adding a character, or use the 🖼 button to change or remove it.
Only the URL is saved. Use a direct, long-lasting link to the image file (http or https).
If it doesn't load, the character's initial is shown. An HTTPS site such as Vercel needs HTTPS images.
The image host can see the IP address of everyone who views the app.

## OBS overlay

`/embed` is a view-only list with a transparent background that updates by itself, every 3 seconds by default.
The app has a **Copy OBS embed link** button for the whole party, and a 🔗 button on each character.
Over plain HTTP (other than localhost), the link is shown in a box to copy by hand.
If you've entered a passcode, copied links include it.

In OBS, add a **Browser** source and set the URL to `https://<your-app>/embed`.
Start with width 400 and height 600, then adjust to fit your party.

| URL | Result |
| --- | --- |
| `/embed` | Everyone, stacked |
| `/embed?layout=row` | Side by side, wrapping (try width 1600, height 200) |
| `/embed?show=inspired` | Only characters who have inspiration |
| `/embed?layout=row&show=inspired` | Both |
| `/embed?refresh=10` | Check for changes every 10 seconds (1 to 60) |
| `/embed?character=gruggle` | Only that character |
| `/embed?names=off` | Hide names, leaving the picture and ♪ |
| `/embed?ticker=off` | Never show ticker messages (see below) |
| `/embed?rest=off` | Never show the "Long rest" message (see below) |
| `/embed?background=00ff00` | Page colour (transparent by default) |
| `/embed?card=000000cc` | Colour of the box behind each name |

Colours can be hex **without** `#` (3, 4, 6 or 8 digits; 4 and 8 include opacity) or a name such as
`green` or `transparent`. Invalid colours are ignored. Names are white, so keep the boxes dark.

For `character`, use the full name or any part that only one character has (capitals don't matter).
Replace spaces with `%20`. To place characters separately, add one Browser source for each
(try width 400, height 90). With `show=inspired`, the source stays empty until they're inspired.
Renaming a character can break their link. Each source checks for changes on its own.

**Updates:** an open overlay checks its own files once a minute and reloads itself when a new version
has been deployed, so OBS sources don't need a manual refresh. (Overlays from before this feature
need one manual refresh first.)

**Ticker:** with `ADMIN_PASSCODE`, the unlocked main page has a message box. Pressing **Send** scrolls the
message across the overlay twice, below the characters. **Clear** stops it. Only overlays that are open
at the time see it. Overlays for a single character (`character=`) skip it unless you add `ticker=on`.
Without `ADMIN_PASSCODE`, anyone with the URL can send messages.

**Long rest:** when someone presses **🌙 Long rest**, open overlays show "Long rest: inspiration reset" for
about six seconds, below the characters. Like the ticker, only overlays open at the time see it, and
single-character overlays skip it unless you add `rest=on`. Use `rest=off` to turn it off.

If you set `APP_PASSCODE`, add it at the end: `/embed?layout=row#passcode=owlbear`
(percent-encode characters such as spaces, `&`, `+` and `%`).
The passcode also allows editing, so only share it with people you trust, and keep the URL off stream.

## Import and export

**Export JSON** downloads the current list. **Import JSON** replaces the shared list for everyone
(it doesn't merge), up to 30 characters. The file looks like this; `inspired` and `imageUrl` are optional:

    { "characters": [
      { "name": "Lyra", "inspired": true, "imageUrl": "https://example.com/lyra.png" },
      { "name": "Thorn" }
    ] }

## Docker

    docker compose up -d --build

Open http://localhost:3000, or http://<host-ip>:3000 from other devices.
State is kept in the `bardic-data` volume. `docker compose down -v` deletes it.

## Without Docker

    npm start     # saves to data/state.json
    npm test

## Vercel

1. Deploy this folder (`npx vercel`, or import the Git repo; set the root directory if needed).
2. In the project's Storage / Marketplace tab, add **Upstash Redis** and connect it to the project.
   This sets `KV_REST_API_URL` and `KV_REST_API_TOKEN` (the `UPSTASH_REDIS_REST_*` names also work).
3. Redeploy so the variables take effect (`npx vercel --prod`).

Preview and production deployments share state if they use the same database.
Set `STATE_KEY` to a different value per environment to separate them.

An open, visible tab makes about 1,200 requests (and Redis reads) per hour.
Compare that with your plan limits; raise `POLL_MS` in `public/app.js` to reduce it.

## Link to a soundboard (optional)

Set `SOUNDBOARD_URL` to a full `http://` or `https://` address to show a bottom bar linking to it.
Without it, there's no bar. With a passcode set, the address is only sent to people who enter it.
On Vercel, add the environment variable and redeploy. With Docker:

    SOUNDBOARD_URL=https://soundboard.example.com docker compose up -d

## Passcodes (optional)

With neither set, anyone with the URL can view and edit.

| Variable | What it locks |
| --- | --- |
| `ADMIN_PASSCODE` | Adding and removing characters, changing images, and importing |
| `APP_PASSCODE` | The whole app, including viewing and the OBS overlay |

With `ADMIN_PASSCODE`, anyone can still view, add or remove inspiration (including **Long rest**), copy embed links and export.
Press **🔒 Manage** to enter it. The browser remembers it until you press **🔓 Lock**.
Copied embed links never include it, and the overlay doesn't need it.

You can use either or both. The server enforces them. Use long, unique passcodes, because
the app doesn't limit guessing, and use HTTPS so they aren't sent in readable form.

    ADMIN_PASSCODE='use-your-own-several-random-words' docker compose up -d

On Vercel, add the environment variable and redeploy.
