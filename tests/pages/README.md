# Recorded pages

Structure of the real pages, copied by hand on 2026-12-26 from a test chat with harmless
questions about fruit. Shortened, with no menu, no account and no chat addresses.
Each `{{action}}` or `{{button}}` is filled by the test with the state of the button at that moment.

## Seen for later plugins (2026-12-26)

One question was sent on each site from a new chat. `execCommand('insertText')` and
`.click()` work on both, and both followed the code.

| | DeepSeek (`chat.deepseek.com`) | Grok (`grok.com`) |
|---|---|---|
| Composer | `textarea` | `[data-query-bar-editor]` |
| Send | last `[role=button].ds-button--circle` | `[data-composer-action="send"]` |
| Writing | the same button, not disabled, with another icon; with an empty composer it is disabled when the answer is complete | no `[data-composer-action]` at all; `voice` when complete |
| User message | `.ds-message` without `.ds-markdown` | `[data-testid="user-message"]` |
| Answer | `.ds-message .ds-markdown` outside `.ds-think-content` | `[data-testid="assistant-message"]` |
| Code | `.md-code-block pre` | `[data-markdown-code] pre code` |
| To leave out | `.ds-markdown-cite` | the buttons of the code and table cards |
| Chat address | `/a/chat/s/<id>` | `/c/<id>`, plus `?rid=` |

DeepSeek's search and reasoning were on by default, so its answer took 11 seconds. Grok's
took 12. Login, usage limit and warning pages were not seen.
