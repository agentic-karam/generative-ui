export type AppSpec = { title: string; kind: 'todo' | 'counter' | 'landing'; accent: string };

const ACCENTS: Record<string, string> = {
  red: '#e5484d',
  orange: '#f76b15',
  green: '#30a46c',
  blue: '#3e63dd',
  purple: '#6e56cf',
  pink: '#d6409f',
  teal: '#12a594',
};

export function accentFrom(text: string): string | null {
  const word = Object.keys(ACCENTS).find((name) => text.toLowerCase().includes(name));
  return word ? ACCENTS[word]! : null;
}

export function specFromPrompt(prompt: string): AppSpec {
  const lower = prompt.toLowerCase();
  const kind = /todo|task|list/.test(lower) ? 'todo' : /count|click|tally/.test(lower) ? 'counter' : 'landing';
  const words = prompt
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 5);
  const title = words.length ? words.map((w) => w[0]!.toUpperCase() + w.slice(1)).join(' ') : 'My App';
  return { title, kind, accent: accentFrom(prompt) ?? ACCENTS.purple! };
}

const BODY: Record<AppSpec['kind'], string> = {
  todo: `    <form id="add" class="row">
      <input id="task" placeholder="Add a task" autocomplete="off" required />
      <button type="submit">Add</button>
    </form>
    <ul id="list" class="list"></ul>
    <p id="empty" class="muted">Nothing here yet. Add your first task.</p>`,
  counter: `    <p id="count" class="count">0</p>
    <div class="row">
      <button id="minus" class="ghost">Minus</button>
      <button id="plus">Plus</button>
    </div>`,
  landing: `    <p class="lead">A small page built in the browser. Tell the agent what to change.</p>
    <div class="row">
      <button id="cta">Get started</button>
      <button class="ghost">Learn more</button>
    </div>
    <p id="status" class="muted"></p>`,
};

const SCRIPT: Record<AppSpec['kind'], string> = {
  todo: `const form = document.getElementById('add');
const input = document.getElementById('task');
const list = document.getElementById('list');
const empty = document.getElementById('empty');

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const item = document.createElement('li');
  const label = document.createElement('span');
  label.textContent = input.value;
  const done = document.createElement('button');
  done.textContent = 'Done';
  done.className = 'ghost';
  done.addEventListener('click', () => {
    item.remove();
    empty.hidden = list.children.length > 0;
  });
  item.append(label, done);
  list.append(item);
  empty.hidden = true;
  form.reset();
});
`,
  counter: `let value = 0;
const count = document.getElementById('count');
const render = () => { count.textContent = String(value); };
document.getElementById('plus').addEventListener('click', () => { value += 1; render(); });
document.getElementById('minus').addEventListener('click', () => { value -= 1; render(); });
`,
  landing: `document.getElementById('cta').addEventListener('click', () => {
  document.getElementById('status').textContent = 'Thanks. You are on the list.';
});
`,
};

export function renderApp(spec: AppSpec): Record<string, string> {
  return {
    'index.html': `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${spec.title}</title>
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <main class="card">
      <h1>${spec.title}</h1>
${BODY[spec.kind]}
    </main>
    <script src="app.js"></script>
  </body>
</html>
`,
    'styles.css': `:root {
  --accent: ${spec.accent};
  --ink: #16151a;
  --muted: #6f6e77;
  --line: #e4e2e9;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #faf9fb;
  color: var(--ink);
  font: 16px/1.5 system-ui, sans-serif;
}

.card {
  width: min(440px, calc(100vw - 32px));
  padding: 32px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 16px;
  box-shadow: 0 8px 30px rgb(22 21 26 / 6%);
}

h1 { margin: 0 0 16px; font-size: 28px; letter-spacing: -0.02em; }
.lead { margin: 0 0 20px; color: var(--muted); }
.muted { color: var(--muted); font-size: 14px; }
.row { display: flex; gap: 8px; }
.count { margin: 0 0 16px; font-size: 64px; font-weight: 700; font-variant-numeric: tabular-nums; }

input {
  flex: 1;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: 10px;
  font: inherit;
}

button {
  padding: 10px 16px;
  border: 1px solid var(--accent);
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

button.ghost { background: transparent; color: var(--ink); border-color: var(--line); }
.list { list-style: none; margin: 16px 0 0; padding: 0; display: grid; gap: 8px; }
.list li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; }
`,
    'app.js': SCRIPT[spec.kind],
  };
}

/** A follow-up edit the mock can do without a model: retitle, recolour, or append the request as a note. */
export function editHtml(html: string, request: string): { html: string; summary: string } {
  const title = request.match(/(?:title|heading|headline)[^"'“]*["'“]([^"'”]+)["'”]/i)?.[1];
  if (title) {
    return {
      html: html
        .replace(/<h1>[\s\S]*?<\/h1>/, `<h1>${title}</h1>`)
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`),
      summary: `I changed the heading to "${title}".`,
    };
  }
  const note = request.replace(/[<>]/g, '').slice(0, 160);
  return {
    html: html.replace('</main>', `  <p class="muted">${note}</p>\n    </main>`),
    summary: 'I added your note under the card. A real model would apply the change itself.',
  };
}

export function recolour(css: string, accent: string): string {
  return css.replace(/--accent:\s*[^;]+;/, `--accent: ${accent};`);
}
