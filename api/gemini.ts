import type { IncomingMessage, ServerResponse } from 'node:http'

const DEFAULT_MODEL = 'gemini-3.8-flash'
const SAFE_MODEL_PATTERN = /^[a-zA-Z0-9._-]+$/

interface ProxyRequest extends IncomingMessage {
  body?: unknown
}

export interface ProxyFetchResponse {
  ok: boolean
  status: number
  text: () => Promise<string>
}

export type ProxyFetchFn = (
  url: string,
  init: {
    method: string
    headers: Record<string, string>
    body: string
  },
) => Promise<ProxyFetchResponse>

interface GeminiRequestBody {
  model?: unknown
  systemInstruction?: unknown
  contents?: unknown
  generationConfig?: unknown
}

function sendJson(
  res: ServerResponse,
  statusCode: number,
  payload: unknown,
): void {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

async function readJsonBody(req: ProxyRequest): Promise<GeminiRequestBody> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      return JSON.parse(req.body) as GeminiRequestBody
    }
    if (typeof req.body === 'object') {
      return req.body as GeminiRequestBody
    }
  }

  const chunks: Buffer[] = []
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }

  const raw = Buffer.concat(chunks).toString('utf-8').trim()
  if (!raw) {
    return {}
  }
  return JSON.parse(raw) as GeminiRequestBody
}

function getFriendlyErrorMessage(status: number, detail?: string): string {
  switch (status) {
    case 400:
      return detail
        ? `请求参数有误（400）：${detail}`
        : '请求参数有误或 API Key 格式不正确（400）'
    case 401:
      return 'API Key 无效或未授权（401），请检查 Google AI Studio 中的密钥'
    case 403:
      return '当前 API Key 没有访问权限或所在区域受限（403）'
    case 404:
      return '所选模型不存在或暂不可用（404），请尝试切换其他模型'
    case 429:
      return '请求过于频繁或免费额度已用尽（429），请稍后再试'
    case 500:
    case 502:
    case 503:
      return 'Google Gemini 服务暂时繁忙（5xx），请稍后再试'
    default:
      return detail
        ? `Gemini 接口返回错误（${status}）：${detail}`
        : `Gemini 接口返回错误（${status}）`
  }
}

export async function handleGeminiProxy(
  req: ProxyRequest,
  res: ServerResponse,
  fetchFn: ProxyFetchFn = (url, init) => fetch(url, init),
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    sendJson(res, 405, {
      error: '仅支持 POST 请求',
    })
    return
  }

  const headerKeyRaw = req.headers['x-gemini-api-key']
  const headerKey = Array.isArray(headerKeyRaw)
    ? headerKeyRaw[0]?.trim()
    : headerKeyRaw?.trim()
  const envKey = process.env.GEMINI_API_KEY?.trim()
  const apiKey = headerKey || envKey

  if (!apiKey) {
    sendJson(res, 401, {
      error: '未检测到 Gemini API Key，请先在「我的 → Gemini AI 配置」中填写并保存个人密钥',
    })
    return
  }

  let body: GeminiRequestBody
  try {
    body = await readJsonBody(req)
  } catch {
    sendJson(res, 400, {
      error: '请求体 JSON 格式无效',
    })
    return
  }

  const rawModel =
    typeof body.model === 'string' && body.model.trim()
      ? body.model.trim()
      : DEFAULT_MODEL

  if (!SAFE_MODEL_PATTERN.test(rawModel)) {
    sendJson(res, 400, {
      error: '模型名称格式不合法',
    })
    return
  }

  if (!Array.isArray(body.contents) || body.contents.length === 0) {
    sendJson(res, 400, {
      error: '缺少有效的对话内容（contents）',
    })
    return
  }

  const upstreamPayload: Record<string, unknown> = {
    contents: body.contents,
  }
  if (body.systemInstruction !== undefined) {
    upstreamPayload.systemInstruction = body.systemInstruction
  }
  if (body.generationConfig !== undefined) {
    upstreamPayload.generationConfig = body.generationConfig
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    rawModel,
  )}:generateContent`

  try {
    const upstreamRes = await fetchFn(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(upstreamPayload),
    })

    const rawText = await upstreamRes.text()
    let parsed: unknown = null
    try {
      parsed = rawText ? JSON.parse(rawText) : null
    } catch {
      parsed = null
    }

    if (!upstreamRes.ok) {
      const upstreamMessage =
        parsed &&
        typeof parsed === 'object' &&
        'error' in parsed &&
        parsed.error &&
        typeof parsed.error === 'object' &&
        'message' in parsed.error &&
        typeof parsed.error.message === 'string'
          ? parsed.error.message
          : undefined

      sendJson(res, upstreamRes.status, {
        error: getFriendlyErrorMessage(upstreamRes.status, upstreamMessage),
        status: upstreamRes.status,
        detail: upstreamMessage,
      })
      return
    }

    sendJson(res, 200, parsed ?? {})
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : '无法连接到 Google Gemini 服务'
    sendJson(res, 502, {
      error: `无法连接到 Gemini 服务，请检查网络或代理设置（${msg}）`,
    })
  }
}

export default async function handler(
  req: ProxyRequest,
  res: ServerResponse,
): Promise<void> {
  await handleGeminiProxy(req, res)
}
