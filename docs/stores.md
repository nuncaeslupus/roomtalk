# Packages and store IDs

`pnpm package:stores` writes one file for each store in `packages/`. The ones for Chrome and Edge are the same.
Firefox also takes `source.zip`, because its reviewers build the extension again: `pnpm install && pnpm build --firefox`.

## Addresses for Google's sign-in

Google answers only to the addresses in the list of Roomtalk's client: Google Cloud, **APIs & Services**, **Credentials**,
the OAuth client, **Authorized redirect URIs**. The address has the ID of the extension in it, and each store gives its own.
Until its address is in the list, everything works in that browser except Google Drive.

| Copy | Address | State |
|---|---|---|
| Unpacked, in Chrome or Edge | `https://noalbaibfkhgkeniemhahcngibeoepic.chromiumapp.org/` | Already in the list. The `key` in `src/manifest.json` fixes it |
| Chrome Web Store | `https://<item ID>.chromiumapp.org/` | Already in the list. The item ID is in the dashboard |
| Edge Add-ons | `https://baghhdigfeblahppnaclcenhmafehghf.chromiumapp.org/` | Already in the list |
| Firefox Add-ons, and unpacked in Firefox | `http://127.0.0.1/mozoauth2/6b9743aeb9f9d352b033de3fcee70a3e5ab5116e` | Already in the list. It comes from the ID in `scripts/manifest.mjs`, which must never change |

- The slash at the end of the `chromiumapp.org` addresses is part of them. The one for Firefox has none.
- Firefox also has an `extensions.allizom.org` address, but Google wants proof of who owns it. Firefox accepts the
  `127.0.0.1` one in its place, and stops before anything is sent to it.
- For Edge, use the CRX ID (32 letters from a to p), not the store ID or the product ID.

## What Firefox tells the user

Firefox asks each extension what data leaves it. Roomtalk declares `websiteContent`: the answers of a chatbot go to the
other chatbots of the room, and to the user's Google Drive if it is connected. Nothing goes to the makers of Roomtalk.
