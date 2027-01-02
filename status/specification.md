# Specification: Roomtalk, a browser extension that runs conversations between chatbots

**Date**: 2026-12-25
**Ticket / PR**: PR 26 of the previous repository, multi-agent-researcher
**Author**: Claude
**Revision**: 3
**Status**: approved (2026-12-25, revision 3) — without annotations
**Revision log**:
- r1 — first draft
- r2 — applied `multi-agent-researcher-spec-v1-2026-12-25-2206-notes.md`
- r3 — applied `multi-agent-researcher-spec-v2-2026-12-25-2221-notes.md`

---

## 1. Problem statement

Working with several AI chatbots means copying and pasting between tabs. research-buddy shows the cost: every research topic needs a file uploaded to one chatbot, a brief carried to several others, their answers carried back, and a new file saved by hand. There should be one browser extension that does the carrying. The user logs in to each chatbot as usual, picks a tool such as compare, debate or research, presses start, and gets the result where they choose to keep it. The extension must be easy to install and use, with no local program, and its basic actions must be general enough to build other tools on.

**Ideas covered**: I-1 to I-9, I-11 to I-18, I-20 to I-51. Of I-19, only the extension page is in the first version.

### Words used here

- **Room**: one saved piece of work with one or more chatbots, such as a comparison, a debate or a research. It is what the user sees in the list, and what is stored, searched and archived.
- **Tool**: a kind of room (Compare, Research, Debate).
- **Lead**: the chatbot that manages a room, chosen by the user.
- **Guest**: any other chatbot in the room.

### What the user does

1. Installs the extension and, if they want, connects one or more places to store their work.
2. Opens the extension page and creates a room: tool, lead, guests, and for each one the model and effort where the site offers them.
3. Presses start, then watches or does something else. Pause, edit the next message, and stop are always available.
4. Can step in at the stops they asked for: read a summary, add questions or topics, or change direction.
5. Finds the results in the chosen storage, or downloads them with a button or automatically.
6. Manages rooms from a list: search, open, continue, archive, delete.

### Required behaviour

**Basic actions.** Every tool uses only these:

| Action | What it does |
|---|---|
| `list chatbots` | Says which are available, logged in, their plan, and what each supports |
| `open chat` | Creates a new chat, or opens an old one by its ID |
| `list chats` | Lists the user's old chats in a chatbot, and searches them where the site allows it |
| `send` | Writes a message, with files, model and effort if supported, and sends it |
| `wait` | Finishes when the answer is complete, or reports why it is not |
| `read` | Returns the messages, as original text where the site offers it |
| `get file` | Returns a file that the chatbot produced |
| `stop` | Stops the current answer or the whole room |

**Identifying chats.** A chat is identified by its chatbot, a label for the account, and the chat ID in its web address. A new chat has no ID until its first message, so the extension records it as soon as it appears.

**Continuing after a break.** A room is saved after each step. If Chrome was closed while a chatbot was still answering, the room opens that chat again, reads the finished answer and continues. A message is never sent twice: if it is unclear whether one was sent, the extension reads the chat first, and asks the user when that does not settle it.

**Knowing that an answer is complete.** Two signals must agree: the page shows that the chatbot has stopped writing, and the answer ends with a short visible code that the message asked for.

- The code carries the room, the turn and a status: `done`, `more`, `repeating` or `blocked`.
- It is plain text, because chat pages do not show hidden comments. It is never translated.
- If the code is missing, the extension asks for it once. If it is still missing, the room pauses.

**Reports instead of guesses.** `wait` and `read` can end in: answered, login needed, usage limit reached, human check (CAPTCHA) shown, site warning shown, page not recognised, or timed out. The extension never passes on an answer that it could not read completely.

**Stopping.** Every room has a maximum number of turns and a maximum time. Within those, the chatbots themselves judge progress; the extension has no AI of its own. Each tool sets who judges: every chatbot through its status code, or one chosen evaluator that reads the discussion. A judgement can end a room early but never extend its limits.

**Stops for the user.** The user can ask a room to stop after each topic, after a number of turns, or only at the end. At a stop they get a summary written by the lead, and can add questions or topics, change direction, continue or finish.

**Plans and usage.** For each chatbot and account the extension knows whether the plan is free or paid, set by the user when the site does not show it. It counts the messages it sends and learns from the site's own limit notices. Near a known limit it waits until the limit resets, and shows when it will continue. Vendors do not always publish limits, so this is an estimate.

**Chatbot plugins.** Each chatbot is one plugin with the same actions, a list of what it supports per plan, and its own saved test pages. A plugin works through the website or through the vendor's official API; tools do not need to know which.

