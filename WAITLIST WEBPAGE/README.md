# ArtEx Waitlist Webpage

Standalone static waitlist page for ArtEx.

## Files

- `index.html`: page markup.
- `styles.css`: premium dark UI and animations.
- `app.js`: scroll reveals, card tilt, and Supabase waitlist insert logic.
- `supabase-schema.sql`: waitlist table and insert-only anonymous RLS policy.

## Supabase Setup

1. Run `supabase-schema.sql` in your Supabase SQL editor.
2. In `app.js`, replace:

```js
const SUPABASE_URL = "https://YOUR_PROJECT.supabase.co";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";
```

with your public project URL and anon key.

Do not put a service-role key in browser code.

## Open Locally

Open `index.html` in a browser, or serve this folder with any static file server.
