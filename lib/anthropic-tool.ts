// One place for "send this to Claude and get structured data back", shared by the
// CV reader, the programme reader and the Arabic-name translator.

export interface ClaudeTool { name: string; description: string; input_schema: Record<string, unknown> }
export type ClaudeResult = { ok: true; input: any } | { ok: false; reason: 'upstream' | 'no_tool'; status?: number }

/** A PDF or an image of a document, as the content block Claude expects. */
export function fileBlock(bytes: Uint8Array, kind: { kind: 'document' | 'image'; media: string }) {
  return { type: kind.kind, source: { type: 'base64', media_type: kind.media, data: Buffer.from(bytes).toString('base64') } }
}

/** Ask Claude to answer by filling `tool`. `content` is a string or a list of content blocks. */
export async function askClaudeTool(opts: {
  tool: ClaudeTool
  content: string | unknown[]
  label: string
  model: string
  maxTokens?: number
  timeoutMs?: number
}): Promise<ClaudeResult> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 55_000)
  let upstream: Response
  try {
    upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY as string, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: opts.model,
        max_tokens: opts.maxTokens ?? 3000,
        tools: [opts.tool],
        tool_choice: { type: 'tool', name: opts.tool.name },
        messages: [{ role: 'user', content: opts.content }],
      }),
    })
  } finally {
    clearTimeout(timer)
  }
  if (!upstream.ok) {
    console.error(`${opts.label} upstream`, upstream.status)
    return { ok: false, reason: 'upstream', status: upstream.status }
  }
  const json: any = await upstream.json()
  const tool = (json?.content || []).find((c: any) => c?.type === 'tool_use' && c?.name === opts.tool.name)
  return tool ? { ok: true, input: tool.input } : { ok: false, reason: 'no_tool' }
}
