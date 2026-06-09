# AGENTS.md

Guidance for AI/code agents working in this repository.

## Project Context

This repo currently contains a dependency-free Node.js server and plain HTML/CSS/JS frontend for an artist-market MVP. The next requested direction is a premium ArtEx waitlist landing page.

ArtEx positioning:

- Main line: `Invest in your taste.`
- Required supporting idea: ArtEx lets people trade artist contracts based on taste, belief, artist momentum, and cultural signal.
- Product idea: ArtEx gives retail investors, music fans, and culture-aware people a chance at potential upside by trading artist price contracts tied to rising artists.
- Audience: retail investors, everyday music fans, pop culture followers, internet culture people, creators, concertgoers, and people who discover artists early.
- Emotional hook: the feeling of saying, `I knew them before they blew up.`
- Financial hook: if someone can spot talent before the world catches on, ArtEx gives their taste a chance to mean something bigger and potentially make money.

The page's only function is to collect waitlist emails and store them in Supabase.

## Repo Shape

- `api/server.js`: dependency-free Node HTTP server.
- `web/index.html`: static frontend entry.
- `web/styles.css`: frontend styles.
- `web/app.js`: frontend JavaScript.
- `engine/pricing.js`: existing pricing engine for the MVP.
- `tests/run-tests.js`: current test suite.
- `README.md`, `SPEC_v2.md`, `QUALITY_GATE.md`: product and quality documentation.

Prefer plain HTML, CSS, and JavaScript unless the user explicitly asks for a framework.

## Commands

Run the app:

```powershell
node api/server.js
```

Run tests:

```powershell
node tests/run-tests.js
```

Use `npm start` and `npm test` only as wrappers around the same commands.

## ArtEx Landing Page Requirements

Build a responsive waitlist landing page with:

- Sticky or semi-sticky dark blurred navigation.
- ArtEx wordmark.
- Nav links: `How it works`, `Taste + analysis`, `Join waitlist`.
- Cinematic hero with large headline on the left and animated product preview on the right.
- Primary CTA: `Join the waitlist`.
- Secondary CTA: `See how it works`.
- Labels: `Artist contracts`, `Music culture`, `Real analysis`, `Potential upside`, `Taste-backed`.
- Platform preview card that suggests artist contract momentum, cultural belief, and upward artist trend signals.
- Dedicated `Taste + analysis` section.
- Three-card `How it works` section.
- Premium `Why ArtEx` section.
- Waitlist form with email, optional name, and interest dropdown.
- Small risk note near the form, but avoid development-status wording.

Use this hero copy:

```text
Invest in your taste.
Trade artist contracts before the rest of the world catches on.
ArtEx gives retail investors, music fans, and culture-obsessed people a way to back rising artists through tradable artist contracts.
If you can spot talent before the world catches on, ArtEx gives your taste a chance to mean something bigger.
```

Waitlist form fields:

- `email`: required.
- `name`: optional.
- `interest`: required, one of:
  - `I want to trade artist contracts`
  - `I want to invest in music culture`
  - `I discover artists early`
  - `I follow pop culture closely`
  - `I am an artist`
  - `I want to partner`

Waitlist button:

```text
Join the waitlist
```

Success message:

```text
You're on the waitlist. We'll keep you updated.
```

Error message:

```text
Something went wrong. Please try again.
```

Disclaimer:

```text
Joining the waitlist stores your email for ArtEx updates. Artist-contract trading can involve risk and does not guarantee returns.
```

## Visual Direction

The page should feel:

- Dark, cinematic, and premium.
- Clean and uncluttered.
- Music-culture inspired.
- Pop-culture aware.
- Fintech-like, but not corporate or boring.
- Smooth, modern, and high-end.

Use:

- Near-black, charcoal, deep brown, or dark navy backgrounds.
- Rust orange, amber, soft gold, warm bronze, or muted copper accents.
- Large bold typography with generous spacing.
- Glassmorphism cards with subtle blur.
- Thin low-opacity borders.
- Rounded sections and cards.
- Minimal premium icons.
- Clean, mobile-friendly form design.

Animations should be elegant and slow:

- Moving gradient background glow.
- Floating glass cards.
- Fade-in on scroll.
- Button hover states.
- Subtle card lift or tilt.
- Animated signal bars in the platform preview.
- Soft pulsing glow around the main CTA.
- Real moving clean aesthetic animations throughout the page.
- Upward animated trend graphs for rising artists, inspired by the culture-market feel of sonotrade.io without copying its exact layout, copy, or assets.
- Smooth glowing chart paths that draw in over time.
- Mini artist cards floating around the hero graph.
- Moving signal bars for `Audience Growth`, `Fan Conviction`, `Cultural Signal`, and `Contract Demand`.
- Pulse or lift signal bars upward subtly, suggesting momentum without showing fake live data.
- A hero that feels like a live culture-market dashboard with upward artist trend graphs and clean animated contract signals.

