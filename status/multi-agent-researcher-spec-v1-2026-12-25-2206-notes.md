# Specification notes

_Exported 2026-12-25 · 13 notes._

> Send this file back to continue the review. Notes are embedded as data at the bottom
> so importing this file restores them in the reader.

## Specification

**What the user does**  `SPEC › What the user does`
> If Chrome is not open, but the chat is working and you open Chrome again, it should be able to resume the process.
> Drive is the place to store it, but another option would be to download the results (for example, the research documents in research-buddy) with a download button or automatically.
> Same as we can add plugins for different chatbots, it should also allow to plug in other providers after Google Drive.
> The user may decide if uses one, many or none of them.
> The research-buddy idea would be to choose the leader or manager chat, the rest of accepted sources, which model and effort if available...
> Reading and searching old chats should be added if allowed.
> The extension must manage multichats, researches, comparisons... And we'd need search, archive, delete... those sessions. We need a name for a session or multichat or whatever.

**Required behaviour**  `SPEC › Required behaviour`
> ¶ _“Runs. Every action belongs to a run. A run is saved after each step, so it can continue…”_
>
> We'll need codes to know when an answer has been done, as we do with research-buddy.

**Required behaviour**  `SPEC › Required behaviour`
> ¶ _“Stopping. Each run has a maximum number of turns, a maximum time and an end marker. It …”_
>
> Yes, we won't use any custom LLM to evaluate responses, so we need to tell chatbots to evaluate if the chat is repeating or has finished. Or having one of them to evaluate the discussion. It will depend on the kind of run.

**Required behaviour**  `SPEC › Required behaviour`
> ¶ _“Chatbot plugins. Each chatbot is one plugin with the same actions, a list of what it su…”_
>
> We'll need to identify chats by ID or whatever.

**Required behaviour**  `SPEC › Required behaviour`
> ¶ _“Storage. Each run is a folder in Google Drive with one readable Markdown file per chat,…”_
>
> Here we can learn how AI Chat Exporter stores chats.

**Required behaviour**  `SPEC › Required behaviour`
> ¶ _“Tools in the first version. Compare (one question to several chatbots) and Research. De…”_
>
> Yes, but compare is only a list of answers or another chatbot compares and evaluates them?

**Required behaviour**  `SPEC › Required behaviour`
> ¶ _“Checks the end marker, the version number and that nothing append-only was deleted. If …”_
>
> I created research-buddy as a one long file because at that time chatbots didn't have other tooling to make it easier. Maybe we can store things another way and use it in a more efficient way to ask things to a chat from what we already know without filling the context. I don't know, using skills or files to be read only when needed. But with the full needed context, at least the lead chatbot.

**Required behaviour**  `SPEC › Required behaviour`
> ¶ _“Saves the new version, and starts a fresh chat for the next topic if the user asked for…”_
>
> Yes, we need to add a way for the user to be in the middle to add new topics or ask things, maybe after a run. An optional stop to evaluate and add more questions, topics or whatever. Or rather at the end the user reads a summary of everything and decides if research may take another way.

**Limits it must respect**  `SPEC › Limits it must respect`
> ¶ _“It does not solve human checks, get around usage limits, use several accounts to avoid …”_
>
> Adding several accounts could be useful. I did it with research-buddy. That way I could keep two or more researches at the same time. It was just bothering having to login, logout, copy, paste... That's why I want this tool.

**Limits it must respect**  `SPEC › Limits it must respect`
> ¶ _“Before the first automatic send to a chatbot, it tells the user that the site's terms m…”_
>
> That's OK. And any warning by a chatbot in that sense should stop any other queries to it.

**Limits it must respect**  `SPEC › Limits it must respect`
> ¶ _“Conversations go only to the chatbots in the run and the user's Drive. There is no serv…”_
>
> No servers, no local (maybe only temporary browser memory), but tracking usage could be useful to wait before sending a question if a chatbot usage limit is near.
> One of the user's chatbots could be used to evaluate things.
> Which chatbots are paid and which aren't is important too, to know features and when to stop.

