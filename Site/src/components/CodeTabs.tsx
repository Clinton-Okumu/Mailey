import { useState } from 'react'
import { HighlightedCode, type CodeMode } from './HighlightedCode'
import { MoreIcon } from './icons'

export interface CodeExampleTab {
  id: string
  label: string
  icon: string | null
  mode: CodeMode
  code: string
}

interface CodeTabsProps {
  tabs: CodeExampleTab[]
  ariaLabel?: string
}

export function CodeTabs({ tabs, ariaLabel = 'Code examples' }: CodeTabsProps) {
  const [activeId, setActiveId] = useState(tabs[0]?.id ?? '')
  const active = tabs.find((tab) => tab.id === activeId) ?? tabs[0]

  if (!active) return null

  return (
    <div className="code-tabs-widget">
      <div role="group" aria-label={ariaLabel} className="code-tabs-bar">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={active.id === tab.id}
            onClick={() => setActiveId(tab.id)}
            className={`code-tab-btn${active.id === tab.id ? ' is-active' : ''}`}
          >
            {tab.icon ? (
              <img src={tab.icon} alt="" width={15} height={15} />
            ) : (
              <MoreIcon />
            )}
            {tab.label}
          </button>
        ))}
      </div>

      <div className="code-panel">
        <pre
          className="code-pre"
          tabIndex={0}
          aria-label={`${active.label} form example`}
        >
          <code>
            <HighlightedCode code={active.code} mode={active.mode} />
          </code>
        </pre>
      </div>
    </div>
  )
}
