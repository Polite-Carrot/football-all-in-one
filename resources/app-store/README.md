# App Store Assets

Open [the image gallery](index.html) to inspect the full set.

## Device Screenshot Uploads

- iPhone 6.1-inch / 6.3-inch: use `uploads/iphone-6.3/`, nine PNGs at 1206 x 2622. The screenshot-only archive is `../iphone-screenshots-1206x2622.zip`.
- iPad 12.9-inch / 13-inch: use `uploads/ipad-13/`, nine PNGs at 2064 x 2752. The screenshot-only archive is `../ipad-screenshots-2064x2752.zip`.

Upload these PNGs as screenshots, not app previews. App previews are videos; Apple's 886 x 1920 iPhone and 1200 x 1600 iPad preview sizes apply to video uploads. The 1920 x 1280 promotional images belong to a different artwork slot, not either device screenshot slot.

## Requested Exports

- `header-5244x2950.png`: 5244 x 2950, text-free promotional artwork.
- `search-results-3840x2560.png`: 3840 x 2560, text-free promotional artwork matching the accepted upload dimensions.
- `promotional/iphone/`: nine iPhone promotional images, each 1920 x 1280.
- `promotional/ipad/`: nine iPad promotional images, each 1920 x 1280. Tablet screens retain their original proportions.
- `previews/mobile/`: nine phone preview images, each 886 x 1920.
- `previews/ipad/`: nine iPad preview images, each 886 x 1920. Actual tablet captures are fitted inside this requested portrait canvas, not stretched into a phone shape.
- `app-description.txt`: English App Store description, below the 4,000-character limit.

## Native-Size Images

- `uploads/iphone-6.3/`: nine composed screenshots, each 1206 x 2622, for the quoted iPhone 6.1-inch / 6.3-inch slot.
- `uploads/iphone-6.9/`: nine composed screenshots, each 1320 x 2868.
- `uploads/ipad-13/`: nine composed screenshots, each 2064 x 2752.
- `captures/mobile/` and `captures/ipad/`: the corresponding unframed app captures at those native pixel dimensions.

All PNG exports are opaque RGB with an embedded sRGB profile. Phone and tablet screenshots use separately rendered viewports, the actual app UI and valid answers from the bundled game data. No fabricated leaderboard, reviews, purchase price, player photograph or club badge is used.

The requested 886 x 1920 files are preview graphics, not native App Store screenshot slots. The `uploads` folders use standard large iPhone and 13-inch iPad dimensions. Confirm the slots shown in App Store Connect for the submitted build. These are still images, not App Preview videos.

The promotional Asset Library slot reported by App Store Connect accepts 5244 x 2950, 3840 x 2560 or 1920 x 1280. Use the wide artwork or the images in `promotional/` there, not the portrait previews. For the normal device screenshot sections, use the corresponding `uploads` folders instead.

The wide promotional images are supplied as PNG artwork. If Apple requests a layered promotional-artwork template or a specific safe area, use its supplied template; these PNGs do not replace a required PSD submission.

## In-App Purchase Review Screenshot

`review/remove-ads-1206x2622.png` is an unframed 1206 x 2622 screenshot of the app's Settings screen showing Remove Ads, the pay-once explanation and Restore. Upload it to the in-app purchase's Review Information screenshot field, not the public screenshot gallery.

The export-only capture harness enables the actual native-only purchase controls. It does not fabricate a store price or Apple payment dialog, perform a purchase, or verify live StoreKit billing. The screenshot shows the app's existing pre-price-loading purchase state.

Regenerate with `node tools/make-store-assets.js --only=iap-review`. It reads local files and does not need a server or modify the native build.

## Regenerate

With Node 22, Python 3 + Pillow and Google Chrome installed:

```sh
npm run serve
```

In a second terminal:

```sh
node tools/make-store-assets.js
```

Use `STORE_BASE_URL` for another local port or `CHROME_PATH` for another Chrome installation. `--only=home` regenerates one scene for a quick layout check. `--only=artwork` rebuilds the two wide artworks; `--only=promotional` also rebuilds both device promotional sets using existing captures. These two modes do not need a local server. The browser uses a temporary profile, blocks external network requests and never writes to the live leaderboard. Production gameplay files are unchanged.

Use `--only=screenshots` to rebuild the 1206 x 2622 iPhone and 2064 x 2752 iPad screenshot sets and their separate ZIPs from existing captures, without a local server.

Apple references:

- [Screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/screenshot-specifications/)
- [Promotional artwork guidelines](https://help.apple.com/asc/appspromoart/)
