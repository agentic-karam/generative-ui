// Shared runner for the guards: read the payload from stdin, exit 2 with the reason on stderr to block.
// A guard that crashes or cannot read its payload exits 0: a bug here must not stop every tool call.
export async function runHook(decide) {
  try {
    let raw = '';

    for await (const chunk of process.stdin) raw += chunk;

    const reason = await decide(JSON.parse(raw));

    if (!reason) process.exit(0);

    console.error(reason);
    process.exit(2);
  } catch {
    process.exit(0);
  }
}
