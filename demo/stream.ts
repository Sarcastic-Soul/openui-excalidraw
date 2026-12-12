/** Fake streaming for replay mode: the saved program arrives in small chunks. */
export async function* replay(text: string, speed = 1, signal?: AbortSignal): AsyncGenerator<string> {
  let at = 0;
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (at < text.length) {
    if (signal?.aborted) return;
    at = Math.min(text.length, at + 6 + Math.floor(rand() * 22));
    yield text.slice(0, at);
    await new Promise((r) => setTimeout(r, (25 + rand() * 30) / speed));
  }
}

/** Live mode: the demo server streams Gateway output as plain text. */
export async function* live(prompt: string, signal?: AbortSignal): AsyncGenerator<string> {
  const res = await fetch("/api/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prompt }),
    signal,
  });
  if (!res.ok || !res.body) {
    const detail = await res.text();
    let message = detail;
    try {
      message = JSON.parse(detail).error?.message ?? detail;
    } catch {}
    throw new Error(message || `HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    text += decoder.decode(value, { stream: true });
    yield text;
  }
}
