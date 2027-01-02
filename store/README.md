# Publish Joule on Google Play

**On hold since 2 January 2027.** Nothing was uploaded. Everything here stays ready for later; check Google's rules again first.

Everything that needs no sign-in is ready. The steps below are for the owner, or for an agent in the owner's browser. The owner types passwords, payment and identity data.

## Files

| What | Where |
|---|---|
| App bundle | `npm run aab` writes `android/app/build/outputs/bundle/play/app-play.aab` |
| Upload key | `~/.joule/` (two files). Not in the repository. **Keep a copy in a safe place.** |
| Texts | `listing.md`, English and Hebrew |
| Icon 512, feature graphic, 5 screenshots | `graphics/` |
| Privacy policy | https://github.com/ItaiAviad/joule/blob/main/PRIVACY.md |

## Steps

1. Open an account at play.google.com/console ($25, once), type "personal". Google checks the identity.
2. Create app: name from `listing.md`, English (US), App, Free.
3. Test and release > Testing > Closed testing: create a track, upload the `.aab`. Leave "Google generates the app signing key" on.
4. Add at least 12 testers by e-mail or a Google Group. They join through the link and stay for 14 days in a row. This rule is for personal accounts opened after 13 November 2023.
5. Main store listing: texts and pictures. Add the Hebrew translation. Contact e-mail: the owner decides which one; it is public.
6. App content: answers below.
7. After 14 days: Dashboard > Apply for production.

Each upload needs a higher version code. `npm run aab` counts the commits, so make a commit first.

## Answers for App content

| Form | Answer |
|---|---|
| Privacy policy | Link above |
| App access | All functions work without an account |
| Ads | No |
| Content rating | Category "All other app types", every question: No |
| Target audience | 13 and older; not made for children |
| News, government, financial features | No |
| Health apps | Nutrition and weight management; Activity and fitness (body weight). Not a medical device, no Health Connect, no research |
| Foreground service, exact alarms, all files | Not used |
| Advertising ID | Not used |

**Data safety.** Collects data: Yes, one type only. App activity > In-app search history: the barcode or the words of a food search go to public food databases. Collected, not shared (the user starts it), optional, purpose App functionality, encrypted in transit. Everything else (food log, weight, photos) stays on the device and is not declared. Deletion request: data is on the device only; uninstalling deletes it.

## Good to know

- The Play version has no "Fast start": Google allows a service in the background only for a few purposes.
- A phone with the version from `npm run phone` must uninstall it before the Play version fits, because the keys differ. First More > Backup and export, then restore the file in the Play version.
- Barcodes from Israel also use the web catalogs of Rami Levy and CHP. These are not official public services. They can change or object; the app then falls back to the other sources.
- American barcodes use USDA. Without a key of its own the app gets about 10 answers an hour. A free key from fdc.nal.usda.gov/api-key-signup goes into `.env` as `VITE_USDA_API_KEY` before `npm run aab`.