**Storage plugins.** Storage is a plugin too. Google Drive is the first, and others can follow. The user can use one, several or none.

- Each room is a folder with one readable Markdown file per chat, the same content as JSON in ai-chat-exporter's format, the files exchanged and a small room record.
- The browser holds only a temporary copy, until every chosen storage confirms the save.
- With no storage, the page says clearly that the work exists only in this browser until it is downloaded.
- The Drive plugin asks for access only to files it creates or the user opens with it.
- The extension creates its own folder in Drive, which the user can move or rename. As an option, the user picks a folder that they already have. With the narrow permission, it sees only its own files inside the chosen folder.
- Deleting a room moves its folder to the storage's trash after confirmation. It does not delete the chats on the chatbots' sites.

**Adding tools and plugins.** Other people add tools and plugins through a pull request to this repository, because Chrome's store bars code loaded from outside. A later version may let users import a tool made only of texts and settings, if the store's rules allow it.

**Repository security.** Contributed code runs inside people's logged-in chats, so accepting it needs protection from the first public day:

- Nothing reaches the main branch without the owner's review and passing checks.
- A plugin can reach only its own site. An automatic check fails when a change adds a site, a browser permission or code loaded from outside, and only the owner can accept that change.
- Checks on contributed code run without access to store or Google keys.
- New dependencies are pinned, scanned and reviewed. Secret scanning is on.
- Only the owner can publish a release, from the main branch, with keys kept apart from the checks.
- A security page says how to report a problem privately.

**Languages.** Every visible text lives in translation files from the first line of code, in 19 languages (`src/_locales`). The page follows the browser's language, unless the user picks another in the settings. A room has its own language for the messages it sends. Plugins must recognise a site whatever language the site is shown in.

**Browsers.** One codebase for Chrome, Edge and Firefox. Chrome is tested first. Firefox needs a different Google sign-in, so sign-in stays inside the Drive plugin.

**Compare tool.** Sends one question to several chatbots and shows the answers side by side. The user can also choose an evaluator, which receives the answers without the chatbots' names and writes where they agree, where they differ and which is best supported.

**Research tool.** It carries the research-buddy method:

1. Starts from an idea. The lead can ask the user about it before planning the topics.
2. Gives the lead the framework and the whole document, and takes the hypotheses and the brief from its answer.
3. Sends the brief to the guests in new chats, and at the same moment asks the lead for its own research. Labels each answer with its source.
4. Returns the answers in the lead's same chat and takes the changes for the new version.
5. Checks the parts of each answer and the document, as research-buddy's validator does. What fails goes back to the lead twice at most; then the room stops and shows it to the user.
6. Saves the new version with its complete report, stops if the user asked for it, and opens a fresh chat for the next topic.

**The user in a research.** They can talk with the lead at any time, in the room or in the chat itself; the research waits meanwhile. When it goes on, the lead writes in the document what they agreed. A switch, which can change at any time, makes it stop after each topic. They can also remove a guest that does not help, in one topic or in all, and bring it back.

**How research is stored.** The answers are the record, and the document is made from them each time: a source file of research-buddy, which its own tools accept, and its report as one web page. There is also one file per topic with everything that was said.

- The lead always receives the whole document as one text, with a guide of what each section is for. Attached files would not help: chatbots do not choose well what to read of them.
- Guests receive only the brief.

### Limits it must respect

- It does not solve human checks, get around usage limits, or hide that it is automated. In those cases the room pauses and tells the user.
- **Several accounts**: the user can keep different rooms on different accounts, each in its own browser profile, with no logging in and out. A room stays on the account it started with. The extension never moves work to another account because a limit was reached, since that gets around the limit. Some sites, such as Mistral, forbid having several accounts at all, so the first notice says so.
- **Its own limits**, by design: each chatbot answers one room at a time (rooms run side by side, and wait only for the chatbots that are busy), at least 15 seconds pass between two messages to a chatbot, and each chatbot gets 80 messages at most in 24 hours. They keep the use casual. The user can skip the pause and the daily maximum in the settings, at their own risk; the rest always stays, and so do the limits, checks and warnings of the sites. They are not a disguise: Roomtalk does not imitate how a person types or waits.
- Before the first automatic send to a chatbot, it tells the user that the site's terms may restrict this and that the account could be blocked.
- If a site shows a warning about automated use, all rooms stop sending to that chatbot until the user turns it on again.
- An answer from one chatbot is only text to pass on. It can never change a room's limits, chatbots or permissions.
- Conversations go only to the chatbots in the room and the storage the user chose. There is no server. Usage counts stay in the user's browser and storage.

**Success criteria (measurable)**:

