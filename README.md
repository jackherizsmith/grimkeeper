# Grimkeeper

A Storyteller's companion for running Blood on the Clocktower in person. The Storyteller keeps the Grimoire on their phone, and each player's phone shows only what their seat should know.

Live at https://grimkeeper.jackherizsmith.com (Cloudflare account "Default", pinned in `wrangler.jsonc`). The workers.dev address is turned off.

## Using it

**Storyteller.** Sign in with Google on the home page, start a game, pick a script, type in the players' names, then generate a random setup (or assign characters by hand) and deal. The hand-out screen shows one seat's QR code at a time; each player scans theirs. From then on the Grimoire tab is the paper Grimoire: characters, reminders, deaths, the night order with suggested information, nominations and votes. Tap a seat for its sheet: the character's ability is at the top, and each section (Character, Reminders, Life, history, Private message, Seat) is a collapsed accordion. The Day tab runs a timer from dawn, to help timebox discussion before nominations. When the game ends, a summary of each night and day is shown to the Storyteller and every phone. The app suggests when the game may be over; you confirm it. Your games are listed on the home page and open on any device you sign in on.

To play again with the same group, use "New game with these players" at the top of the Grimoire tab once the game has ended. Everyone already scanned in stays in; add, remove or reorder players in Setup, and only newcomers need a code.

**Players.** No account. Scan the seat code with the phone camera. At night the phone shows your character, private information and wake prompts; by day it shows nothing that could prove who you are. When the game ends, every phone plays a "Good wins" / "Evil wins" animation, then shows a summary of what happened, every character, the Demon bluffs and what information was false and why (Town tab).

Each character has an emoji avatar (`ICONS` in `src/shared/characters.ts`) instead of official artwork, which we can't use.

The signed-out home page shows "Are you a player?" first, with a random Trouble Brewing character card (the "Another" button cycles through all 22 without repeats, tracked per tab in `sessionStorage`), then "Are you a Storyteller?" with the sign-in button. Signed in, only the Storyteller card shows.

## Run it

```
npm install
npm run dev
```

Open the address wrangler prints for your network (e.g. `http://192.168.1.57:8787`), not `localhost`, so the join QR code works for phones on the same wifi. `npm run dev` rebuilds the front end on save (`vite build --watch` into `dist/`) and reloads the Worker.

Local sign-in goes through `/auth/dev?email=you@example.com` (see Storyteller accounts). Local and live games are stored separately.

## Deploy

Code lives at github.com/jackherizsmith/grimkeeper (private). Production deploys from `main` only, through GitHub Actions (`.github/workflows/ci.yml`):

1. Work on a branch and open a pull request into `main`.
2. CI runs the checks: `npm run typecheck`, `npm run fallow`, `npm run simulate` (780 games, about a minute, must report 0 problems) and `npm run build`.
3. Merge once they pass. The push to `main` runs the checks again and then `npm run deploy`, which updates https://grimkeeper.jackherizsmith.com.

`main` is protected by a repository ruleset: changes arrive only through pull requests whose `checks` job has passed, and force pushes and deletion are blocked. No approval is required, since there is one maintainer.

The deploy job uses the `CLOUDFLARE_API_TOKEN` secret in the GitHub `production` environment: a Cloudflare API token with the "Edit Cloudflare Workers" template, limited to the Default account. Create and rotate it yourself in the Cloudflare dashboard and set it with `gh secret set CLOUDFLARE_API_TOKEN --env production`; never paste it into chat or commit it.

Run the same checks locally before pushing:

```
npm run typecheck
npm run fallow
npm run simulate
```

`npm run deploy` still works from a laptop with `wrangler login`, for emergencies; anything deployed that way must still be merged to `main`, or the next merge overwrites it. It builds into `dist-deploy/`, so it can run while `npm run dev` is using `dist/`. Cloudflare keeps previous Worker versions (`npx wrangler versions list`, `npx wrangler rollback`).

### fallow

