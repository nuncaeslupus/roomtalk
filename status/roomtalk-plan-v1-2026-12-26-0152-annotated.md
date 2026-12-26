# Roomtalk — Plan (annotated edition)

> Generated 2026-12-26. This is the document with a **note slot** after every section that has text of its own. Read it in any Markdown app. To annotate, replace the `_(your notes…)_` placeholder under any section. When done, send the file back — notes are acted on.

---

# Plan

## Preamble & scope

**Date**: 2026-12-26
**Specification**: `status/specification.md`
**Author**: Claude
**Revision**: 1
**Status**: draft
**Revision log**:
- r1 — first draft

<!-- -->

> **✎ Notes** · `PLAN · intro`
> _(your notes here — replace this line)_

## Technical solution

Milestone 1 showed that ChatGPT and Gemini can talk to each other from the owner's browser: 19 of 20 rooms finished. Milestone 2 turns that proof into something useful every day: many rooms, kept in Google Drive, that continue after Chrome is closed, and a first real tool, Compare.

<!-- -->

> **✎ Notes** · `PLAN › Technical solution`
> _(your notes here — replace this line)_

### What the owner does

1. **Google app, about 15 minutes (T2).** Google only lets an extension use Drive if someone registers it. The owner creates that registration in their Google account with a step by step guide, and gives the public client ID. It is not a secret, and no key goes in the repository.
2. **Drive test, about 5 minutes (T2).** Press one button, choose a folder, and send back the result.
3. **The trial (T10).** Ten Compare rooms, three of them with Chrome closed in the middle.

T1, T3 to T7 and T9 can be built without waiting for the owner.

<!-- -->

> **✎ Notes** · `PLAN › What the owner does`
> _(your notes here — replace this line)_

### Architecture overview

- **Room store**: one record per room, instead of the single room of milestone 1.
- **Tools**: a tool says which messages come next and when the room ends. The runner sends, waits, saves and recovers, and does not know which tool it runs.
- **Conversation**: the exchange of milestone 1, now with a number of rounds that the user chooses.
- **Compare**: the same question to every chatbot at once, and an optional evaluator.
- **Storage plugins**: Google Drive is the first. The rest of the extension only knows `connect`, `save`, `read` and `trash`.
- **Extension page**: the room list, the room, a new room and the settings.

<!-- -->

> **✎ Notes** · `PLAN › Architecture overview`
> _(your notes here — replace this line)_

### Google Drive with the narrow permission

The extension asks only for `drive.file`, which gives access to files that it created or that the user chose with it.

- **Choosing the folder**: Google's own sign-in page can show a file and folder chooser when it is opened with the right options. It is a page of Google, so the extension loads no code from outside, as Chrome's store requires.
- **What is not certain**: Google's guide says that folders can be chosen this way, but not that the extension can then create files inside. The only report found says that creating works and that reading the folder's own details fails. T2 decides it.
- **If it fails**: the extension creates its own folder, called Roomtalk, and the user can move it inside Drive wherever they want. The extension keeps finding it, because Drive identifies a folder by its ID, not by its place.
- **New browser permission**: `identity`, to open Google's sign-in. The permission guard will stop this change until the owner accepts it.

<!-- -->

> **✎ Notes** · `PLAN › Google Drive with the narrow permission`
> _(your notes here — replace this line)_

### Data flow

1. The page creates a room with a tool, its chatbots and its limits.
2. The runner asks the tool for the next messages. Compare returns one per chatbot, and they are sent side by side.
3. Every step is saved in the browser before and after, as in milestone 1.
4. When a step ends, the storage plugin saves the room's files. A failed save is repeated later and never stops the room.
5. If Chrome was closed, the runner finds the unfinished room when it opens again, opens each chat by its ID, reads it and continues. If a chat had no ID yet, the room pauses and asks.
6. With an evaluator, a new chat receives the answers as "Answer A" and "Answer B", without the chatbots' names.

<!-- -->

