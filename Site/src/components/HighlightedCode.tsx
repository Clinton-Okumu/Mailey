import type { ReactNode } from 'react'

export type CodeMode = 'html' | 'js'

function renderHighlightedLine(line: string, mode: CodeMode): ReactNode[] {
  const out: ReactNode[] = []
  let lastIndex = 0
  let key = 0

  const push = (text: string, className: string) => {
    if (!text) return
    out.push(
      <span key={key++} className={className}>
        {text}
      </span>,
    )
  }

  if (mode === 'html') {
    const re =
      /(<!--.*?-->)|(<\/?[a-zA-Z][\w-]*)|([a-zA-Z-]+)(?==)|(=)|("[^"]*")/g
    let match: RegExpExecArray | null
    while ((match = re.exec(line)) !== null) {
      push(line.slice(lastIndex, match.index), 'tok-plain')
      if (match[1]) push(match[1], 'tok-comment')
      else if (match[2]) push(match[2], 'tok-tag')
      else if (match[3]) push(match[3], 'tok-attr')
      else if (match[4]) push(match[4], 'tok-punct')
      else if (match[5]) push(match[5], 'tok-string')
      lastIndex = re.lastIndex
    }
    push(line.slice(lastIndex), 'tok-plain')
    return out
  }

  const re =
    /(\/\/.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(const|let|var|async|await|function|return|if|else|new|throw|export|import|from|type)\b|(<\/?[A-Za-z][\w.]*)|\b([A-Za-z_$][\w$]*)(?=\s*\()/g
  let match: RegExpExecArray | null
  while ((match = re.exec(line)) !== null) {
    push(line.slice(lastIndex, match.index), 'tok-plain')
    if (match[1]) push(match[1], 'tok-comment')
    else if (match[2]) push(match[2], 'tok-string')
    else if (match[3]) push(match[3], 'tok-keyword')
    else if (match[4]) push(match[4], 'tok-tag')
    else if (match[5]) push(match[5], 'tok-fn')
    lastIndex = re.lastIndex
  }
  push(line.slice(lastIndex), 'tok-plain')
  return out
}

interface HighlightedCodeProps {
  code: string
  mode: CodeMode
}

export function HighlightedCode({ code, mode }: HighlightedCodeProps) {
  const lines = code.split('\n')
  return (
    <>
      {lines.map((line, index) => (
        <span key={index} className="code-line">
          {renderHighlightedLine(line, mode)}
          {index < lines.length - 1 ? '\n' : ''}
        </span>
      ))}
    </>
  )
}