Keep the page premium. Do not make it flashy, childish, overloaded, or noisy.

## Copy Themes To Use

Use these ideas naturally across the page:

- `Make your taste mean more.`
- `Trade the artists you believe in.`
- `Turn taste into potential upside.`
- `A market for taste.`
- `Make money if your cultural read is right.`
- `For retail investors who understand culture early.`
- `For music fans who know what is next before the charts do.`
- `Back the artists you believe in before everyone else does.`
- `You found them early. ArtEx helps you act on it.`
- `For the people who always know what's next.`
- `Culture moves before charts do.`
- `Great taste should have upside.`
- `Turn belief into backing.`
- `Discover the signal before the noise.`
- `Not just who is trending. Who actually has momentum.`
- `ArtEx combines artist analysis with your cultural instinct.`
- `If you knew the artist before they blew up, ArtEx is built for you.`
- `Stop watching culture from the sidelines.`

Taste section direction:

```text
You hear the artist before the charts do. You see the fanbase forming. You know when someone has it. ArtEx turns that cultural instinct into artist contracts you can trade as momentum builds.
```

Analysis section direction:

```text
Belief matters more when it is backed by signal. ArtEx looks at artist momentum, audience growth, community energy, release consistency, fan conviction, contract demand, and cultural movement to help people understand who is building real traction.
```

Why ArtEx direction:

```text
Great artists are usually felt before they are proven. ArtEx is built for retail investors and music fans who feel it first and want a chance to turn that read into potential upside.
```

## Product Preview Rules

The platform preview should look like an artist-contract signal dashboard. It may use fictional labels and illustrative visuals only. Do not show fake returns, exact fake investment numbers, guaranteed profits, financial projections, or fabricated live data.

Good labels:

- `Audience growth`
- `Release activity`
- `Community signal`
- `Cultural momentum`
- `Artist trajectory`
- `Belief signal`
- `Fan conviction`
- `Discovery timing`
- `Contract demand`
- `Taste read`
- `Market energy`

Hero preview animation direction:

- Show upward animated trend lines for rising artists.
- Use clean rising line graphs and glowing chart paths.
- Animate bars and signal indicators with subtle upward motion.
- Place small floating artist cards around the main graph.
- Use warm bronze, rust, amber, and muted gold glow accents.
- Make the preview feel like culture plus trading: a live culture-market dashboard, not a generic SaaS analytics card.

Make it clear that preview UI is illustrative/product preview, not fabricated live trading data.

## Supabase Requirements

Frontend code should insert into a Supabase table named `waitlist`.

Expected table:

```sql
create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text,
  interest text not null,
  source text default 'artex_landing_page',
  created_at timestamptz default now()
);
```

Use Row Level Security so anonymous users can insert records but cannot read, update, or delete records.

Suggested policies:

```sql
alter table public.waitlist enable row level security;

create policy "waitlist anonymous inserts"
on public.waitlist
for insert
to anon
with check (true);
```

Do not add public select/update/delete policies.

Do not hard-code private Supabase service-role keys in frontend code. Only use a public anon key in browser code, preferably configured through clearly named placeholders or environment/config instructions.

## Compliance And Wording Rules

The landing page can mention retail investors, artist contracts, real-money potential, a chance to make money, and potential upside. Keep the language exciting, but do not make guaranteed claims.

The landing page must not promise:

- early access
- investment access
- beta access
- allocations
- guaranteed returns
- guaranteed profits
- guaranteed opportunities
- real-time live data unless connected to a real source
- deposits, withdrawals, or live trading inside the waitlist page

Avoid these phrases entirely:

- `request early access`
- `guaranteed returns`
- `guaranteed profits`
- `risk-free`
- `sure thing`

Do not say:

- Any development-status disclaimer in visible page copy.
- Legalistic copy that distracts from explaining what ArtEx does.

Do not imply users will definitely make money. It is acceptable to say ArtEx gives retail investors and music fans a chance to make money, make it big, or access potential upside if their cultural read is right.

Do mention:

- real data
- analysis
- belief
- taste
- cultural signals
- fan conviction
- artist momentum
- artist contracts
- contract trading
- potential upside
- retail investors
- music fans

The waitlist only stores contact information for future updates.

## Implementation Notes

- Keep edits scoped to the requested landing page and waitlist flow.
- Preserve user changes in the working tree.
- Use `apply_patch` for manual edits.
- Avoid unrelated refactors.
- Keep copy clear, direct, emotional, and convincing.
- Maintain mobile layouts carefully; text must not overlap or overflow controls.
- If adding Supabase setup docs or SQL, keep secrets out of git.
- After frontend changes, run `node tests/run-tests.js` when feasible and manually inspect the page in a browser.
