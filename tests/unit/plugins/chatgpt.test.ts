// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { takeCode } from '../../../src/core/code.ts';
import { chatgpt } from '../../../src/plugins/chatgpt/index.ts';

const PAGE = readFileSync('tests/pages/chatgpt.html', 'utf8');
const VOICE = '<button type="button" data-composer-primary-action data-composer-voice-start></button>';
const SEND = '<button type="submit" data-composer-primary-action></button>';
const STOP = '<button type="button" data-composer-primary-action></button>';

function show(action = VOICE, page = PAGE): Document {
  document.body.innerHTML = page.replace('{{action}}', action);
  return document;
}

test('test_chatgpt_state_while_writing_returns_writing', () => {
  expect(chatgpt.state(show(STOP))).toBe('writing');
  expect(chatgpt.state(show(VOICE.replace('data-', 'disabled data-')))).toBe('writing');
});

test('test_chatgpt_state_when_finished_returns_ready', () => {
  expect(chatgpt.state(show(VOICE))).toBe('ready');
  expect(chatgpt.state(show(SEND))).toBe('ready');
});

test('test_chatgpt_state_of_strange_pages_is_never_ready', () => {
  expect(chatgpt.state(show('', '<main>Something new</main>'))).toBe('unknown');
  expect(chatgpt.state(show(''))).toBe('unknown');
  expect(chatgpt.state(show(`${VOICE}<button data-testid="login-button"></button>`))).toBe('login');
  expect(chatgpt.state(show(`${VOICE}<iframe src="https://challenges.cloudflare.com/x"></iframe>`))).toBe('human-check');
});

test('test_chatgpt_code_drawn_in_part_is_not_ready', () => {
  expect(chatgpt.state(show(VOICE, PAGE.replace('<div class="cm-line"><br></div>', '<div class="cm-gap"></div>')))).toBe('unknown');
});

test('test_chatgpt_read_returns_question_and_markdown_answer', () => {
  const [question, answer] = chatgpt.read(show());
  expect(question).toEqual({ role: 'user', markdown: 'Which fruit is best?\n\nRT-7k2m-1-done if nothing is left' });
  expect(takeCode(answer!.markdown, '7k2m', 1)).toEqual({
    status: 'done',
    text: `# **Format Test**

-   apple
    
-   pear
    

| Fruit | Colour |
| --- | --- |
| Apple | Red |

\`\`\`python
for fruit in fruits:

    print(fruit)
\`\`\`

Inline code: \`x = 1\`

Formula: $a^2$

> Apples are easy.

Guide: [How to grow apples](https://www.example.org/apples).`,
  });
});

test('test_chatgpt_chat_id_ignores_the_temporary_address', () => {
  expect(chatgpt.chatIdFrom('https://chatgpt.com/c/00000000-1111-2222-3333-444444444444')).toBe('00000000-1111-2222-3333-444444444444');
  expect(chatgpt.chatIdFrom('https://chatgpt.com/c/local-chatgpt%3A00000000-1111-2222-3333-444444444444')).toBeNull();
  expect(chatgpt.chatIdFrom('https://chatgpt.com/')).toBeNull();
});
