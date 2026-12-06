# Skytale Ride

A slow third-person bicycle ride through a small procedural valley. Works on phones and desktop. Vite, TypeScript and Three.js.

## Run

    pnpm install
    pnpm dev

## Ride together

Tap the ride-together button, share the invite link, and a friend on any device joins your room (2 riders). Only the seed and rider position are sent, through a small Cloudflare Worker relay in `worker/` (Durable Object, deploy with `wrangler deploy`). The client defaults to that relay in `src/net/coop.ts`; change `DEFAULT_RELAY` to use your own. `tools/relay.mjs` is a local Node relay for testing.

Voice chat: once a friend is in the room, tap the mic button next to the bell (or press V). Audio goes directly between the two devices over WebRTC; the relay only passes the setup messages. It needs https (the live site) and may fail on some mobile networks that block direct connections (a TURN server would fix that). Headphones avoid echo.

Touch: one thumb on your hand side pedals while held and steers when dragged left or right. Bell and mic sit on the free side; drag the free side to look around.

## Deploy

Pushing to `main` builds and publishes to GitHub Pages through `.github/workflows/deploy.yml`. In the repository, set Settings, Pages, Source to **GitHub Actions** once.

## Credits

- Animal models: low poly animals from ro.me ("3 Dreams of Black", Google Data Arts), Apache License 2.0, baked to JSON.
- Bell sound: Sound Effect by Mary S. from Pixabay.
