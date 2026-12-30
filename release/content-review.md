# Content review: hosted paintings

Generated 2026-12-28 from the hosted project with only the publishable key. The image is
[contact-sheet.jpg](contact-sheet.jpg), numbered in schedule order (the number the app shows).

Flagged by eye from the contact sheet. Please look at the full images of the flagged
ones before answering Apple's age-rating questions (see `release/app-store-listing.md`).

**Summary for the age rating:** classical art with non-sexual nudity (#8, #9, possibly #12).
No sexual content, violence beyond classical battle/myth scenes (#8, #12), or anything else
Apple's questionnaire asks about. Answer "Infrequent/Mild" for *Nudity or sexual content*
if you keep #8/#9/#12, otherwise "None".

| # | When | From | Title | Artist | SMK no. | Flag |
|---|---|---|---|---|---|---|
| 1 | archive | 2026-08-10 | Papirius and his Mother | Nicolai Abildgaard | KMS1707 |  |
| 2 | archive | 2026-08-17 | View of the Bay near the Copenhagen Limekiln Looking North. A Quiet Summer Afternoon | Christen Købke | KMS1700 |  |
| 3 | archive | 2026-08-24 | The Starboard Battery and the Deck of the Corvette "Najaden" | C.W. Eckersberg | KMS2060 |  |
| 4 | archive | 2026-08-31 | A Croft at Lodskov near Vognserup Manor. Study | Johan Thomas Lundbye | KMS4582 |  |
| 5 | archive | 2026-09-07 | View of Copenhagen seen from Dosseringen | Christen Købke | KMS1745 | **Poor source image**: the photo includes the frame, a grey card and a colour chart. |
| 6 | archive | 2026-09-14 | Niels Klim thinks he hears the Deacon when he is awakened by a Bull | Nicolai Abildgaard | KMS593 |  |
| 7 | archive | 2026-09-21 | Langebro, Copenhagen, in the Moonlight with Running Figures | C.W. Eckersberg | KMS7284 |  |
| 8 | archive | 2026-09-28 | Samson and the Philistines | Carl Bloch | KMS830 | **Partial nudity**: a man in a loincloth, bare torso and legs. Classical violence (a captive). |
| 9 | archive | 2026-10-05 | The Wounded Philoctetes | Nicolai Abildgaard | KMS586 | **Nudity**: a fully nude man, seen from the side and behind (no genitals visible). Artistic, non-sexual. |
| 10 | archive | 2026-10-12 | Pont Royal in Paris. Sketch | David Jacobsen | KMS3405 |  |
| 11 | archive | 2026-10-19 | Portrait of the German Painter Wilhelm von Kaulbach | Wilhelm Bendz | KMS8576 |  |
| 12 | archive | 2026-10-26 | Valkyries | Elisabeth Jerichau Baumann | KMS9035 | **Possible partial nudity**: mythological figures; bare skin is hard to make out at this size. Check the full image. |
| 13 | archive | 2026-11-02 | Two Sisters | Vilhelm Lundstrøm | KMS3969 |  |
| 14 | archive | 2026-11-09 | Untitled | J.A. Jerichau (II) | KMS3429 verso | **Poor source image**: the back (verso) of a canvas, with the stretcher bars. Not a real painting to paint. Consider replacing. |
| 15 | archive | 2026-11-16 | The Rear Courtyard of Charlottenborg Palace | F. Sødring | KMS7442 |  |
| 16 | archive | 2026-11-23 | Portrait of the Copperplate Engraver Carl Edvard Sonne | Ditlev Blunck | KMS51 |  |
| 17 | archive | 2026-11-30 | Woman seen from the Back | Vilhelm Hammershøi | KMS3671 |  |
| 18 | archive | 2026-12-07 | Harvest | L.A. Ring | DEP289 |  |
| 19 | archive | 2026-12-14 | Interior in Strandgade, Sunlight on the Floor | Vilhelm Hammershøi | KMS3696 |  |
| 20 | archive | 2026-12-21 | Simo and his former slave Sosia. From Terence´s Andria. | Nicolai Abildgaard | KMS587 |  |
| 21 | ACTIVE | 2026-12-28 | Frederik Wilhelm Caspar von Benzon, Groom-in-Waiting at the Danish Court | C.W. Eckersberg | KMS4558 |  |
| 22 | upcoming | 2027-01-04 | The Battle-Painter Jørgen Sonne in his Studio | Ditlev Blunck | KMS57 | Minor: a small classical plaster figure in the studio background. |
| 23 | upcoming | 2027-01-11 | Portrait of Countess Eleonora Agnes Scheel, neé Raben | Peder Als | KMS4131 | **Poor source image**: a colour chart at the bottom edge. |
| 24 | upcoming | 2027-01-18 | The Iron Foundry, Burmeister & Wain | P.S. Krøyer | KMS3605 |  |

## How to replace one

1. In the admin panel, generate another painting and publish it with status *Published* and no dates.
2. In Supabase → Table editor → `rotation_schedule`, change the row's `puzzle_id` to the new puzzle's id.
3. In `puzzles`, set the old puzzle's `status` to `draft`.

Avoid this for the active week, because people may have started painting it.
