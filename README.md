Implement or work around some things missing from UXP (version indicates when
native support was added to Pale Moon).

* AVIF support (assuming AV1 is supported);
* rename private elements to include the class name;
* implement import maps (35.1.0, but currently ignored);
* implement `import.meta.resolve`;
* expand export aliases;
* provide a `commit` stub for `IDBTransaction`;
* implement `formatToParts` for `Intl.RelativeTimeFormat` (overriding the bundled one);
* implement `narrowSymbol` for currency `NumberFormat`;
* implement basic `unit` style for `NumberFormat` (U.S. English only, no "per" or `supportedValuesOf` support);
* implement `formatRange` for `Intl.DateTimeFormat`;
* ensure forms inside tables use ids;
* implement `replaceSync` for `CSSStyleSheet` (35.0.0);
* implement `text` & `arrayBuffer` for `Blob`;
* provide a fix for `toLocaleString` failing in `BigInt` (35.1.0);
* provide `shortOffset` & `longOffset` time zone name options for `Intl.DateTimeFormat`;
* implement `window.reportError` (as an alias for `console.error`);
* partial support of `ariaControlsElements` for `Element`;
* ignore querying `:defined` pseudo-selectors.

In addition it detects Discourse and succeeds its browser check; allows Google
searches to work with Javascript disabled; passes some of IMDb's polyfill tests;
and imports some of GitHub's workers.

The default is to auto-detect what it can (Discourse & import maps are detected
on load; private elements, `import.meta.resolve` and exports may be detected on
error, causing a reload).
