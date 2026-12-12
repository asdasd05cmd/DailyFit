import type { ReactNode } from 'react'

function renderInlineBold(text: string): ReactNode[] {
  const segments = text.split(/(\*\*[^*]+\*\*)/g)
  return segments.map((seg, idx) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {seg.slice(2, -2)}
        </strong>
      )
    }
    return <span key={idx}>{seg}</span>
  })
}

interface SimpleMarkdownProps {
  text: string
}

/**
 * 轻量安全渲染 AI 回复中的加粗（**文字**）、无序/有序列表与小标题，
 * 避免直接暴露原始星号符号。
 */
export function SimpleMarkdown({ text }: SimpleMarkdownProps) {
  const lines = text.split(/\r?\n/)
  const blocks: ReactNode[] = []

  let bulletBuffer: string[] = []
  let orderedBuffer: string[] = []

  function flushLists(keyPrefix: number) {
    if (bulletBuffer.length > 0) {
      blocks.push(
        <ul
          key={`ul-${keyPrefix}`}
          className="list-disc list-inside space-y-1 text-gray-200 pl-1"
        >
          {bulletBuffer.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInlineBold(item)}
            </li>
          ))}
        </ul>,
      )
      bulletBuffer = []
    }
    if (orderedBuffer.length > 0) {
      blocks.push(
        <ol
          key={`ol-${keyPrefix}`}
          className="list-decimal list-inside space-y-1 text-gray-200 pl-1"
        >
          {orderedBuffer.map((item, i) => (
            <li key={i} className="leading-relaxed">
              {renderInlineBold(item)}
            </li>
          ))}
        </ol>,
      )
      orderedBuffer = []
    }
  }

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim()
    if (!trimmed) {
      flushLists(index)
      return
    }

    const bulletMatch = trimmed.match(/^(?:[-*•])\s+(.+)$/)
    if (bulletMatch) {
      if (orderedBuffer.length > 0) flushLists(index)
      bulletBuffer.push(bulletMatch[1])
      return
    }

    const orderedMatch = trimmed.match(/^\d+\.\s+(.+)$/)
    if (orderedMatch) {
      if (bulletBuffer.length > 0) flushLists(index)
      orderedBuffer.push(orderedMatch[1])
      return
    }

    flushLists(index)

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/)
    if (headingMatch) {
      blocks.push(
        <p key={`h-${index}`} className="font-semibold text-[#34D399] pt-1">
          {renderInlineBold(headingMatch[1])}
        </p>,
      )
      return
    }

    blocks.push(
      <p key={`p-${index}`} className="leading-relaxed break-words">
        {renderInlineBold(trimmed)}
      </p>,
    )
  })

  flushLists(lines.length)

  return <div className="space-y-2">{blocks}</div>
}
