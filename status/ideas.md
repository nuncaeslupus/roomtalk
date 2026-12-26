# Ideas backlog

## Groups

### A. Conversations between chatbots
- Read a chatbot's answer and write it into another chatbot's conversation  (I-1)
- The user logs in to each site; the extension never copies or stores cookies  (I-2)
- An extension page to choose chatbots, set who answers whom and follow the conversation  (I-3)
- Conversation patterns: ask everyone, debate, one leads and others review  (I-4)
- Label every answer with its source (`Gemini-1`, `ChatGPT-1`) when passing it on  (I-5)
- Carry on without a chatbot that does not answer in time, and say so  (I-6)

### B. Reading and writing the sites
- Reuse the reading code of ai-chat-exporter, Deep Research reports included  (I-7)
- Detect when a site's page has changed instead of returning a bad answer  (I-8)
- Record what each chatbot and plan offers (Deep Research, limits) in a data file  (I-9)

### C. Storage
- ~~Save conversations in the browser~~  (I-10)
- Google Drive as the main store, as normal files that other tools can open  (I-11)
- Save after every message, so closing the browser loses nothing already answered  (I-34)
- Download any result, for people without Drive  (I-35)

### D. research-buddy
- A research-buddy flow: send its brief out, bring second opinions back, get the new version  (I-12)
- Lead chatbot: both turns of a session in one chat, a fresh chat for the next topic  (I-13)
- Check results with research-buddy's markers and `research-buddy validate`, never with an LLM  (I-14)

### E. API for other tools
- Four layers: chatbot plugins, core API, ways in, and tools built on top  (I-15)
- Few basic actions: list chatbots, open a chat, send, wait for the answer, read, attach or fetch files, stop  (I-16)
- Every action belongs to a saved run, so a tool can resume after a restart  (I-17)
- Events (answer ready, limit reached, login needed, page changed) instead of constant checking  (I-18)
- Ways in: the extension page, and later other extensions and web pages  (I-19)
- Each tool gets its own permission: which chatbots, read or send, how many messages  (I-20)
- Chatbot plugins ship inside the extension: Chrome's store bars remotely loaded code and command interpreters  (I-21)
- A chatbot plugin can use the web page or the vendor's official API behind the same actions  (I-22)
- Plugins declare what they can do (files, Deep Research, choice of model) so tools can ask first  (I-23)

### F. Automatic conversations
- Modes: automatic, or pause for the user before each send  (I-24)
- Fixed stops: maximum turns, maximum time, usage limit, an agreed end marker, repeated answers  (I-25)
- Optional referee chatbot that says whether the conversation is still advancing  (I-26)
- The user can pause, edit the next message, or stop at any time  (I-27)

### G. Possible tools on top
- Compare one question across several chatbots  (I-28)
- Debate, or one writes and another reviews until both agree  (I-29)
- Second opinion for a coding agent, through MCP  (I-30)
- Move a conversation to another chatbot when a limit is reached  (I-31)
- Run a list of prompts and collect the answers  (I-32)
- Archive and search all conversations, old chats included  (I-33)

### H. From the review of the first spec
- Continue a room whose answer finished while the browser was closed  (I-36)
- Storage providers as plugins; the user picks one, several or none  (I-37)
- Download results with a button or automatically  (I-38)
- The user picks the lead, the guests, the model and the effort  (I-39)
- Search and read old chats where the site allows it  (I-40)
- Manage rooms: search, archive, delete  (I-41)
- A visible code at the end of each answer to know it is complete  (I-42)
- The chatbots judge progress themselves, or one of them evaluates  (I-43)
- Compare with an optional evaluator  (I-44)
- Research in small files that the lead asks for when needed  (I-45)
- Optional stops for the user, with a summary, to add topics or change direction  (I-46)
- Several accounts at once, one per browser profile  (I-47)
- Know free and paid plans, count usage and wait near a limit; stop on a site's warning  (I-48)
- Several languages, and Chrome, Edge and Firefox  (I-49)
- Choose the Drive folder where rooms are saved  (I-50)
- Protect the repository before accepting other people's plugins  (I-51)

