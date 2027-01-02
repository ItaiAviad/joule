<p align="center"><img src="public/icon.svg" alt="" width="88" height="88" /></p>
<h1 align="center">Joule</h1>
<p align="center">A fast, offline calorie, macro and weight tracker for Android and the web.<br />No account, no ads. Your data stays on your device.</p>

<p align="center">
  <img src="docs/log.webp" alt="Log of the day" width="24%" />
  <img src="docs/add-food.webp" alt="Add food" width="24%" />
  <img src="docs/body.webp" alt="Weight and expenditure" width="24%" />
  <img src="docs/recipes.webp" alt="Recipes" width="24%" />
</p>

## Features

- **Fast logging:** your usual foods for this hour and day come first. Swipe right to log.
- **Scan:** barcodes, and nutrition labels in Hebrew and English. Labels are read on the device.
- **Food search:** English and Hebrew, from Open Food Facts, USDA and the Israeli BINAT database.
- **Recipes, macros and nutrients**, with your own targets.
- **Weight trend and energy expenditure**, calculated from your food and weigh-ins, with the formula shown.
- **Android shortcuts and widget:** add food, scan a barcode or weigh in from the home screen, and see what is left today.
- **Daily backup:** a file in Downloads/Joule, the last 7 stay (Android).
- **Your data:** export as JSON, Markdown or CSV at any time.

## Install

You need [Node.js](https://nodejs.org) 22 or later.

```bash
git clone https://github.com/ItaiAviad/joule.git
cd joule
npm install
```

**Web:** `npm run dev`, then open http://localhost:5173.

**Android:** you also need JDK 21 and the Android SDK. Turn on USB debugging, connect the phone, then:

```bash
export JOULE_JAVA_HOME=/path/to/jdk-21   # default: ~/Android/jdk
export ANDROID_HOME=/path/to/Android/Sdk # default: ~/Android/Sdk
npm run phone
```

An update keeps your data. `npm run apk` only builds the APK.

## Develop

`npm run check` runs the type check, the tests and the build. [AGENTS.md](AGENTS.md) is the map of the code, [docs/UI.md](docs/UI.md) has the UI rules, and [ARCHITECTURE.md](ARCHITECTURE.md) explains the calculations and the food lookup.

## License

[MIT](LICENSE)
