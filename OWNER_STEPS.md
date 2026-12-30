# Owner steps

What only the owner can do, because it needs an account, money, an approval or a real device. Delete a
step when it's done. How releases work in general is in [RELEASE.md](RELEASE.md).

Commands marked `gh` ask for the value, so it never ends up in your shell history. The repos are public:
never write a secret, your IP address or your login email in a file.

## A. Database secrets

Set the three secrets for *Hosted migrations*, following
[One-time setup](https://github.com/MartinDreyer/pnb-database#one-time-setup) in the pnb-database README.
Then run **Show pending** once. It should say that nothing is pending.

## B. The generator on Cloudflare

Until step 7, GitHub keeps filling the weekly schedule, so there's no rush and nothing breaks halfway.
The Cloudflare account is the personal one (Gmail address).

1. **Enable Workers Paid** ($5 a month): Cloudflare dashboard → Workers & Pages → Plans. The container
   needs it. If you've never opened Workers before, also choose your `workers.dev` name there.
2. **Create the API token:** Manage account → Account API tokens → Create Token → custom. Permissions,
   both on Account level: **Workers Scripts: Edit** and **Containers: Edit**. Nothing else.
3. **Add the secrets** (one command for each):
   ```
   gh secret set NAME --env cloudflare --repo MartinDreyer/paintbynumbersgenerator-master
   ```
   | NAME | Value |
   |---|---|
   | `CLOUDFLARE_API_TOKEN` | The token from step 2 |
   | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare dashboard → Workers & Pages → Account ID |
   | `ADMIN_EMAIL` | The address you'll log in to the panel with |
   | `SUPABASE_URL` | `supabase.url` in `release.config.json` |
   | `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys: create a new secret key just for this |
   | `ANTHROPIC_API_KEY` | Optional: turns on the AI-written painting texts |
4. **Deploy:** generator repo → Actions → *Deploy to Cloudflare* → Run workflow, on `main`. Afterwards
   the address answers "The panel is closed": that's correct until step 5.
5. **Set up the login:** Cloudflare dashboard → Workers & Pages → `mestermaler-generator` → **Access** →
   *Protect this Worker behind Access* → **All traffic**. If asked, set up Zero Trust first and choose
   the Free plan. As policy, choose your Cloudflare account, or make one that allows only your address.
6. **Check it:** the panel opens after you log in with the `ADMIN_EMAIL` address, and it lists the
   schedule. In a private window without a login, it doesn't open. The first start can take a few minutes.
7. **Move the weekly fill:**
   ```
   gh variable set PUZZLE_FILL_HOST --body cloudflare --repo MartinDreyer/paintbynumbersgenerator-master
   ```
   Then run *Deploy to Cloudflare* again, because the Worker reads this when it's deployed. The next
   Monday, check that *Weekly puzzle fill* in GitHub is green. To go back, delete the variable and deploy again.
8. **Deploy automatically** after every merge to `main` from now on:
   ```
   gh variable set CLOUDFLARE_AUTO_DEPLOY --body true --repo MartinDreyer/paintbynumbersgenerator-master
   ```

## C. App Store release

1. **EU trader status**, early, because it can take weeks: App Store Connect → Business → Compliance →
   Digital Services Act → Trader. The company's phone and email become public in the EU.
2. **AdMob** (https://apps.admob.com):
   - Add an iOS app, "not listed yet", named MesterMaler. Put its App ID in `release.config.json` →
     `admob.iosAppId`.
   - Add three ad units: banner, interstitial, and rewarded (reward 3 `hints`). Put their IDs in
     `admob.banner`, `admob.interstitial` and `admob.rewarded`.
   - Privacy & messaging → European regulations → create a message in Danish and English with the
     "Manage options" button, and publish it. Without it the live app shows no ads.
   - Fill in the payment profile for De Kloge Ugler ApS.
3. **Review the paintings** in `release/contact-sheet.jpg` with
   [content-review.md](release/content-review.md). The age rating answers assume #8, #9 and #12 stay.
4. **Test on the iPad** with a TestFlight build: [IPAD_QA_CHECKLIST.md](IPAD_QA_CHECKLIST.md).
5. **Make the production build:** see [RELEASE.md](RELEASE.md#a-production-release).
6. **Fill in App Store Connect** → the app → 1.0, in English (UK) and Danish:
   - Texts from `release/app-store-listing.json`, screenshots from `release/screenshots/`.
   - Privacy, age rating, category and content rights from
     [app-store-listing.md](release/app-store-listing.md).
   - Price: free. Review information: no sign-in, and `reviewNotes` from the listing file.
   - Choose the build → Add for Review → Submit.

## D. Tidying up

- Generator repo → **Watch → Custom → Issues**, so `schedule-alert` issues reach you.
- Apple developer portal → Certificates: revoke the leftover *Apple Development* certificate that the first
  GitHub build made.
- Supabase → Project Settings → API Keys: disable the old `anon` and `service_role` keys once the
  TestFlight build works. Nothing uses them.
- Optional: Supabase Pro, for daily backups and so the project is never paused.

## E. Optional: the panel on mestermaler.deklogeugler.dk

Do this after part B. Cloudflare can only serve the subdomain if it runs the DNS for all of
`deklogeugler.dk`, which is with Dandomain today. The domain itself can stay registered where it is, but
**the website and email depend on every record being copied**.

1. In Dandomain, export or write down **every** DNS record: A/AAAA/CNAME (including `www` and the wildcard
   `*`), MX, and TXT (SPF, DMARC, DKIM such as `…_domainkey`, and verification codes).
2. Cloudflare → Domains → Onboard a domain → `deklogeugler.dk` → Free plan. Compare the scanned records
   with your list one by one and add what's missing. Scans often miss DKIM and other subdomains.
3. Set the website and mail records to **DNS only** (grey cloud), so nothing but the DNS changes.
4. Check the copy before switching. For each record, these two should give the same answer:
   ```
   dig +short deklogeugler.dk MX @ns.dandomain.dk
   dig +short deklogeugler.dk MX @<the nameserver Cloudflare gave you>
   ```
5. **Turn off DNSSEC first.** The domain has it on, and changing nameservers with it on makes the whole
   domain unreachable. Turn it off at the registrar, wait until `dig +short deklogeugler.dk DS` answers
   nothing, and then wait another day.
6. Change the nameservers at the registrar to Cloudflare's two. When Cloudflare says the domain is
   active, check the website, and send an email in each direction.
7. **If something is wrong,** change the nameservers back to `ns.dandomain.dk` and `ns2.dandomain.dk`. Keep
   the records at Dandomain for at least a week, so this works. DNSSEC can be turned on again in
   Cloudflare later.
8. Add **Zone → Workers Routes: Edit** and **Zone → Zone: Read** for `deklogeugler.dk` to the API token,
   delete any `mestermaler` record in Cloudflare's DNS, and switch the panel over:
   ```
   gh variable set CLOUDFLARE_CUSTOM_DOMAIN --body mestermaler.deklogeugler.dk --repo MartinDreyer/paintbynumbersgenerator-master
   ```
   Then run *Deploy to Cloudflare*. The `workers.dev` address stops working, and the login from part B covers
   the new one. Check both. To go back, delete the variable and deploy again.
