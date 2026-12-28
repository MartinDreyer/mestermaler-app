# App Store Connect answers

Text for the product page lives in [app-store-listing.json](app-store-listing.json)
(checked against Apple's limits by `node scripts/check-listing.js`). Screenshots
(13-inch iPad, 2064 × 2752, JPEG without alpha) are in `release/screenshots/en` and
`release/screenshots/da`; regenerate them with `npm run cap:sync:testflight && node scripts/screenshots.js`.

- **Primary language:** English (UK). Add Danish as a second localization.
- **Category:** Games → Puzzle (secondary: Entertainment).
- **Price:** Free. No in-app purchases in 1.0.
- **Privacy policy URL:** `urls.privacyPolicy` in release.config.json.
- **Support URL:** `urls.support` in release.config.json (the page shows the contact email, address and CVR).
- **Copyright:** `2026 De Kloge Ugler ApS`.
- **Content rights:** "Yes, it contains third-party content, and I have the rights": public-domain works from SMK, released as CC0 through SMK's open API.

## App Privacy ("nutrition label")

Based on what the code sends (see the privacy policy) and Google's disclosure for the
Google Mobile Ads SDK (https://developers.google.com/admob/ios/privacy/data-disclosure, as
of SDK 13.12.0). Recheck that page and the SDK's privacy manifest before submitting.

**Do you or your third-party partners collect data from this app?** Yes.

| Data type | Collected by | Purposes | Linked to the user | Used for tracking |
|---|---|---|---|---|
| Location → Coarse location | AdMob (derived from IP) | Third-party advertising | No | Yes |
| Identifiers → Device ID (IDFA, only with tracking permission) | AdMob | Third-party advertising, Analytics | No | Yes |
| Usage data → Advertising data | AdMob | Third-party advertising, Analytics | No | Yes |
| Usage data → Product interaction | AdMob | Third-party advertising, Analytics | No | Yes |
| Diagnostics → Crash data | AdMob | Analytics, App functionality | No | No |
| Diagnostics → Performance data | AdMob | Analytics, Third-party advertising | Yes (Google calls it "user-associated") | No |

Not collected: contact info, health, financial info, contacts, user content, browsing or
search history, purchases, sensitive info. Supabase and SMK receive the IP address with
each request only to serve it (short-lived server logs), which Apple doesn't count as
collection.

## Age rating

Answers for Apple's age-rating questionnaire, based on [content-review.md](content-review.md):

| Question | Answer |
|---|---|
| Parental controls / age assurance | No |
| Unrestricted web access | No |
| User-generated content, messaging or chat | No |
| Advertising | Yes (AdMob; not targeted at children) |
| Cartoon or fantasy violence | None |
| Realistic violence | Infrequent/Mild (classical battle and myth scenes, e.g. *Samson and the Philistines*, *Valkyries*) |
| Sexual content or nudity | Nudity: Infrequent/Mild (classical, non-sexual, e.g. *The Wounded Philoctetes*). Sexual content: None |
| Profanity, horror, drugs, alcohol, tobacco, gambling, contests, medical | None |
| Made for kids | No |

If you remove the flagged paintings (#8, #9, #12) before launch, answer *None* for nudity
and violence. Future weekly paintings are random SMK paintings, so keep the "Infrequent"
answers to stay covered.
