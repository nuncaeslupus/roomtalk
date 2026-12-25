# roomtalk — Plan (annotated edition)

> Generated 2026-12-25. This is the document with a **note slot** after every section that has text of its own. Read it in any Markdown app. To annotate, replace the `_(your notes…)_` placeholder under any section. When done, send the file back — notes are acted on.

---

# Plan

## Preamble & scope

**Date**: 2026-12-25
**Specification**: `status/specification.md`
**Author**: Claude
**Revision**: 1
**Status**: approved (2026-12-25, revision 1) — without annotations
**Revision log**:
- r1 — first draft

<!-- -->

> **✎ Notes** · `PLAN · intro`
> _(your notes here — replace this line)_

## Technical solution

The goal is to learn whether ChatGPT and Gemini can talk to each other reliably from the owner's own browser. One room is two turns: ChatGPT answers a question, Gemini replies to that answer, and both do it once more. That is four messages, two on each site.

<!-- -->

> **✎ Notes** · `PLAN › Technical solution`
> _(your notes here — replace this line)_

### What the owner does

1. **Site check, about 5 minutes (T5).** Install a first version by hand, press one button, and send back the file it downloads. It contains the shape of the pages, with all text masked.
2. **The proof (T10).** Install the finished version and press start on a run of 20 rooms. It sends 40 messages to each site, so a usage limit may split it over several days. It pauses by itself, and the owner presses continue. The result is a summary file.

Everything else needs nothing from the owner. T1 to T4, T6 and T9 can be built before the site check comes back.

<!-- -->

> **✎ Notes** · `PLAN › What the owner does`
> _(your notes here — replace this line)_

### Architecture overview

- **Extension page**: where the user starts, watches, stops and downloads. It only shows the room and sends orders.
- **Room runner**: background code that decides the next step. It saves the room before and after each one.
- **Chatbot plugins**: one folder each. They run inside the chatbot's page and are the only code that knows how that site looks.
- **Site check**: a small separate tool in the same extension. It stays afterwards, to repair a plugin when a site changes.

Each chat opens in its own window, side by side, because Chrome slows down pages that are fully covered.

<!-- -->

> **✎ Notes** · `PLAN › Architecture overview`
> _(your notes here — replace this line)_

### Data flow

1. The page creates the room and the runner saves it.
2. The runner opens the first chat and gives its plugin the message with the request for the code.
3. The plugin sends it, watches the page, and signals every 20 seconds.
4. When the page stops writing and the code is there, the plugin returns the answer as Markdown.
5. The runner saves it, removes the code, and passes the text to the other chatbot.
6. After four answers the page offers one Markdown file and one JSON file.

<!-- -->

> **✎ Notes** · `PLAN › Data flow`
> _(your notes here — replace this line)_

### State changes

| Service | Database | Change | Description |
|---------|----------|--------|-------------|
| Extension | Browser extension storage | CREATE/UPDATE | One record per room, as in section 5 of the spec |
| ChatGPT and Gemini | The user's account | CREATE | One new chat per room on each site; they stay there |

<!-- -->

> **✎ Notes** · `PLAN › State changes`
> _(your notes here — replace this line)_

### Technology choices

| Choice | Justification |
|--------|--------------|
| TypeScript, pnpm and Vitest | The same as ai-chat-exporter, so its code can be copied |
| esbuild | Builds the few files needed with one short script |
| Turndown | Turns an answer's page content into Markdown, so tables and code survive the trip to the other chatbot |
| Playwright | Runs the real extension in Chrome against a pretend chatbot |
| No interface framework | One page with a form and a list does not need it |

<!-- -->

> **✎ Notes** · `PLAN › Technology choices`
> _(your notes here — replace this line)_

### Out of scope

- Google Drive, the room list, and closing and reopening Chrome in the middle of a room (milestone 2).
- Claude, DeepSeek and Grok; files, model and effort; old chats.
- Edge, Firefox and the stores.
- A polished design. The page is plain but clear.

<!-- -->

> **✎ Notes** · `PLAN › Out of scope`
> _(your notes here — replace this line)_

## Implementation tasks