- [ ] `first_run_minutes <= 5` for a new user, from installing to the first finished Compare room, with chatbots already logged in
- [ ] `clicks_after_start == 0` for a Compare room and for one Research topic when no site interrupts and no stops were asked for
- [ ] `completed_rooms / 20 >= 0.9` for a two-turn exchange between ChatGPT and Gemini
- [ ] `duplicate_messages == 0` across 20 rooms where Chrome is closed at a random step, including while an answer is being written, and reopened
- [ ] `incomplete_answers_passed_on == 0` in the same 40 rooms
- [ ] `lost_finished_answers == 0` when the extension is removed after the chosen storage confirmed the save
- [ ] `basic_actions_added == 0` when Debate is built on top
- [ ] Adding a chatbot changes only its own plugin folder, the plugin list and the extension's site permissions, judged by the diff
- [ ] The joined files from five Research topics pass `research-buddy validate --prior`
- [ ] `unreviewed_permission_changes == 0`: a test pull request that adds a site or permission fails its checks
- [ ] `sends_after_site_warning == 0` in a test page that shows one
- [ ] `untranslated_visible_texts == 0` in every language, checked automatically

## 2. Systems & Impact

| System | Type | Role | Needs changes? | Impact | Severity |
|--------|------|------|----------------|--------|----------|
| This repository | Primary | The new extension: actions, rooms, plugins, tools and page | Yes | Built from nothing | High |
| ai-chat-exporter | Dependent | Source of the reading code for ChatGPT, Claude, Gemini, DeepSeek and Grok | Not at first | Its code is copied for the first milestones; a shared package later would change it | Medium |
| research-buddy | Dependent | Source of the research method and of the full validator | No | Stays available until the Research tool can replace it | Medium |
| Chatbot websites | Shared resource | Where conversations happen | No | Page changes break plugins; accounts can be limited or blocked | High |
| Google Drive | Shared resource | First storage plugin | No | Needs a Google sign-in and a registered Google app; Google's review is lighter for the narrow file permission | Medium |
| Browser stores (Chrome, Edge, Firefox) | Infrastructure | How users install it | No | Review can reject it; permissions must be justified. claude-arsenal has a release skill for the Chrome and Firefox stores, and ai-chat-exporter already has the steps for Edge | Medium |

**Risk if nothing changes**: research stays a copy-and-paste job, and each new idea across chatbots needs its own tool.

## 3. Options

### Option A: a relay for one pair of chatbots (Conservative)

- **Description**: extend ai-chat-exporter with a button that puts an answer into another chatbot.
- **Scope**: ai-chat-exporter only.
- **Effort**: Small
- **Tradeoffs**: quickest to try, but it adds sending to a published extension and puts its store approval and its users at risk. It has no rooms or tools.
- **Compatibility**: changes the permissions and purpose that current users accepted.

### Option B: a new extension with general actions and tools on top (Recommended)

- **Description**: the extension described in section 1, built in milestones.
- **Scope**: this repository; copies reading code from ai-chat-exporter and the method from research-buddy.
- **Effort**: Large
- **Tradeoffs**: one easy install and a base for many tools. Chrome must stay open, plugins need regular repairs, and outside programs can only read the stored results.
- **Compatibility**: new product, so nothing existing breaks.

### Option C: an extension plus a local program

- **Description**: the same extension, controlled by a program that other apps can call, as chat-export-server does.
- **Scope**: this repository, plus an installer for each operating system.
- **Effort**: Large
- **Tradeoffs**: any app could use it, but a second install makes it hard for most people.
- **Compatibility**: can be added to option B later without changing the basic actions.

### Comparison

| | Option A | Option B | Option C |
|---|---|---|---|
| Effort | Small | Large | Large, plus installers |
| Risk | High for the published exporter | Medium: accounts and store review | Medium: the same, plus a local service |
| Completeness | One use | Compare, Research, Debate and more | The same, plus outside apps |
| Compatibility | Changes an existing product | New | New |
| Maintenance | Low | Plugins need regular repairs | Plugins, plus a program per system |

## 4. Recommendation

**Recommended option**: Option B. It matches the decisions already taken, needs one install, and leaves option C open.

**Milestones**, each usable before the next starts:

1. **Proof**: ChatGPT and Gemini exchange two turns with completion codes, installed by hand in Chrome, with results as downloads. The owner runs it with their own accounts. This decides whether sending is reliable enough to continue.
2. **Compare**: rooms that survive a restart, the room list, stop rules, the Compare tool with its optional evaluator, and Google Drive.
3. **Research**: the Claude plugin, split research files, stops for the user, and importing and joining research-buddy files.
4. **More**: DeepSeek and Grok plugins, Debate, usage waiting, Edge and Firefox, and the shared reading package.
5. **Publishing**: store pages and privacy text. Automatic sending is reviewed again before this step, because publishing extends the account risk to other people.

