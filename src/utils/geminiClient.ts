export interface GeminiModelOption {
  id: string
  label: string
  description: string
}

export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash'

export const GEMINI_MODEL_OPTIONS: GeminiModelOption[] = [
  {
    id: 'gemini-3.8-flash',
    label: 'gemini-3.8-flash（推荐默认）',
    description: '速度快、性价比高，适合日常饮食识别与对话',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'gemini-4-hydrogen',
    description: '推理能力更强，适合复杂营养分析与定制建议',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'gemini-3.5-flash-lite',
    description: '更轻量快速，适合高频简单问答',
  },
]

const API_KEY_STORAGE_KEY = 'dailyfit_gemini_api_key'
const MODEL_STORAGE_KEY = 'dailyfit_gemini_model'

export function getStoredGeminiApiKey(): string {
  try {
    return window.localStorage.getItem(API_KEY_STORAGE_KEY)?.trim() ?? ''
  } catch {
    return ''
  }
}

export function saveGeminiApiKey(apiKey: string): void {
  const trimmed = apiKey.trim()
  if (!trimmed) {
    clearGeminiApiKey()
    return
  }
  window.localStorage.setItem(API_KEY_STORAGE_KEY, trimmed)
}

export function clearGeminiApiKey(): void {
  try {
    window.localStorage.removeItem(API_KEY_STORAGE_KEY)
  } catch {
    // 忽略隐私模式下 storage 异常
  }
}

export function getStoredGeminiModel(): string {
  try {
    const saved = window.localStorage.getItem(MODEL_STORAGE_KEY)?.trim()
    if (saved && GEMINI_MODEL_OPTIONS.some((m) => m.id === saved)) {
      return saved
    }
    return DEFAULT_GEMINI_MODEL
  } catch {
    return DEFAULT_GEMINI_MODEL
  }
}

export function saveGeminiModel(model: string): void {
  try {
    window.localStorage.setItem(MODEL_STORAGE_KEY, model.trim() || DEFAULT_GEMINI_MODEL)
  } catch {
    // 忽略隐私模式下 storage 异常
  }
}

export interface GeminiPart {
  text?: string
  inlineData?: {
    mimeType: string
    data: string
  }
}

export interface GeminiContent {
  role?: 'user' | 'model'
  parts: GeminiPart[]
}

export interface CallGeminiOptions {
  model?: string
  apiKey?: string
  systemInstruction?: { parts: GeminiPart[] }
  contents: GeminiContent[]
  generationConfig?: Record<string, unknown>
}

export interface GeminiApiResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>
    }
    finishReason?: string
  }>
  error?: string
}

export function extractGeminiText(data: GeminiApiResponse): string {
  const parts = data.candidates?.[0]?.content?.parts ?? []
  return parts
    .map((part) => part.text ?? '')
    .join('')
    .trim()
}

export function isGeminiTruncated(data: GeminiApiResponse): boolean {
  return data.candidates?.[0]?.finishReason === 'MAX_TOKENS'
}

export async function callGemini(
  options: CallGeminiOptions,
): Promise<GeminiApiResponse> {
  const apiKey = (options.apiKey ?? getStoredGeminiApiKey()).trim()
  const model = (options.model ?? getStoredGeminiModel()).trim() || DEFAULT_GEMINI_MODEL

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (apiKey) {
    headers['x-gemini-api-key'] = apiKey
  }

  let response: Response
  try {
    response = await fetch('/api/gemini', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        systemInstruction: options.systemInstruction,
        contents: options.contents,
        generationConfig: options.generationConfig,
      }),
    })
  } catch {
    throw new Error('网络请求失败，请检查本地开发服务或网络连接是否正常')
  }

  let payload: unknown = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    const serverError =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof (payload as { error: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : `请求失败（HTTP ${response.status}）`
    throw new Error(serverError)
  }

  return (payload ?? {}) as GeminiApiResponse
}

export interface GeminiTestResult {
  ok: boolean
  model: string
  reply?: string
  error?: string
}

export async function testGeminiConnection(
  overrideKey?: string,
  overrideModel?: string,
): Promise<GeminiTestResult> {
  const model =
    (overrideModel ?? getStoredGeminiModel()).trim() || DEFAULT_GEMINI_MODEL

  try {
    const data = await callGemini({
      apiKey: overrideKey,
      model,
      contents: [
        {
          role: 'user',
          parts: [{ text: '请仅回复 OK' }],
        },
      ],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 512,
      },
    })

    const reply = extractGeminiText(data) || 'OK'
    return { ok: true, model, reply }
  } catch (err) {
    return {
      ok: false,
      model,
      error: err instanceof Error ? err.message : '测试连接失败，请稍后重试',
    }
  }
}