[fallow](https://fallow.tools/docs/) checks for unused files, exports, types and dependencies, duplicated code and complexity (`.fallowrc.json`; entry points are the Worker, the app and the simulator). Unused code and duplication must be zero. Complexity is gated against `.fallow-health-baseline.json`, which records the functions that were already over the thresholds: CI fails on any new function over the thresholds, but not on those. The gates are cyclomatic complexity (20) and cognitive complexity (15). The CRAP score is set to 420 in `.fallowrc.json` (the score of a 20-branch untested function), because with no coverage file fallow assumes every function is untested, which fails anything with five or more branches. Lower it if you add a coverage report (`--coverage`). CI runs fallow with `--fail-on-issues`: without it, the GitHub annotations format reports failures but exits 0. When you simplify one of them, refresh the baseline with `npx fallow health --save-baseline .fallow-health-baseline.json --baseline-mode identity` and commit it. Don't refresh it to hide a new finding. `npx fallow fix --dry-run` shows the safe automatic fixes.

After a deploy:
- Game logic in `src/shared/game.ts` runs in the Durable Object, so running games pick it up straight away.
- Phones keep the old front end until they reload. Anything new in the UI only appears after a reload.
- Stored game state is never migrated. A game started before a deploy is loaded as it was saved, so any new field on `GameState` or `Seat` must be read with a default (the code uses `state.prompts ?? []` and similar). Never rename or repurpose a stored field.
- New Durable Object classes need a new `migrations` entry in `wrangler.jsonc` (the next tag is `v3`). Never edit or remove an existing tag.

## Testing

`npx tsx scripts/simulate.ts [runsPerConfig] [scriptId]` (`npm run simulate` runs 20) plays seeded games of every script at every player count (5 to 15, Teensyville 5 to 6) through nights and days. The first argument is games per script and player count, so `20` is 780 games (about a minute) and `780` is about 30,000 (over half an hour). It covers setup, Fabled, phone answers, info checks, nominations, votes, executions and character changes, and checks invariants after every action:
- nothing private reaches a player's view (tokens, reminders, ledger, bluffs, other seats' characters or messages, the end-of-game reveal before the end)
- nothing identifying is shown by day
- no duplicate or contradictory reminders, and the dead keep no status reminders
- setup matches the distribution (including Baron, Godfather, Fang Gu, Vigormortis and Sentinel), the Drunk, Lunatic, red herring and bluffs are valid
- the night list drops the dead and never shifts mid-night, every choosing character has a working prompt, once-per-game abilities are used up
- suggested information for a sober, healthy player is never false or blocked
- nominations and votes outside the rules are accepted and every raised hand counts, only one vote is open at a time, executions kill and are recorded; nominations are refused at night and day-ability requests are refused at night
- Travellers (at setup and joining mid-game) are public, and exile votes use everyone's hand, spend no ghost votes and exile at the right threshold
- an Imp star pass adds the New Imp step straight after the Imp, the new Imp's phone shows the Imp, and a message is drafted for them
- only a working Spy at night gets the Grimoire on their phone, a sober Spy's is true, a drunk or poisoned Spy's shows the Storyteller's edits, and sobering them up works
- every waiting wake prompt reaches its player's phone, and the end-of-game summary is present and well formed
- any game that is over is flagged by the game-over check with the right winner, and nothing is suggested after the end

Failures print with their seed so they can be replayed.

What it does not prove: that the app's reading of each character is right (the info checker and the suggestion share the same rules code, so a consistent misreading passes), interactions the Storyteller resolves by hand, or character changes other than the Scarlet Woman. Targeted scenario tests with expected results taken from the official rules would close that gap.

When you add a field to `PlayerView`, add a leak check for it to the simulator if it carries anything private.

## Storyteller accounts