**Immediate next action**: after this spec is approved, create the `roomtalk` repository with its protections, move this spec there, and write the plan for milestone 1 with the `design` skill. The old repository is archived, not deleted.

**Open questions**:
- [ ] Can the extension save into a Drive folder the user picked, with only the narrow permission? To prove at the start of milestone 2.
- [ ] Can users add their own tools, made only of texts and settings, to their own copy of the extension? To decide before milestone 4.

**Decisions log**:

| ID | Decision | Status | Date |
|----|----------|--------|------|
| D-1 | Start over; the previous web app is dropped | agreed | 2026-12-25 |
| D-2 | research-buddy is one way to use the tool, not its purpose | agreed | 2026-12-25 |
| D-3 | Browser extension using the user's logged-in chats | agreed | 2026-12-25 |
| D-4 | The extension sends by itself; pausing for the user is an option, and flows stop when they do not advance | agreed | 2026-12-25 |
| D-5 | How to share reading code with ai-chat-exporter: copy for the test, then a shared package | open | 2026-12-25 |
| D-6 | What each site's terms allow: checked for six chatbots; Grok's usage policy and Google's robots rules remain | open (research) | 2026-12-25 |
| D-7 | Conversations are saved to the user's Google Drive as normal files; browser storage only holds work in progress | superseded by D-18 | 2026-12-25 |
| D-8 | The core is a general API; tools are built on top and research-buddy is the first | agreed | 2026-12-25 |
| D-9 | Chatbots are plugins, as in ai-chat-exporter | agreed | 2026-12-25 |
| D-10 | Extension alone, with no local program | agreed | 2026-12-25 |
| D-11 | research-buddy as an outside program that uses the API | superseded by D-13 | 2026-12-25 |
| D-12 | Build our own; borrow API ideas from svergio/chat-export-server, which lacks Gemini and flows between chatbots | open | 2026-12-25 |
| D-13 | research-buddy becomes one tool inside the extension, which is a general chat tool | agreed | 2026-12-25 |
| D-14 | Others add tools and plugins by pull request; importing tools made of texts and settings may come later | open (research) | 2026-12-25 |
| D-15 | The extension is called Roomtalk | agreed | 2026-12-25 |
| D-16 | The extension sends by itself on every chatbot, chosen knowing that several sites' terms restrict it | agreed | 2026-12-25 |
| D-17 | What happens to the research-buddy command line and its Markdown file once it is part of the extension | open | 2026-12-25 |
| D-18 | Storage is a plugin: Google Drive first, others later; the user uses one, several or none, and can download | agreed | 2026-12-25 |
| D-19 | The user chooses the lead chatbot; Claude is only the suggestion | agreed | 2026-12-25 |
| D-20 | Chrome first, with Edge and Firefox from the same code; several languages from the start | agreed | 2026-12-25 |
| D-21 | No AI of its own: the chatbots judge progress and results | agreed | 2026-12-25 |
| D-22 | Several accounts through browser profiles; a room never changes account to get past a limit | open | 2026-12-25 |
| D-23 | Research split into small files, with a joined research-buddy file on request | open | 2026-12-25 |
| D-24 | The owner runs the milestone 1 test with their own accounts | agreed | 2026-12-25 |
| D-25 | A saved session is called a "room" | agreed | 2026-12-25 |
| D-26 | The project moves to a new repository with the new name | agreed | 2026-12-25 |
| D-27 | The user chooses the Drive folder | superseded by D-29 | 2026-12-25 |
| D-28 | The repository is protected before outside contributions are accepted | agreed | 2026-12-25 |
| D-29 | Roomtalk makes its own Drive folder, which the user can move. Using a folder they already have is an option | agreed | 2026-12-26 |
| D-30 | The chats open as tabs next to Roomtalk, not as windows | agreed | 2026-12-30 |
| D-31 | The tabs stay in the background and close when the room finishes. Each answer links to its chat | agreed | 2026-12-31 |
| D-32 | One screen: the rooms at the side, and beside them a new room, a room or the settings. The user picks the chatbots of a room; the judge is optional and only for Compare | agreed | 2026-12-31 |
| D-33 | A discussion can end with a conclusion by a chatbot that the user picks. Research will have a lead that the user picks in the same way | agreed | 2026-12-31 |
| D-34 | A room is named after the first sentence of its question. Under it, up to three lines of a longer question, and the rest on demand | agreed | 2026-12-31 |
| D-35 | Connecting a storage puts in the list the rooms that are already in its folder | agreed | 2026-12-31 |
| D-36 | Answers show the pictures of the chatbot's own site, and any other picture as a link. Other chatbots get only the names of the pictures | agreed | 2026-12-31 |
| D-37 | The archived rooms are listed with the others, and look different. Each room of the list has its own menu | agreed | 2026-12-31 |
| D-38 | Claude is the third chatbot, so Roomtalk may also work in claude.ai. Approved by the owner | agreed | 2026-12-31 |
| D-39 | The texts of finished rooms that were read stay in the memory of the browser until it closes, never on its disk | agreed | 2026-12-31 |
| D-40 | What Roomtalk adds to a question is in the language of the question, unless the user picks one in the settings | agreed | 2026-12-31 |
| D-41 | Research keeps research-buddy's method and texts, which the user cannot change for now. The extension does the rest: names, versions, moving topics, history and checks that nothing is lost | agreed | 2026-12-31 |
| D-42 | The lead gets the framework and the whole document in each topic, in one text that is never cut. Replaces the index with files on request, and with it the limit on how much the lead's message grows | agreed | 2026-12-31 |
| D-43 | A room that meets a usage limit tries again by itself when the site says that it ends, or each hour if it does not say | agreed | 2026-12-31 |
| D-44 | No skills of the chatbots: each one has its own system, the user would have to install them, and the method fits in one message | proposed | 2026-12-31 |
| D-45 | A stopped research can go on, also on another computer through the storage, and a finished one can take more topics | proposed | 2026-12-31 |
| D-46 | The document of a research is a source file of research-buddy, with its report. Opening an existing one is not built yet | proposed | 2026-12-31 |
| D-47 | The instructions of research-buddy keep their words. Only what Roomtalk does by itself is left out, and the steps of a session are split into messages | agreed | 2026-12-31 |
| D-48 | The lead can ask before it starts, a research can stop after each topic, and the user can talk with the lead in the room or in its chat. What they say reaches the document when the research goes on | agreed | 2026-12-31 |
| D-49 | Claude leads a research unless the user picks another chatbot | proposed | 2026-12-31 |
| D-50 | If a research gets too long for a chatbot, Roomtalk will send the findings, rules and alternatives in full, and only the notes that the lead asks for by name | open | 2026-12-31 |
| D-51 | Limits on how much each account is used, explained in the settings together with the risk. Nothing imitates a person, because that would hide automation from sites that restrict it | proposed | 2026-12-31 |
| D-52 | No mode in which the user presses send in each chat: Roomtalk exists to avoid that | agreed | 2026-12-31 |
| D-53 | Rooms run side by side; a chatbot answers one room at a time, and only its messages wait | agreed | 2026-12-31 |
| D-54 | A switch skips the pause and the daily maximum, at the user's own risk. Off at first | agreed | 2026-12-31 |
| D-55 | In each topic the brief goes out first, and then the lead and the guests research at the same time, none seeing the others | agreed | 2026-12-31 |
| D-56 | A page that shows nothing or stops changing is loaded again before the user is asked: up to 10 times in a research, 2 in other rooms. Once, its tab is shown for a few seconds | proposed | 2026-12-31 |
| D-57 | Only a discussion offers the codes "more" and "repeating". Elsewhere an answer is done or blocked | agreed | 2026-12-31 |
| D-58 | The progress of a research is drawn by the page itself, since drawspec makes still pictures and this one changes all the time | proposed | 2026-12-31 |
| D-59 | A research shows two tabs, Progress and Report so far, and the talk with the lead in one line at the bottom. The plan is the first stage of the progress | agreed | 2026-12-31 |
| D-60 | Progress is a map from the preparation to the conclusions: what is done and what is to come is folded, the current topic is open, and "See everything" opens all of it. Each box says what its chatbot does now, from its page | agreed | 2026-12-31 |
| D-61 | In a research, an answer without its code is read again from a page loaded again, up to 8 times, before asking for the code: Gemini's page can stop while its chat has the whole answer. The user can ask for the same with "Look again" | agreed | 2026-12-31 |
| D-62 | A Google document in the folder of the research follows it for a phone, with the access that Roomtalk already has. Mail needs a new permission, so it waits for the owner | proposed | 2026-12-31 |
| D-63 | The first line of each chat of a research names its topic, so that the site's list of chats says which one it is | proposed | 2026-12-31 |
| D-64 | Each kind of room has a color, shown with its icon and name in the list and in the room, and the list can show only one kind | agreed | 2026-12-31 |
| D-65 | Progress is only the map, with the topics one below the other. The answers have their own tab, with a place for every step, also those to come; a click on the map opens the answer. The report shows the notes topic by topic, and the sources in the order of the topics | agreed | 2026-12-31 |
| D-66 | A research can have no maximum of topics: it ends when its lead has none left. The user can change the maximum and add topics at any time | agreed | 2026-12-31 |
| D-67 | What the user writes while a research works reaches the lead at the end of the topic, and the research goes on after it, or waits when "Continuous research" is off. Until then it can be edited or removed | agreed | 2026-12-31 |
| D-68 | A chatbot page that hangs does not hold the rest: after some tries its chat is opened in a new tab, and the message is not sent again | agreed | 2026-12-31 |
| D-69 | The kinds of room are all marked in the list, and unmarking one hides it | agreed | 2026-12-31 |
| D-70 | The steps of a topic are joined by straight arrows drawn over the live boxes, each with its own way, and balls move along those that lead to who works now. Without them when the system asks for less motion | agreed | 2026-12-31 |
| D-71 | The tabs of a research also close when it stops for the user after a topic, and those left open by an update of the extension close when it starts again. A chat that is needed again opens by its address | agreed | 2026-12-31 |
| D-72 | A bar over the tabs says that a research is paused, stopped or finished, why, and has the button to go on. The talk with the lead only takes messages, and opens by itself only when the lead asks questions | agreed | 2026-12-31 |
| D-73 | The title of a stage in the map opens and closes it; "See detail" and the boxes inside go to the answers. Every step among the answers opens and closes, with its state in its title, in every kind of room | agreed | 2026-12-31 |
| D-74 | Tables with wrong columns are mended and simple formulas become plain text, in the page and in the report. The downloaded source keeps what the chatbot wrote | agreed | 2026-12-31 |
| D-75 | No notices to the phone for now, neither by email nor by calendar: no new permissions | agreed | 2026-12-31 |
| D-76 | Gemini's page can lose its connection in a hidden tab and stay in the middle of an answer, while its chat goes on. After two minutes without a new word its page is loaded again, without sending anything | agreed | 2026-12-31 |
| D-77 | The tab of a second opinion closes as soon as its answer is there. That of the lead stays until the topic ends, because it writes there again | agreed | 2026-12-31 |
| D-78 | A line or two without our code, for a long message, is a refusal: after its page is loaded again once, the message goes once more, to a new chat. The same for a second opinion that says it is blocked. If that one is blocked too, the research goes on without it, and says so at the end of the topic and of the research | agreed | 2026-12-31 |
| D-79 | The end report leaves out the sections that nobody filled | agreed | 2026-12-31 |
| D-80 | A research can be downloaded as one Markdown file to start a project with claude-arsenal: a guide for the person and for Claude, and the complete record | agreed | 2026-12-31 |
| D-72 | DeepSeek, Mistral and Grok join the other chatbots, so Roomtalk may also work in chat.deepseek.com, chat.mistral.ai and grok.com. Approved by the owner, who was told that Grok's policy forbids bots and scripts, DeepSeek's terms copying with robots, and Mistral's taking content out and having several accounts | agreed | 2026-12-31 |
| D-81 | The user can remove a second opinion from a research while it runs, with an X on its box in the map: only in that topic or in the whole research, and bring it back there. What it was doing is dropped, an answer that is there stays, and the lead compares what there is. If the research was paused only for that chatbot, it goes on. The lead itself cannot be removed | agreed | 2026-12-31 |
| D-82 | The map shows the mark from 1 to 5 that the lead gives to each second opinion. After 2 or less in two topics in a row the lead proposes to go on without it, and the user decides while the research goes on. After a no, only new marks count | agreed | 2026-12-31 |
| D-83 | In every kind of room, an answer without our code has its page loaded again and read before the chatbot is asked for the code. Grok's page stopped in the middle of an answer that was complete in its chat | agreed | 2026-12-31 |
| D-84 | While Roomtalk waits for an answer in a tab that nobody sees, the page gets its animation frames from Roomtalk, since Chrome gives none and the sites draw their answers with them. It uses a small script in the world of the page, with no new permission. The page still knows that it is hidden | agreed | 2026-12-31 |
| D-85 | In Compare, the random order that hides from the judge who wrote what is chosen when the room starts, so the page shows the same order and the same letters before and after the judge. From three answers on, the page is wider and no answer is narrower than 26rem while there is room: the others go on another line | agreed | 2026-12-31 |
| D-86 | One button downloads a room, and a select box at its end changes the format: MD, HTML, PDF or JSON, and for a research also the files for claude-arsenal and research-buddy. Roomtalk remembers the last format for each kind of room. A line below says what the format is for, with a link to the owner's tool that uses it: Nacho Viewer for MD, claude-arsenal, research-buddy. The PDF comes from the print window of the browser, without a library or a permission | agreed | 2026-12-31 |
| D-87 | A conversation can be shared with a link. Roomtalk makes a Google document of it in the user's Drive, which opens on any device and keeps titles and tables, and anyone who has the link can read it. A warning comes first and nothing is public until the user says yes. Later answers are added only when the user asks. The user can stop sharing, and deleting the room closes the link. It needs no new permission: Google lets an app share the files it made | proposed | 2026-12-31 |
| D-88 | A room that stopped before its end can go on, also one that came back from Drive. What was on its way is read from its chat, without sending anything; only what has no known chat, or is not there, is asked again. To make that possible, Drive also gets the address of each chat as soon as it is known, and the record of the room is the first file of each save | proposed | 2026-12-31 |
| D-89 | Changes D-86: the download button opens a menu with every format and what it is good for, and one click saves the file. Nothing in the page moves, and there is no last format to remember | agreed | 2026-12-31 |
| D-90 | Where the judge names an answer by its letter, the page shows the letter in a balloon with the color of its chatbot, and its name on hover. Above the text, a list says who wrote each one, in place of the line "A = Claude, B = ...". The judge still sees only letters, and is asked to write "answer A", or "position A" in a conclusion, and not only "A". A letter on its own gets its balloon too | agreed | 2026-12-31 |
| D-91 | Changes D-85: every kind of room has the width of a research, 68rem. From three answers on, Compare puts them two by two | agreed | 2026-12-31 |
| D-92 | New room always shows a notice next to its options: Roomtalk only saves copying and pasting, it is not for big jobs or for spending many tokens, it has its own limits, and an account can be limited or closed. When the limits are skipped, the notice says so | agreed | 2026-12-31 |
| D-93 | The line to write to the lead of a research has its own place under the page: what scrolls ends above it, and it never covers anything | agreed | 2026-12-31 |
| D-94 | The page is in the 19 languages of AI Chats Exporter, by the browser's or picked in the settings. The room language offers the same 19, and what Roomtalk writes to the chatbots is translated too | proposed | 2026-12-31 |
| D-95 | D-76 is also for Mistral. Where the site keeps a chat without an answer, a page without any word after two minutes is loaded again too, once: it may only be thinking | proposed | 2027-01-01 |
| D-96 | Formulas are drawn as MathML by Temml, which comes inside the package with the font Noto Sans Math. Answers keep the source of each formula as `$…$` or `$$…$$`. A shared document gets plain letters, because Google Docs loses MathML. Prices such as "$5 and $10" stay as they are | proposed | 2027-01-01 |
| D-97 | Completes D-56, D-68 and D-76. A Gemini page without any word is loaded again too, once, after five minutes: if Gemini lost the chat, the message goes again. A page that hangs again in its new tab no longer pauses the room at once: it is tried again every half minute, up to 10 times in a research and 2 in other rooms, and each try holds the other chats for less time | proposed | 2027-01-01 |
| D-98 | A second opinion whose page still does not work after all the tries of D-56 and D-97, or that does not end in its time, is left out of that topic: the lead compares what there is, the room says who is missing in the topic and at the end, and the next topic asks that chatbot again. When the lead itself hangs, the research pauses | agreed | 2027-01-01 |
| D-99 | Completes D-98 for usage limits. A second opinion that meets the limit of its site stops only itself. If the site says that the limit ends within 30 minutes, that opinion waits and is asked again then, once, while the others go on. If it ends later, or the site does not say when, the topic goes on without it, with the same notice. The next topics ask that chatbot again, but never before the time that the site gave. When the lead meets its limit, the research waits for it as before. Notices are read in the 19 languages of the page | proposed | 2027-01-01 |
| D-100 | Completes D-66. Topics that the lead proposes over the maximum are not researched by themselves. They show in Progress and in Answers as proposed, and when the research ends the user ticks the ones to research; the others leave the list and are not proposed again. Asking the lead in the talk for a topic starts it. New topics go after the conclusions that are done, with new conclusions at the end, and the map shows when the lead writes down what the user said. A row of dashes in the lead's list is an empty list | agreed | 2027-01-02 |
| D-101 | In Answers, the topic that is open has a link in the side menu that opens it in the map of Progress | agreed | 2027-01-02 |
| D-102 | First step to choose models: only read, never change. The room, the downloads and the lead of a research get the model and the mode that each site showed when our message was sent, in its own words, or that it showed none; for now from all but Claude, whose page was not looked at. When no answer comes, the new words of the page are kept in the room, with a button to copy them: it is how the real notices of each site are learned. They are sent nowhere. A busy site is tried again as before (D-56, D-97) and is not a usage limit | agreed | 2027-01-02 |

