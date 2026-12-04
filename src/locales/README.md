# Translations

Each `.json` file is one language, bundled into the panel. It describes itself in its `_meta` section:

```json
"_meta": { "code": "fa", "name": "فارسی", "abbr": "FA", "dir": "rtl", "version": 1 }
```

`fa.json` is the reference: TypeScript checks translation keys against it, and any text missing from
another file falls back to Persian. For now it is the only language; the language menu in the header
appears automatically once a second file is added.

## Adding text

1. Add the key and Persian text to `fa.json`.
2. Add the same key, translated, to every other file in this folder.
3. Run `pnpm check-locales`: it reports missing or extra keys and `{{placeholder}}` mismatches.

## Adding a language

Translate `fa.json` (only the values; keep keys, nesting and `{{placeholders}}` as they are), update
`_meta` for the new language, and save it here as `<code>.json`, e.g. `en.json` with `"dir": "ltr"`.
It appears in the language menu automatically.
