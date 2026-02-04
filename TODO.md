# TODO

## Scraper server

- [x] Literally as of today (2025-09-18), google jobs broke their url generation on scrolling. The URL copied from the page is malformed and doesn't work, even when copying manually. Implement a fix which pulls from the current page URL after we've clicked on the job and are in the preview frame.
  - [ ] Will also need to fix this when allowing for multi-page launches. Don't worry about this for now since we're just building the happy path.
- [ ] Real warming handling system for when this is running in headless mode. Ideally, I should be able to remotely connect to the headless browser (to see a headful view) and solve captchas that way.
- [ ] Is it possible to save file cache in addition to cookies and local storage? This would be great because it would allow us to save a ton of bandwidth.
- [ ] Proper proxy rotation when this error is encountered: `Page.goto: NS_ERROR_PROXY_CONNECTION_REFUSED`
- [ ] Fix case where the page loads properly, but no side cards are found. Right now the system loops and keeps loading a new page even though we should be able to return back zero results.

## Text to filters

- [ ] Add additional complex tests.
- [ ] Update the scraper parameter names to be more intuitive for the LLM (and to humans). For example, `commitment` should be `commitment_one_of` to show that it's a list of options.
  - [ ] Do this in the scraper implementation as well. Just make sure the params are still properly matched to a google jobs url.

## Job worflow

- People search - refactor the [do-find-people.ts](src/submodules/job-workflows/do-find-people.ts) file to not include anything specific to the Apollo implementation. It should just include a generalized function or some helpers. For example, `isValidContact` works the same for all `PeopleSearchImpl` implementations, but we should keep `mapPersonToContact` inside the Apollo module.