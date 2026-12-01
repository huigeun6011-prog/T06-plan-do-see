# Running the app on another computer (for example at home)

Never put real addresses, passwords or screenshots in git or in chat messages. The files below are private on purpose.

## What you need

1. **Node.js.** The working computer uses 24.22.1. The project pins no version (`engines` and `.nvmrc` are absent); other versions are untested.
2. **The code.** `git clone https://github.com/huigeun6011-prog/T06-plan-do-see.git`, then `cd T06-plan-do-see` and `npm ci`. Fonts (`app/fonts/`) and boss, item, doping, meso and badge images (`public/maple/`) are in the repository. A private repository needs a GitHub login on that computer.
3. **A `.env.local` file in the project folder** (it is git-ignored and must be created by hand):

   ```
   DATABASE_URL=              # Neon pooled connection string of the DEV branch
   DATABASE_URL_UNPOOLED=     # Neon direct (non-pooled) connection string of the DEV branch
   NEON_BRANCH=dev            # must be exactly dev
   ```

   Where to get the strings: Neon console, the project, branch `dev`, Connect. The pooled string has `-pooler` in the host; switching "Connection pooling" off shows the direct one. "Copy snippet" copies the password too. Or copy the whole file from `T06-dev/.env.local` on the working computer with a USB stick or a private channel (not a public chat or mail).
4. **Start it:** `npm run dev -- -p 3010`, then open http://localhost:3010/?edit=1 . The app talks to the cloud database, so the data entered earlier on `dev` is there.

## Optional

- **Full test suite (`npm test`):** also put `TEST_DATABASE_URL_UNPOOLED=` (the direct string of the `test` branch, on a different host than `dev`) and `TEST_NEON_BRANCH=test` into `.env.local`. The suite empties and refills the `test` branch. It refuses to run in a folder whose `.env.local` points at `production`. Keep the real, deployed data in a folder that has no test addresses.
- **Screenshot samples:** the recognizer tests need the game screenshots in `tests/private-fixtures/maple/` (git-ignored; names `scheduler-fhd.png`, `scheduler-fhd-2.png` ... ). Copy them over by hand; without them those tests skip.
- **Not needed:** Python, `scripts/maple-recognition/` (a separate experiment), a Vercel login.

## Safety rules

- `NEON_BRANCH` must stay `dev`. Never put the `production` address into a development `.env.local`: the dev server writes to whatever database the file points at.
- A push to `main` deploys the real site. Do not push from a computer used only for looking; ask first.
- Keep a copy of `.env.local` somewhere safe before deleting a worktree or a folder (once, a deleted worktree took the only copy of the dev addresses with it).
- Back up the real data by opening `/export` of the deployed site (a JSON file); once a week is enough.