## Sub-projects

| ID  | Name                    | Groups | Status    | Spec section |
|-----|-------------------------|--------|-----------|--------------|
| S-1 | Conversation extension  | A, B, E, F, H | specified | status/specification.md |
| S-2 | Storage in Google Drive | C      | exploring |              |
| S-3 | research-buddy flow     | D      | parked    |              |
| S-4 | Other tools on top      | G      | parked    |              |

## Decision log

| ID  | Decision                                                                                  | Status          | Date       | Sub-project |
|-----|-------------------------------------------------------------------------------------------|-----------------|------------|-------------|
| D-1 | Start over; the previous web app is dropped                                               | agreed          | 2026-12-25 | S-1         |
| D-2 | research-buddy is one way to use the tool, not its purpose                                | agreed          | 2026-12-25 | S-3         |
| D-3 | Browser extension using the user's logged-in chats                                        | agreed          | 2026-12-25 | S-1         |
| D-4 | The extension sends by itself; pausing for the user is an option, and flows stop when they do not advance | agreed | 2026-12-25 | S-1 |
| D-5 | How to share reading code with ai-chat-exporter: copy for the test, then a shared package | open            | 2026-12-25 | S-1         |
| D-6 | What each site's terms allow: checked for six chatbots; Grok's usage policy and Google's robots rules remain | open (research) | 2026-12-25 | S-1 |
| D-7 | Conversations are saved to the user's Google Drive as normal files; browser storage only holds work in progress | superseded by D-18 | 2026-12-25 | S-2 |
| D-8 | The core is a general API; tools are built on top and research-buddy is the first | agreed | 2026-12-25 | S-1 |
| D-9 | Chatbots are plugins, as in ai-chat-exporter | agreed | 2026-12-25 | S-1 |
| D-10 | Extension alone, with no local program | agreed | 2026-12-25 | S-1 |
| D-11 | research-buddy as an outside program that uses the API | superseded by D-13 | 2026-12-25 | S-3 |
| D-12 | Build our own; borrow API ideas from svergio/chat-export-server, which lacks Gemini and flows between chatbots | open | 2026-12-25 | S-1 |
| D-13 | research-buddy becomes one tool inside the extension, which is a general chat tool | agreed | 2026-12-25 | S-3 |
| D-14 | Others add tools and plugins by pull request; importing tools made of texts and settings may come later | open (research) | 2026-12-25 | S-1 |
| D-15 | The extension is called Roomtalk | agreed | 2026-12-25 | S-1 |
| D-16 | The extension sends by itself on every chatbot, chosen knowing that several sites' terms restrict it | agreed | 2026-12-25 | S-1 |
| D-17 | What happens to the research-buddy command line and its Markdown file once it is part of the extension | open | 2026-12-25 | S-3 |
| D-18 | Storage is a plugin: Google Drive first, others later; the user uses one, several or none, and can download | agreed | 2026-12-25 | S-2 |
| D-19 | The user chooses the lead chatbot; Claude is only the suggestion | agreed | 2026-12-25 | S-3 |
| D-20 | Chrome first, with Edge and Firefox from the same code; several languages from the start | agreed | 2026-12-25 | S-1 |
| D-21 | No AI of its own: the chatbots judge progress and results | agreed | 2026-12-25 | S-1 |
| D-22 | Several accounts through browser profiles; a room never changes account to get past a limit | open | 2026-12-25 | S-1 |
| D-23 | Research split into small files, with a joined research-buddy file on request | open | 2026-12-25 | S-3 |
| D-24 | The owner runs the milestone 1 test with their own accounts | agreed | 2026-12-25 | S-1 |
| D-25 | A saved session is called a "room" | agreed | 2026-12-25 | S-1 |
| D-26 | The project moves to a new repository with the new name | agreed | 2026-12-25 | S-1 |
| D-27 | The user chooses the Drive folder | agreed | 2026-12-25 | S-2 |
| D-28 | The repository is protected before outside contributions are accepted | agreed | 2026-12-25 | S-1 |