**§4 Recommendation**  `SPEC §4`
> ¶ _“Open questions: - [ ] Which chatbot leads the Research tool? Proposed: Claude, as today…”_
>
> 1. For me, Claude is OK, but it should be chosen by the user.
> 2. Chrome is enough, but if we can create it for Firefox and Edge too, it would be cool. We have some experience for it in AI Chats Exporter (I don't know if that is now part of arsenal).
> 3. Yes.
> 4. Something as a group chat, let's find the right word.

**§4 Recommendation**  `SPEC §4`
> We'll make it multilanguage, so think about it when coding.
> Adding tools should be possible for other people or only part of the repo?

<!-- SPEC-NOTES-DOC multi-agent-researcher-spec-v1 -->
<!-- review-notes {"v":1,"page":"multi-agent-researcher-spec-v1","built":"2026-12-25T20:01Z","source":"e94bbcd72eb07774b6d727a3a87418adf00c9b8a93a13b2afe81a0f256ecd798","items":{"s-spec-what-the-user-does":{"verdict":null,"note":"If Chrome is not open, but the chat is working and you open Chrome again, it should be able to resume the process.\nDrive is the place to store it, but another option would be to download the results (for example, the research documents in research-buddy) with a download button or automatically.\nSame as we can add plugins for different chatbots, it should also allow to plug in other providers after Google Drive.\nThe user may decide if uses one, many or none of them.\nThe research-buddy idea would be to choose the leader or manager chat, the rest of accepted sources, which model and effort if available...\nReading and searching old chats should be added if allowed.\nThe extension must manage multichats, researches, comparisons... And we'd need search, archive, delete... those sessions. We need a name for a session or multichat or whatever.","blocks":[]},"s-spec-required-behaviour":{"verdict":null,"note":"","blocks":[{"quote":"Runs. Every action belongs to a run. A run is saved after each step, so it can continue…","note":"We'll need codes to know when an answer has been done, as we do with research-buddy."},{"quote":"Stopping. Each run has a maximum number of turns, a maximum time and an end marker. It …","note":"Yes, we won't use any custom LLM to evaluate responses, so we need to tell chatbots to evaluate if the chat is repeating or has finished. Or having one of them to evaluate the discussion. It will depend on the kind of run."},{"quote":"Chatbot plugins. Each chatbot is one plugin with the same actions, a list of what it su…","note":"We'll need to identify chats by ID or whatever."},{"quote":"Storage. Each run is a folder in Google Drive with one readable Markdown file per chat,…","note":"Here we can learn how AI Chat Exporter stores chats."},{"quote":"Tools in the first version. Compare (one question to several chatbots) and Research. De…","note":"Yes, but compare is only a list of answers or another chatbot compares and evaluates them?"},{"quote":"Checks the end marker, the version number and that nothing append-only was deleted. If …","note":"I created research-buddy as a one long file because at that time chatbots didn't have other tooling to make it easier. Maybe we can store things another way and use it in a more efficient way to ask things to a chat from what we already know without filling the context. I don't know, using skills or files to be read only when needed. But with the full needed context, at least the lead chatbot."},{"quote":"Saves the new version, and starts a fresh chat for the next topic if the user asked for…","note":"Yes, we need to add a way for the user to be in the middle to add new topics or ask things, maybe after a run. An optional stop to evaluate and add more questions, topics or whatever. Or rather at the end the user reads a summary of everything and decides if research may take another way."}]},"s-spec-limits-it-must-respect":{"verdict":null,"note":"","blocks":[{"quote":"It does not solve human checks, get around usage limits, use several accounts to avoid …","note":"Adding several accounts could be useful. I did it with research-buddy. That way I could keep two or more researches at the same time. It was just bothering having to login, logout, copy, paste... That's why I want this tool."},{"quote":"Before the first automatic send to a chatbot, it tells the user that the site's terms m…","note":"That's OK. And any warning by a chatbot in that sense should stop any other queries to it."},{"quote":"Conversations go only to the chatbots in the run and the user's Drive. There is no serv…","note":"No servers, no local (maybe only temporary browser memory), but tracking usage could be useful to wait before sending a question if a chatbot usage limit is near.\nOne of the user's chatbots could be used to evaluate things.\nWhich chatbots are paid and which aren't is important too, to know features and when to stop."}]},"s-spec-4":{"verdict":null,"note":"We'll make it multilanguage, so think about it when coding.\nAdding tools should be possible for other people or only part of the repo?","blocks":[{"quote":"Open questions: - [ ] Which chatbot leads the Research tool? Proposed: Claude, as today…","note":"1. For me, Claude is OK, but it should be chosen by the user.\n2. Chrome is enough, but if we can create it for Firefox and Edge too, it would be cool. We have some experience for it in AI Chats Exporter (I don't know if that is now part of arsenal).\n3. Yes.\n4. Something as a group chat, let's find the right word."}]}}} -->
<!-- SPEC-NOTES-DATA
{"s-spec-what-the-user-does":"If Chrome is not open, but the chat is working and you open Chrome again, it should be able to resume the process.\nDrive is the place to store it, but another option would be to download the results (for example, the research documents in research-buddy) with a download button or automatically.\nSame as we can add plugins for different chatbots, it should also allow to plug in other providers after Google Drive.\nThe user may decide if uses one, many or none of them.\nThe research-buddy idea would be to choose the leader or manager chat, the rest of accepted sources, which model and effort if available...\nReading and searching old chats should be added if allowed.\nThe extension must manage multichats, researches, comparisons... And we'd need search, archive, delete... those sessions. We need a name for a session or multichat or whatever.","s-spec-required-behaviour~i3tmzb":"We'll need codes to know when an answer has been done, as we do with research-buddy.","s-spec-required-behaviour~i3tmzb~q":"Runs. Every action belongs to a run. A run is saved after each step, so it can continue…","s-spec-required-behaviour~8f2tps":"Yes, we won't use any custom LLM to evaluate responses, so we need to tell chatbots to evaluate if the chat is repeating or has finished. Or having one of them to evaluate the discussion. It will depend on the kind of run.","s-spec-required-behaviour~8f2tps~q":"Stopping. Each run has a maximum number of turns, a maximum time and an end marker. It …","s-spec-required-behaviour~1tq8bsk":"We'll need to identify chats by ID or whatever.","s-spec-required-behaviour~1tq8bsk~q":"Chatbot plugins. Each chatbot is one plugin with the same actions, a list of what it su…","s-spec-required-behaviour~5hwiwq":"Here we can learn how AI Chat Exporter stores chats.","s-spec-required-behaviour~5hwiwq~q":"Storage. Each run is a folder in Google Drive with one readable Markdown file per chat,…","s-spec-required-behaviour~ysyi67":"Yes, but compare is only a list of answers or another chatbot compares and evaluates them?","s-spec-required-behaviour~ysyi67~q":"Tools in the first version. Compare (one question to several chatbots) and Research. De…","s-spec-required-behaviour~18ksgi3":"I created research-buddy as a one long file because at that time chatbots didn't have other tooling to make it easier. Maybe we can store things another way and use it in a more efficient way to ask things to a chat from what we already know without filling the context. I don't know, using skills or files to be read only when needed. But with the full needed context, at least the lead chatbot.","s-spec-required-behaviour~18ksgi3~q":"Checks the end marker, the version number and that nothing append-only was deleted. If …","s-spec-required-behaviour~1fuvlj7":"Yes, we need to add a way for the user to be in the middle to add new topics or ask things, maybe after a run. An optional stop to evaluate and add more questions, topics or whatever. Or rather at the end the user reads a summary of everything and decides if research may take another way.","s-spec-required-behaviour~1fuvlj7~q":"Saves the new version, and starts a fresh chat for the next topic if the user asked for…","s-spec-limits-it-must-respect~whvho4":"Adding several accounts could be useful. I did it with research-buddy. That way I could keep two or more researches at the same time. It was just bothering having to login, logout, copy, paste... That's why I want this tool.","s-spec-limits-it-must-respect~whvho4~q":"It does not solve human checks, get around usage limits, use several accounts to avoid …","s-spec-limits-it-must-respect~hwhk2d":"That's OK. And any warning by a chatbot in that sense should stop any other queries to it.","s-spec-limits-it-must-respect~hwhk2d~q":"Before the first automatic send to a chatbot, it tells the user that the site's terms m…","s-spec-limits-it-must-respect~puw7uf":"No servers, no local (maybe only temporary browser memory), but tracking usage could be useful to wait before sending a question if a chatbot usage limit is near.\nOne of the user's chatbots could be used to evaluate things.\nWhich chatbots are paid and which aren't is important too, to know features and when to stop.","s-spec-limits-it-must-respect~puw7uf~q":"Conversations go only to the chatbots in the run and the user's Drive. There is no serv…","s-spec-4~1158z89":"1. For me, Claude is OK, but it should be chosen by the user.\n2. Chrome is enough, but if we can create it for Firefox and Edge too, it would be cool. We have some experience for it in AI Chats Exporter (I don't know if that is now part of arsenal).\n3. Yes.\n4. Something as a group chat, let's find the right word.","s-spec-4~1158z89~q":"Open questions: - [ ] Which chatbot leads the Research tool? Proposed: Claude, as today…","s-spec-4":"We'll make it multilanguage, so think about it when coding.\nAdding tools should be possible for other people or only part of the repo?"}
-->