Storytellers sign in with Google; players never need an account. Each account's games live in its own `Account` Durable Object (keyed by the Google `sub`), which holds each game's Storyteller token, so a signed-in Storyteller can open their games from any device. Sessions are a signed cookie (`SESSION_SECRET`), with no session store. Each account can start at most 10 games an hour (`GAMES_PER_HOUR` in `src/worker/index.ts`, counted separately from the games list, so removing games doesn't reset it); games are kept indefinitely. Games started before sign-in existed are added to an account when its owner signs in on the browser that holds their token.

Secrets on the live Worker: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET`. Set or rotate them yourself with `npx wrangler secret put NAME`; never paste them into chat or commit them. Rotating `SESSION_SECRET` signs everyone out. The Google OAuth client allows the redirect URI `https://grimkeeper.jackherizsmith.com/auth/callback`; a new domain needs adding there.

Google won't redirect to a LAN address, so local dev signs in without Google: `.dev.vars` (git-ignored) sets `DEV_LOGIN=1` and a `SESSION_SECRET`, and `/auth/dev?email=you@example.com` signs you in. Never set `DEV_LOGIN` on the live Worker.

## How it fits together

- `src/worker/auth.ts`: Google sign-in and the session cookie.
- `src/worker/index.ts`: the Worker, one `Account` Durable Object per Storyteller, and one `Game` Durable Object per game (keyed by the 4-letter code). The game holds the state, applies Storyteller actions, and sends every WebSocket its own view. Players can only read and send requests; only the Storyteller token can change anything.
  - Public routes: `/auth/{google,callback,logout,dev}`, `GET /api/me`, `POST /api/games` (signed in), `/api/games/CODE/{st-token,claim,forget}` (signed in, owner only), `/api/games/CODE/join` and `/api/games/CODE/ws`.
  - `summary`, `verify` and `init` are internal to the Worker and never forwarded from outside.
- `src/shared/game.ts`: state, actions (`reduce`, `reducePlayer`) and `playerView`, which is the privacy boundary. Anything not in `PlayerView` never reaches a player's phone. Also the automatic bookkeeping: reminder expiry, kill marking, clearing effects on death or character change.
- `src/shared/characters.ts`: characters (abilities paraphrased), phone prompt settings (`PHONE_ACTIONS`), night order and the built-in scripts, including the Teensyville presets.
- `src/app/rules.ts`: Storyteller-only helpers: random setup and bluffs, the night step list, suggested night information and the check of edited information against the Grimoire, and the game-over check.
- `src/app/Storyteller.tsx`, `src/app/Player.tsx`: the two phone UIs. `src/app/main.tsx`: home page. `src/app/ui.tsx`: shared pieces (WebSocket hook, tokens, town circle, win animation).
- `scripts/simulate.ts`: the simulator.
- `.github/workflows/ci.yml`: checks on every pull request, and deploy on every push to `main`.

### Adding or changing a character

1. `characters.ts`: add it to `CHARACTERS` with its id from the official script tool, team, edition, ability, night reminders and reminder tokens. If it chooses at night, set `choose` and `effect`, and add any limits (e.g. `cannotChooseSelf`) to `PHONE_ACTIONS`. Add it to `FIRST_NIGHT_ORDER` / `OTHER_NIGHT_ORDER`.
2. `rules.ts`: if it gets information, give it an `INFO_KIND` and handle it in `trueFields`, `renderInfo` and `checkInfo`; otherwise add a case to `suggest`. If it changes setup, update `generateSetup` / `outsiderAdjustment`. If it works when dead, add it to `WORKS_WHEN_DEAD`. If it can end the game, update `gameOverCheck`.
3. `game.ts`: if its reminder wears off, add it to `REMINDER_EXPIRY`; if it protects from the Demon, `PROTECTED_CHARACTERS`; if its reminder should outlive it, `OUTLIVES_SOURCE`.
4. Run the simulator and play it through once locally.

## Rules decisions

Setup and information
- Demon bluffs are good characters not in play: Townsfolk first, then Outsiders. The Drunk, Lunatic and Marionette are only used as a last resort, because nobody can claim to be them. The Drunk is shown a Townsfolk that is not in play and not a bluff.
- Under 7 players, Minion and Demon info steps are skipped unless the Toymaker is in play.
- Demon bluff dropdowns only offer good characters on the script that aren't in play, shown to anyone (such as the Drunk's) or already in another bluff slot.
- The evil team on phones: giving evil their starting info (on their phone or the Storyteller's screen) also marks those players on the recipient's Town tab: Minions see the Demon and each other, the Demon sees the Minions and any Lunatic, evil Travellers see the Demon, and the Lunatic sees fake Minions. Other characters are never shown, only "Demon", "Minion" or "Lunatic". It's visible at night only.
- Those marks are what the player was told, not the live Grimoire (`state.knownTeams`), so a star pass, a character change or being the Lunatic never gives anything away. The Storyteller can change them on the night card or under "Evil players they know" on a seat, which is also how to mark the Demon for an evil Traveller who joins mid-game. With fewer than 7 players and no Toymaker the info steps are skipped, so nothing is marked.
- Travellers: "Add a Traveller" (Setup, or the Grimoire tab mid-game) adds a seat with a Traveller and the alignment you choose. The script's own edition's Travellers are listed first (Trouble Brewing: Thief, Bureaucrat, Gunslinger, Scapegoat, Beggar; Bad Moon Rising: Apprentice, Matron, Judge, Voudon, Bishop; Sects & Violets: Barista, Harlot, Butcher, Deviant, Bone Collector). Everyone sees a Traveller's character; only the Storyteller sees their alignment. They are outside the setup counts and the 2-alive rule. They are exiled rather than nominated (nominating one shows a note): anyone, alive or dead, can call for their exile, everyone may vote (dead players too, without spending a ghost vote), and they are exiled with votes from half of all players, rounded up (`exileThreshold`). An exile isn't a nomination or an execution.
- Suggested info is always the truth from the Grimoire. When the player is drunk, poisoned, or the Vortox is in play, the Storyteller gets a warning and edits the message before sending.
- Info characters use structured fields (players, character, number, yes/no). The night card checks them against the Grimoire live, allowing for anything that could misregister (the Spy and Recluse, alive or dead), and every message sent is written to a Storyteller-only ledger with the truth flag and why the player was unreliable at the time.
- The app guides the Storyteller and does not enforce the rules on what they tell players. Info that breaks the rules (false info to a sober, healthy player, or true info under a Vortox) gets a note and can still be sent. Only unfinished info, with a player or character missing, can't be sent.
- Fibbin lets one good player be given false info once per game. The night card says when it applies or has been used, and the ledger records the false info as "Fibbin"; marking that entry true gives it back. With a Spy or Recluse in the game, false info may be a misregistration instead, so the app leaves tracking Fibbin to the Storyteller.
- Every message the Storyteller sends is logged to the ledger. Messages the app can't check are marked true by default, or false when the recipient is drunk, poisoned or otherwise unreliable; the Storyteller can flip either. The end-of-game reveal shows players these flags, so they should be right before the game ends.
- The Spy sees the full Grimoire (characters, alignments where they differ from the team, reminders) on their phone's Town tab at night only; it disappears at dawn. A dead Spy loses it unless the Vigormortis kept their ability. While the Spy is drunk or poisoned, "The Spy's Grimoire" in the Storyteller's Grimoire tab lets you show a different character for any seat (`state.spyView`); a sober, healthy Spy always sees the truth, and a drunk or poisoned Spy never sees their own Drunk or Poisoned reminder. "Make them sober and healthy" removes their Drunk and Poisoned reminders and restores the true view.
- The Ravenkeeper (and anything else that learns a chosen player's character) keeps the player they chose fixed; the Storyteller changes only the character shown, so a false answer reads "D is the Imp", not "F is the Fortune Teller".

Privacy and phones
- Seats exist only because the Storyteller typed them into the Grimoire. There is no open joining: a phone gets in only with its seat's code.
- Seat codes are one-time claim tokens, separate from the session token. Claiming one issues a fresh session token and clears the claim, so a photographed QR is useless after use. The hand-out screen shows one code at a time and never shows the next one until the Storyteller taps for it.
- A new game with the same players restarts inside the same game (same code, seats and phone sessions), so nobody scans again and a sleeping phone catches up when it wakes. It keeps the script and clears everything else, including characters, Fabled, notes and the last game's summary. Travellers become ordinary players, to be given a character again. Removing a seat disconnects its phone. It is only accepted once the game has ended.
- By day a player's phone receives no character, alignment, private messages or night prompts (enforced in `playerView`, not just hidden), so nobody can prove who they are by showing their screen. Private messages sent by day arrive at nightfall; the Storyteller can show them on their own screen instead.
- Other players' tokens on a phone's circle are blank (no seat numbers). The circle is rotated so the phone's own seat is at the bottom, highlighted, with the seating order unchanged.
- Day abilities use one generic form for every player ("Use an ability": players plus text), so the form itself proves nothing. It is offered by day only (night abilities go through wake prompts); "Message the Storyteller" works day and night. The Storyteller's inbox shows the true and believed character with a hint.
- A request the server refuses gets a `rejected` reply with a reason, which the phone shows. A player can have at most 5 unhandled requests at once.
- At night the Storyteller can wake a player on their phone for any choosing character; the choice fills the night step, and the Storyteller still decides what happens.
- Once characters are dealt, Setup is hidden and the server refuses setup actions (script, seats, setup, bluffs, deal). Late scanners are handed codes from the Grimoire or a seat sheet.
- At the end every seat's true character and alignment, the Demon bluffs and the info ledger (text, truth flag, reason) go to every phone. Reminders, Storyteller notes and other players' private messages never do.

Nights
- Night wakes are one player at a time, in night order, because later steps depend on earlier ones (a Ravenkeeper learns only once the Demon has killed them).
- The night list leaves out the dead (except characters that work when dead, such as the Ravenkeeper, Sage, Moonchild, Sweetheart, Barber and Klutz, or anyone with the Vigormortis's 'Has ability'). Steps whose trigger didn't happen (no Ravenkeeper death, no Undertaker execution, a once-per-game ability already used) are greyed out and skipped by Next and Previous.
- Once-per-game night abilities (Courtier, Professor, Seamstress, Assassin) get 'No ability' automatically when used.
- Reminders update themselves on the server: a phone answer to a wake prompt applies the character's reminder (Poisoned, Safe, Master…) unless the actor is drunk or poisoned; short-lived reminders wear off at dawn or dusk (`REMINDER_EXPIRY`); and when a player dies or their character is changed, reminders their old ability placed on others are removed.
- A working Demon's kill marks the target to die at dawn, unless something could stop it (Safe or Protected, a working Soldier, Mayor, Fool or Sailor, a living Tea Lady, a Fang Gu jump, choosing themselves), in which case it is logged as the Storyteller's call. A drunk or poisoned Soldier, Mayor, Fool or Sailor has no protection, so the kill is marked. A drunk or poisoned Demon's kill does nothing. Zombuul, Po, Shabaloth, Minion kills, the Sailor's target and anything else needing judgement stay manual.
- A Demon choosing themselves is the Storyteller's call. Only the Imp passes on: when a working Imp chooses themself, the Imp step offers a button per living Minion. It marks the Imp to die at dawn, makes the Minion the Imp (ending their Minion ability's effects) and inserts a "New Imp" step straight after, where you wake them and send "You are now the Imp". The Night tab keeps your place when steps are added.
- The dead: at dawn, status reminders (Poisoned, Drunk, Safe, Protected, Mad, Cursed, Chosen, Survives execution, Cannot die) come off dead players, after night death triggers like the Ravenkeeper have resolved; Master and vote reminders stay because ghost votes still count. A dead or killed-tonight player's choice has no effect (unless the Vigormortis kept their ability), an effect on a dead target is left to the Storyteller, and a Devil's Advocate save records the execution without the death.
- Night kills are marked "dies at dawn" and only become public when the Storyteller starts the day.

Days
- Each player may nominate once per day (the Butcher may nominate again after the first execution) and be nominated once per day. Self-nomination is allowed. As in the official rules, the dead can't nominate but can be nominated. These are notes, not blocks: the Storyteller can run a nomination that breaks them, or one after the day's execution, and record a second execution.
- A dead player with no ghost vote left is dimmed on the vote card, but the Storyteller can still raise their hand. It counts, and is flagged in red.
- Starting the night needs the day's execution, or "No execution", to be recorded first.
- The Virgin: the first nomination of a real Virgin uses up the ability. If a Townsfolk nominated a working Virgin, the card offers "Execute" to record the nominator's execution immediately (the Spy may register as a Townsfolk, so that's the Storyteller's call). A drunk or poisoned Virgin, or a Drunk who thinks they're the Virgin, does nothing.
- The Butler: the vote card shows the Butler's Master and flags in red when a working Butler's hand is up without the Master's; a drunk or poisoned Butler votes freely. The app counts the hand either way: enforcing it is the Storyteller's call (set the hand to Down to discount it).
- Dead players show how they died in the Storyteller's Grimoire (☠ killed, ⚖ executed, with when), and on everyone's circle as a shroud with their ghost vote.

Game over
- The app spots when the game may be over (`gameOverCheck` in `rules.ts`) and shows a card for the Storyteller to confirm or dismiss with "Not yet": no Demon alive or in play, only 2 players alive with a Demon, a working Saint or good twin executed, a working Mayor with 3 alive and no execution, or a working Vortox with no execution. Travellers don't count. Cases that need judgement (Scarlet Woman, Imp star-pass, Zombuul, Mastermind, both twins alive) are listed on the card as things to check. The Klutz is left to the Storyteller.
- Ending the game plays a full-screen fade in the winning team's colour on every connected phone (with "You won" / "You lost" from each player's true alignment). It plays only at the moment the game ends, not when an ended game is reopened; tapping closes it.

Other
- Ids match the official script tool, so a script JSON can be imported. Characters outside the three base editions are reported as not yet available.
- `crypto.randomUUID` is unavailable on plain-http LAN addresses, so ids come from `crypto.getRandomValues`.

## Troubleshooting

- **A phone opens builds.jackherizsmith.com instead of Grimkeeper.** Before Grimkeeper had its domain, the propostas catch-all sent unknown `*.jackherizsmith.com` addresses to builds with a permanent (301) redirect, and browsers remember those. The server is fine. Open the address in a private tab, or clear the browser's data for jackherizsmith.com.
- **Sign-in fails.** Google only accepts the https address. `http://grimkeeper…` is served without switching to https; turning on "Always Use HTTPS" for the jackherizsmith.com zone in Cloudflare fixes that for every site on the domain.
- **"You've started 10 games in the last hour".** The per-account limit; it frees up as the hour rolls on.
- **A player's phone shows something stale after a deploy.** Ask them to reload.