---

## 5. Contracts

These cover milestone 1. Later milestones extend them without changing what is here.

### Chatbot plugin

Every chatbot implements the same interface, and the rest of the extension uses nothing else. `list chats`, `get file`, model and effort come in later milestones.

```ts
interface ChatbotPlugin {
  id: 'chatgpt' | 'gemini';
  origin: string;                       // the only site this plugin may touch
  newChatUrl: string;
  chatIdFrom(url: string): string | null;
  state(doc: Document): PageState;      // never guesses: 'unknown' when unsure
  send(doc: Document, text: string): Promise<void>;
  read(doc: Document): Message[];       // answers as Markdown
  stop(doc: Document): void;
}
type PageState = 'ready' | 'writing' | 'login' | 'limit' | 'human-check' | 'warning' | 'unknown';
type Message = { role: 'user' | 'assistant'; markdown: string };
type Outcome = 'answered' | 'login' | 'limit' | 'human-check' | 'warning' | 'unknown' | 'timeout';
```

### Completion code

Each message asks for a last line with only this code: `RT-<room>-<turn>-<status>`, for example `RT-7k2m-1-done`.

- `<room>` is four characters from `a-z2-9`; `<turn>` counts the messages sent in the room, from 1; `<status>` is `done`, `more`, `repeating` or `blocked`.
- It counts only as the last non-empty line of the newest answer, with the expected room and turn. It is removed before the text is passed on.
- In milestone 1, `blocked` pauses the room and the other statuses are only recorded.

