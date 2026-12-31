// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { grok } from '../../../src/plugins/grok/index.ts';

const EDITOR = '<div contenteditable="true" data-query-bar-editor=""><p></p></div>';
const VOICE = '<button type="button" data-composer-action="voice"></button>';
const STOP = '<button type="button" data-testid="composer-stop"></button>';
const CHAT = `<div data-plane-row="a"><div data-testid="user-message"><h2>You</h2><span data-bubble-text="">Which fruit is best?
RT-7k2m-1-done if nothing is left</span><button>Edit</button></div></div>
<div data-plane-row="b"><div data-testid="assistant-message"><h2>Grok</h2><div data-testid="conversation-trace-slot">Secret thought</div>
<div data-response-markdown="true"><p>Plums are <strong>easy</strong>, says <a href="https://plum.example/"><img alt="" src="https://icons.example/x">Plum</a>:</p>
<div data-markdown-code=""><div data-pdf-exclude=""></div><span><bdi>Python</bdi></span><div data-pdf-exclude=""><button>Copy</button></div><pre><code><span>print</span>("plum")</code></pre></div><p>RT-7k2m-1-done</p><span hidden="">x</span></div>
<section data-pdf-exclude="true">Sources</section></div></div>`;

function show(html: string): Document {
  document.body.innerHTML = html;
  return document;
}

test('test_grok_state', () => {
  expect(grok.state(show(EDITOR + VOICE))).toBe('ready');
  expect(grok.state(show(CHAT + EDITOR + STOP))).toBe('writing');
  expect(grok.state(show(CHAT + EDITOR))).toBe('unknown');
  expect(grok.state(show(`<a href="https://accounts.x.ai/sign-in?x=1">Sign in</a>${EDITOR}${VOICE}`))).toBe('login');
  expect(grok.state(show('<main>Something new</main>'))).toBe('unknown');
});

test('test_grok_read_leaves_out_reasoning_buttons_and_icons', () => {
  expect(grok.read(show(CHAT + EDITOR + VOICE))).toEqual([
    { role: 'user', markdown: 'Which fruit is best?\nRT-7k2m-1-done if nothing is left' },
    { role: 'assistant', markdown: 'Plums are **easy**, says [Plum](https://plum.example/):\n\n```python\nprint("plum")\n```\n\nRT-7k2m-1-done' },
  ]);
});

test('test_grok_chat_id_comes_from_the_address', () => {
  expect(grok.chatIdFrom('https://grok.com/c/0a1b2c3d-1111-4222-8333-444455556666?rid=1')).toBe('0a1b2c3d-1111-4222-8333-444455556666');
  expect(grok.chatIdFrom('https://grok.com/')).toBeNull();
});
