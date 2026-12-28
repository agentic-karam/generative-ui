import 'server-only';
import { codeToHtml } from 'shiki';

const LANGUAGES: Record<string, string> = {
  html: 'html',
  css: 'css',
  js: 'javascript',
  json: 'json',
  svg: 'xml',
  md: 'markdown',
};

/** Runs on the server only: the browser gets coloured HTML and none of the highlighter's grammars. */
export async function highlight(path: string, content: string): Promise<string> {
  const lang = LANGUAGES[path.split('.').pop() ?? ''] ?? 'text';
  return codeToHtml(content, { lang, themes: { light: 'github-light', dark: 'github-dark' }, defaultColor: false });
}