### Room record

Kept in the browser's extension storage and written before and after every step.

```json
{
  "version": 1,
  "id": "7k2m",
  "language": "en",
  "question": "Which is better for ...?",
  "status": "running",
  "pauseReason": null,
  "pauses": [],
  "chatbots": ["chatgpt", "gemini"],
  "tabs": { "chatgpt": 12, "gemini": 15 },
  "limits": { "messages": 4, "minutes": 30 },
  "steps": [
    { "turn": 1, "chatbot": "chatgpt", "chatId": "abc", "phase": "answered", "codeAskedAgain": false,
      "sent": "...", "answer": "...", "code": "done",
      "startedAt": "2026-12-25T21:00:00Z", "endedAt": "2026-12-25T21:00:40Z" }
  ]
}
```

`phase` goes `planned`, `sending`, `sent`, `answered`. A room found in `sending` reads the chat before doing anything else, so a message is not sent twice.

### Extension permissions

| Permission | Why |
|---|---|
| `storage` | Keeps the room record |
| `alarms` | Ends a step that takes too long |
| `https://chatgpt.com/*`, `https://gemini.google.com/*` | Reads and writes in those two sites only |

Downloads use a normal page link, and the PDF is the print window of the browser, so they need no permission.

## 6. Risks & Validation

| Risk | Likelihood | Impact | Mitigation | Validation |
|------|-----------|--------|------------|------------|
| A site blocks or limits the account | Medium | High | Notice before the first send, one message at a time, stop on any warning; no attempt to hide or retry around it. The undo is to turn that chatbot off | Manual, by the owner |
| Chrome slows down a chat whose window is fully covered or minimised, so answers never finish | High | High | Tried on the real sites on 2026-12-30: ChatGPT and Gemini write and answer in hidden tabs, so each chat is a tab. Only Gemini's own mark of a finished answer is missing there, so it is not used | Manual, on the real sites |
| The page structure for writing and sending is not what we expect | High | Medium | The site check records the real structure before the plugins are written; if writing fails it asks the user to send by hand and still records | Manual, then saved test pages |
| A chatbot forgets the completion code or places it wrongly | Medium | Medium | Ask for it once more, then pause | Unit, and the 20 rooms |
| Chrome stops the background code after 30 seconds without activity, in the middle of an answer | High | Medium | The chat page sends a signal every 20 seconds, and every step is saved first | Browser test that stops it on purpose |
| Usage limits interrupt the 20 test rooms | High | Low | The batch pauses and continues later; it is 40 messages per site | Manual |
| The site check saves private text | Low | High | It keeps only structure: all text and addresses are masked, and the user sees the file before sharing it | Unit |
| Text from one chatbot changes how the room works | Low | High | Answers are only text; codes are accepted only in the expected position, room and turn | Unit |
| Branch rules are not available, because GitHub offers them on private repositories only in paid plans | Medium | Medium | Check it when the repository exists; otherwise rely on pull requests and checks until the repository is public | Manual |