> **✎ Notes** · `PLAN › Data flow`
> _(your notes here — replace this line)_

### State changes

| Service | Database | Change | Description |
|---------|----------|--------|-------------|
| Extension | Browser extension storage | UPDATE | One record per room; the text of a finished room is removed once Drive confirms it |
| Google Drive | The user's Drive | CREATE/UPDATE | One folder per room: a Markdown file per chat, the same as JSON, and the room record |
| ChatGPT and Gemini | The user's account | CREATE | One new chat per chatbot and room, and one more for the evaluator |

<!-- -->

> **✎ Notes** · `PLAN › State changes`
> _(your notes here — replace this line)_

### Technology choices

| Choice | Justification |
|--------|--------------|
| Drive's web interface with `fetch` | Google's own library loads code from outside, which the store bars |
| A pretend Drive in the tests | Tests must not need a Google account or a key |
| No interface framework yet | A list, a form and a room view are still small; the choice is reviewed if the page passes about 1,000 lines |

<!-- -->

> **✎ Notes** · `PLAN › Technology choices`
> _(your notes here — replace this line)_

### Decisions to confirm

- **One room sends at a time.** Others wait in the list. It is easier to follow and looks less like a robot to the sites.
- **The evaluator is one of the two chatbots, in a new chat.** With only ChatGPT and Gemini it judges its own answer too, even without names. A third chatbot arrives in milestone 3.
- **The room list shows only rooms saved by Roomtalk**, not the user's old chats.

<!-- -->

> **✎ Notes** · `PLAN › Decisions to confirm`
> _(your notes here — replace this line)_

### Out of scope

- Claude, DeepSeek, Grok and Debate; files, model and effort; old chats.
- Research and stops for the user's own questions (milestone 3).
- Waiting for a usage limit to reset by itself. The room pauses, as now.
- Edge, Firefox, the stores and other storage than Drive.

<!-- -->

> **✎ Notes** · `PLAN › Out of scope`
> _(your notes here — replace this line)_

## Implementation tasks

| T# | Description | Service | Size | Depends | Touches | Gate | Tests |
|----|-------------|---------|------|---------|---------|------|-------|
| T1 | Drive connection | drive | M | — | `src/manifest.json`, `approved-permissions.json` | `drive_contract_failures == 0` | `test_drive_expired_access_is_renewed_once` in `tests/unit/drive.test.ts` — an expired access is renewed and the save repeated once |
| T2 | Owner's Drive test | drive | S | T1 | `src/manifest.json` | `drive_checks_passed == 5` | `test_drive_report_has_no_names` in `tests/unit/drive.test.ts` — the result file has no folder name or address |
| T3 | Room store | core | M | — | `src/core/runner.ts` | `lost_rooms == 0` | `test_store_old_single_room_is_kept` in `tests/unit/store.test.ts` — the room of milestone 1 appears in the list after the update |
| T4 | Restart | core | L | T5 | `src/core/runner.ts` | `duplicate_messages == 0` | `test_restart_during_answer_continues_without_repeating` in `tests/browser/restart.spec.ts` — 20 closings at different moments never repeat a message |
| T5 | Tools | core | M | T3 | `src/core/runner.ts` | `tool_names_in_runner == 0` | `test_runner_two_messages_at_once_waits_for_both` in `tests/browser/tools.spec.ts` — the next step starts only when both answers are complete |
| T6 | Stop rules | core | S | T5 | — | `rooms_over_limit == 0` | `test_judgement_never_extends_limits` in `tests/unit/stop.test.ts` — a chatbot that always asks for more still ends at the limit |
| T7 | Compare | compare | M | T5 | — | `names_seen_by_evaluator == 0` | `test_compare_evaluator_message_has_no_names` in `tests/unit/compare.test.ts` — the message has neither the chatbots' names nor a fixed order |
| T8 | Rooms in Drive | drive | M | T2, T3 | — | `lost_finished_answers == 0` | `test_text_is_removed_only_after_drive_confirms` in `tests/browser/drive.spec.ts` — a failed save keeps the text in the browser |
| T9 | Room list | page | L | T4, T6, T7 | `src/page/page.html` | `clicks_after_start == 0` | `test_compare_runs_from_start_to_result_without_clicks` in `tests/browser/compare.spec.ts` — a Compare room ends with its answers side by side |
| T10 | The owner's trial | trial | S | T8, T9 | — | `completed_rooms >= 9` | `test_summary_counts_repeated_messages` in `tests/unit/summary.test.ts` — a message found twice in a chat is reported |

