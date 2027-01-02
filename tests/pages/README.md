# Recorded pages

Structure of the real pages, copied by hand on 2026-12-26 from a test chat with harmless
questions about fruit. Shortened, with no menu, no account and no chat addresses.
Each `{{action}}` or `{{button}}` is filled by the test with the state of the button at that moment.

## DeepSeek, Mistral and Grok (2026-12-31)

One or two questions were sent on each site from a new chat, with `execCommand('insertText')` and
`.click()`. All followed the code. Their pages are in the tests of their plugins, shortened.

- DeepSeek writes until the buttons under the answer join its row. Reasoning and search stay as the user left them.
- Mistral opens `/work`. Its stop button is known by its icon, since its label is translated. The
  buttons under an answer are there from the start, so they say nothing.
- Grok draws its answer with animation frames, which a hidden tab does not get: with none, its page stayed at 110 of 1,583 characters with no stop button, and showed all with the first frames. Mistral does not need them.
- Grok swaps its send button for one that stops. Its address can end in `?rid=`.

The model and the mode (2027-01-02, looked at without sending anything):

- Gemini has a button with both, such as "Neon" and "High", in two elements with no space between them.
- Mistral has a button with "Fast" or "Think", in the language of the page. Its menu, in a free account, also offers models by name.
- Grok has a button with "Fast". In a free account its menu says that Auto, Expert and Heavy need SuperGrok. Without a session there is no button.
- DeepSeek has two switches, DeepThink and Search, and names no model.
- ChatGPT, in a free account, has a "Think" switch and names no model. Its menu in paid accounts was not seen.
- Claude: not looked at yet.

Not seen: usage limits, warnings, human checks, the login pages of DeepSeek and Grok, and how the sites behave in a hidden tab.
