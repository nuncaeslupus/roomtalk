import tseslint from 'typescript-eslint';

const visibleText = 'Visible text belongs in src/_locales: use t().';

export default tseslint.config(
  { ignores: ['dist', 'dist-*', 'packages', 'claude-arsenal', '.claude', 'status', 'test-results'] },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-eval': 'error',
      'no-new-func': 'error',
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'AssignmentExpression[left.property.name=/^(textContent|innerText|title|placeholder)$/][right.type=/^(Literal|TemplateLiteral)$/]',
          message: visibleText,
        },
        {
          selector: 'AssignmentExpression[left.property.name=/^(innerHTML|outerHTML)$/]',
          message: 'Build elements instead: text from a chatbot must never become HTML.',
        },
      ],
    },
  },
);