| T# | Description | Service | Size | Depends | Touches | Gate | Tests |
|----|-------------|---------|------|---------|---------|------|-------|
| T1 | Project base | project | M | — | `src/manifest.json`, `package.json` | `untranslated_visible_texts == 0` | `test_locales_missing_key_fails` in `tests/unit/locales.test.ts` — a text present in one language and missing in the other fails |
| T2 | Permission guard | project | S | T1 | `package.json` | `unreviewed_permission_changes == 0` | `test_permission_guard_new_site_fails` in `tests/unit/permission-guard.test.ts` — a manifest with one more site than the approved list fails |
| T3 | Completion code | core | S | T1 | — | `wrong_codes_accepted == 0` | `test_code_quoted_mid_answer_is_ignored` in `tests/unit/code.test.ts` — only the last line with the expected room and turn counts |
| T4 | Site check | site check | M | T1 | `src/manifest.json` | `private_texts_in_report == 0` | `test_report_page_with_names_masks_all_text` in `tests/unit/site-check.test.ts` — no text or address of the sample page appears in the report |
| T5 | The owner runs the site check | site check | S | T4 | — | `sites_recorded == 2` | `test_recorded_pages_have_all_moments` in `tests/unit/recorded-pages.test.ts` — each site has its page before, during and after an answer |
| T6 | Room runner | core | L | T3, T4 | `src/manifest.json` | `duplicate_messages == 0` | `test_runner_stopped_while_sending_sends_once` in `tests/browser/runner.spec.ts` — stopping the background code at any step never repeats a message |
| T7 | ChatGPT plugin | chatgpt | M | T5, T6 | `src/plugins/index.ts` | `chatgpt_contract_failures == 0` | `test_chatgpt_state_while_writing_returns_writing` in `tests/unit/plugins/chatgpt.test.ts` — the recorded page during an answer is reported as writing |
| T8 | Gemini plugin | gemini | M | T7 | `src/plugins/index.ts` | `gemini_contract_failures == 0` | `test_gemini_state_while_writing_returns_writing` in `tests/unit/plugins/gemini.test.ts` — the recorded page during an answer is reported as writing |
| T9 | Extension page | page | M | T6 | `src/manifest.json` | `clicks_after_start == 0` | `test_page_start_runs_to_download_without_clicks` in `tests/browser/page.spec.ts` — a room with pretend chatbots ends with its download ready |
| T10 | The owner runs 20 rooms | proof | M | T8, T9 | — | `completed_rooms >= 18` | `test_summary_counts_paused_rooms_as_not_completed` in `tests/unit/summary.test.ts` — only rooms with four complete answers count |

<!-- -->

> **✎ Notes** · `PLAN › Implementation tasks`
> _(your notes here — replace this line)_

### What each task delivers

- **T1**: TypeScript, build, tests, checks on every pull request, and the English and Spanish texts.
- **T2**: a check that fails when a site, a permission or outside code is added without the owner.
- **T3**: writes the request for the code, finds it in the answer and removes it.
- **T4**: opens both chatbots, sends one test question, and records the masked structure before, during and after the answer, with the window visible and covered.
- **T5**: the owner sends back the file, and its pages become the test pages for the plugins.
- **T6**: steps, saving, limits, stop and recovery, tested with a pretend chatbot in real Chrome.
- **T7**: the ChatGPT plugin.
- **T8**: the Gemini plugin.
- **T9**: question, which chatbot starts, first notice, progress, stop, download, and a run of 20 rooms that pauses and continues.
- **T10**: the proof itself; the page gives a summary file with no chat text.

**Status legend**: ☐ not started · ◐ in progress · ☑ merged

**Merge order**: T1, T2, T3, T4, T6, T9; T5 as soon as the owner's file arrives; then T7, T8, T10
**Branch pattern**: `T<N>-description` from the default branch

<!-- -->

> **✎ Notes** · `PLAN › What each task delivers`
> _(your notes here — replace this line)_

### What the proof decides

- **18 or more of 20 rooms complete, and no incomplete answer passed on**: milestone 2 starts.
- **Fewer, with causes we can repair**: repair them and repeat the run once.
- **A site warns or blocks the account**: stop, and decide together whether that site is used by hand, through its official API, or not at all.

<!-- -->

> **✎ Notes** · `PLAN › What the proof decides`
> _(your notes here — replace this line)_

### Dependency graph

```drawspec
{"version": 1, "kind": "flow", "title": "Task dependencies",
 "nodes": [
  {"id": "T1", "text": "T1\nProject base"},
  {"id": "T2", "text": "T2\nPermission guard"},
  {"id": "T3", "text": "T3\nCompletion code"},
  {"id": "T4", "text": "T4\nSite check"},
  {"id": "T5", "text": "T5\nThe owner runs the site check"},
  {"id": "T6", "text": "T6\nRoom runner"},
  {"id": "T7", "text": "T7\nChatGPT plugin"},
  {"id": "T8", "text": "T8\nGemini plugin"},
  {"id": "T9", "text": "T9\nExtension page"},
  {"id": "T10", "text": "T10\nThe owner runs 20 rooms"}
 ],
 "edges": [
  {"from": "T1", "to": "T2"},
  {"from": "T1", "to": "T3"},
  {"from": "T1", "to": "T4"},
  {"from": "T4", "to": "T5"},
  {"from": "T3", "to": "T6"},
  {"from": "T4", "to": "T6"},
  {"from": "T5", "to": "T7"},
  {"from": "T6", "to": "T7"},
  {"from": "T7", "to": "T8"},
  {"from": "T6", "to": "T9"},
  {"from": "T8", "to": "T10"},
  {"from": "T9", "to": "T10"}
 ]}
```

<!-- -->

> **✎ Notes** · `PLAN › Dependency graph`
> _(your notes here — replace this line)_

## Evidence log

| T# | Gate | Measured | Command | SHA | Env | Date |
|----|------|----------|---------|-----|-----|------|

<!-- -->

> **✎ Notes** · `PLAN › Evidence log`
> _(your notes here — replace this line)_

## Sign-off

- [x] Plan approved by the owner
- [ ] `roomtalk` repository created and this plan moved there

<!-- -->

> **✎ Notes** · `PLAN › Sign-off`
> _(your notes here — replace this line)_