<!-- -->

> **✎ Notes** · `PLAN › Implementation tasks`
> _(your notes here — replace this line)_

### What each task delivers

- **T1**: sign-in, folder choice, and saving, reading and trashing a file, tested against a pretend Drive.
- **T2**: the owner registers the Google app and runs five checks on the real Drive: choose a folder, create a file inside, change it, read it after Chrome restarts, and move it to the trash.
- **T3**: many rooms in the browser, one sending at a time.
- **T4**: an unfinished room goes on by itself when Chrome opens again.
- **T5**: the line between the runner and the tools, so Compare, Research and Debate need no change in the runner.
- **T6**: limits of rounds and time chosen by the user. A room ends early when every chatbot says `done` or `repeating` in the same round.
- **T7**: Compare, with answers side by side and the optional evaluator.
- **T8**: one folder per room in Drive, saved after each step.
- **T9**: list, search by title and text of the question, open, continue, archive, and delete with confirmation.
- **T10**: the trial. Its summary also says how long each step took and what the page looked like at a pause, with all text masked. Rooms 14 and 19 of the proof could not be fully explained without that.

**Status legend**: ☐ not started · ◐ in progress · ☑ merged

**Merge order**: T1, T3, T5, T4, T6, T7, T9; T2 as soon as the owner can; then T8 and T10
**Branch pattern**: `T<N>-description` from the default branch

<!-- -->

> **✎ Notes** · `PLAN › What each task delivers`
> _(your notes here — replace this line)_

### Risks

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| The extension cannot create files in the chosen folder | Medium | Low | Its own folder, which the user can move; T2 comes early |
| Google asks to sign in again every week while the app is in test mode | Medium | Medium | T2 looks at it; publishing the app with only this narrow permission should avoid it |
| Two chats sending at once look more like a robot | Low | High | One message per site, one room at a time; any warning stops that site |
| GitHub's monthly minutes are used up | High | Low | Every check runs locally before each merge |

<!-- -->

> **✎ Notes** · `PLAN › Risks`
> _(your notes here — replace this line)_

### Dependency graph

```drawspec
{"version": 1, "kind": "flow", "title": "Task dependencies",
 "nodes": [
  {"id": "T1", "text": "T1\nDrive connection"},
  {"id": "T2", "text": "T2\nOwner's Drive test"},
  {"id": "T3", "text": "T3\nRoom store"},
  {"id": "T4", "text": "T4\nRestart"},
  {"id": "T5", "text": "T5\nTools"},
  {"id": "T6", "text": "T6\nStop rules"},
  {"id": "T7", "text": "T7\nCompare"},
  {"id": "T8", "text": "T8\nRooms in Drive"},
  {"id": "T9", "text": "T9\nRoom list"},
  {"id": "T10", "text": "T10\nThe owner's trial"}
 ],
 "edges": [
  {"from": "T1", "to": "T2"},
  {"from": "T5", "to": "T4"},
  {"from": "T3", "to": "T5"},
  {"from": "T5", "to": "T6"},
  {"from": "T5", "to": "T7"},
  {"from": "T2", "to": "T8"},
  {"from": "T3", "to": "T8"},
  {"from": "T4", "to": "T9"},
  {"from": "T6", "to": "T9"},
  {"from": "T7", "to": "T9"},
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

- [ ] Plan approved by the owner

<!-- -->

> **✎ Notes** · `PLAN › Sign-off`
> _(your notes here — replace this line)_

