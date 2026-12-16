import type { ReactNode } from 'react'

export type CodeLanguage = 'html' | 'js' | 'tsx' | 'bash' | 'prompt'

interface CodeBlockProps {
  code: string
  language: CodeLanguage
  className?: string
}

const JS_KEYWORDS = new Set([
  'import',
  'from',
  'export',
  'function',
  'async',
  'await',
  'const',
  'let',
  'var',
  'return',
  'if',
  'else',
  'try',
  'catch',
  'finally',
  'throw',
  'new',
  'type',
  'true',
  'false',
  'null',
])

function highlightHtmlLine(line: string, lineIdx: number): ReactNode[] {
  const trimmed = line.trim()
  if (trimmed.startsWith('<!--')) {
    return [
      <span key={`${lineIdx}-c`} className="text-slate-500">
        {line}
      </span>,
    ]
  }

  const out: ReactNode[] = []
  const tokenRegex =
    /(<\/?[a-zA-Z0-9-]+)|(\/?>)|([a-zA-Z0-9_-]+)=("[^"]*"|'[^']*')|("[^"]*"|'[^']*')/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let part = 0

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-slate-200">
          {line.slice(lastIndex, match.index)}
        </span>,
      )
    }

    if (match[1]) {
      const prefix = match[1].startsWith('</') ? '</' : '<'
      const tag = match[1].slice(prefix.length)
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-slate-500">
          {prefix}
        </span>,
        <span key={`${lineIdx}-${part++}`} className="text-sky-400">
          {tag}
        </span>,
      )
    } else if (match[2]) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-slate-500">
          {match[2]}
        </span>,
      )
    } else if (match[3] && match[4]) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-indigo-300">
          {match[3]}
        </span>,
        <span key={`${lineIdx}-${part++}`} className="text-slate-500">
          =
        </span>,
        <span key={`${lineIdx}-${part++}`} className="text-emerald-300">
          {match[4]}
        </span>,
      )
    } else if (match[5]) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-emerald-300">
          {match[5]}
        </span>,
      )
    }

    lastIndex = tokenRegex.lastIndex
  }

  if (lastIndex < line.length) {
    out.push(
      <span key={`${lineIdx}-${part++}`} className="text-slate-200">
        {line.slice(lastIndex)}
      </span>,
    )
  }
  return out
}

function highlightJsLine(line: string, lineIdx: number): ReactNode[] {
  const commentIdx = line.indexOf('//')
  const hasInlineComment =
    commentIdx !== -1 &&
    (commentIdx === 0 || line[commentIdx - 1] !== ':')
  const codePart = hasInlineComment ? line.slice(0, commentIdx) : line
  const commentPart = hasInlineComment ? line.slice(commentIdx) : ''

  const out: ReactNode[] = []
  const tokenRegex =
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(<\/?[a-zA-Z][a-zA-Z0-9]*)|(\b[A-Za-z_][A-Za-z0-9_]*\b)|(\b\d+\b)/g
  let lastIndex = 0
  let match: RegExpExecArray | null
  let part = 0

  while ((match = tokenRegex.exec(codePart)) !== null) {
    if (match.index > lastIndex) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-slate-300">
          {codePart.slice(lastIndex, match.index)}
        </span>,
      )
    }

    if (match[1]) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-emerald-300">
          {match[1]}
        </span>,
      )
    } else if (match[2]) {
      const prefix = match[2].startsWith('</') ? '</' : '<'
      const tag = match[2].slice(prefix.length)
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-slate-500">
          {prefix}
        </span>,
        <span key={`${lineIdx}-${part++}`} className="text-sky-400">
          {tag}
        </span>,
      )
    } else if (match[3]) {
      const word = match[3]
      const cls = JS_KEYWORDS.has(word)
        ? 'text-violet-400'
        : /^[A-Z]/.test(word)
          ? 'text-amber-200'
          : 'text-slate-100'
      out.push(
        <span key={`${lineIdx}-${part++}`} className={cls}>
          {word}
        </span>,
      )
    } else if (match[4]) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-amber-300">
          {match[4]}
        </span>,
      )
    }

    lastIndex = tokenRegex.lastIndex
  }

  if (lastIndex < codePart.length) {
    out.push(
      <span key={`${lineIdx}-${part++}`} className="text-slate-300">
        {codePart.slice(lastIndex)}
      </span>,
    )
  }

  if (commentPart) {
    out.push(
      <span key={`${lineIdx}-comment`} className="text-slate-500">
        {commentPart}
      </span>,
    )
  }

  return out
}

function highlightBashLine(line: string, lineIdx: number): ReactNode[] {
  const out: ReactNode[] = []
  const tokenRegex =
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\bcurl\b|\bPOST\b)|(\s-[A-Za-z]\b)|(\\)$/gm
  let lastIndex = 0
  let match: RegExpExecArray | null
  let part = 0

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-slate-200">
          {line.slice(lastIndex, match.index)}
        </span>,
      )
    }

    if (match[1]) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-emerald-300">
          {match[1]}
        </span>,
      )
    } else if (match[2]) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-sky-400">
          {match[2]}
        </span>,
      )
    } else if (match[3]) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-amber-300">
          {match[3]}
        </span>,
      )
    } else if (match[4]) {
      out.push(
        <span key={`${lineIdx}-${part++}`} className="text-slate-500">
          {match[4]}
        </span>,
      )
    }

    lastIndex = tokenRegex.lastIndex
  }

  if (lastIndex < line.length) {
    out.push(
      <span key={`${lineIdx}-${part++}`} className="text-slate-200">
        {line.slice(lastIndex)}
      </span>,
    )
  }

  return out
}

function highlightPromptLine(line: string, lineIdx: number): ReactNode[] {
  const bulletMatch = /^(- [^:]+:)(.*)$/.exec(line)
  if (bulletMatch) {
    return [
      <span key={`${lineIdx}-k`} className="text-sky-400">
        {bulletMatch[1]}
      </span>,
      <span key={`${lineIdx}-v`} className="text-emerald-300">
        {bulletMatch[2]}
      </span>,
    ]
  }
  return [
    <span key={`${lineIdx}-t`} className="text-slate-200">
      {line}
    </span>,
  ]
}

export function CodeBlock({
  code,
  language,
  className = 'p-4 sm:p-5',
}: CodeBlockProps) {
  const lines = code.split('\n')

  return (
    <pre
      className={`overflow-x-auto font-mono text-xs leading-6 text-slate-100 ${className}`}
    >
      <code>
        {lines.map((line, idx) => {
          let rendered: ReactNode[]
          switch (language) {
            case 'html':
              rendered = highlightHtmlLine(line, idx)
              break
            case 'js':
            case 'tsx':
              rendered = highlightJsLine(line, idx)
              break
            case 'bash':
              rendered = highlightBashLine(line, idx)
              break
            case 'prompt':
              rendered = highlightPromptLine(line, idx)
              break
          }
          return (
            <span key={idx} className="block">
              {rendered.length > 0 ? rendered : '\u00A0'}
            </span>
          )
        })}
      </code>
    </pre>
  )
}
