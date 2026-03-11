'use client'

import { useState, useEffect } from 'react'
import { PanelRightClose, PanelRightOpen, Eye, RefreshCw, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

interface LivePreviewDrawerProps {
  isOpen: boolean
  onToggle: () => void
  agentSummary?: string | null
}

export function LivePreviewDrawer({ isOpen, onToggle, agentSummary }: LivePreviewDrawerProps) {
  const [activeTab, setActiveTab] = useState<'preview' | 'code' | 'summary'>('preview')

  // Switch to summary tab when a new agent summary arrives
  useEffect(() => {
    if (agentSummary) {
      setActiveTab('summary')
    }
  }, [agentSummary])

  return (
    <>
      {/* Toggle Button */}
      <div className="absolute top-4 right-4 z-[100]">
        <Button 
          variant="secondary" 
          size="icon" 
          onClick={onToggle}
          className="shadow-md bg-background/90 backdrop-blur hover:bg-background/100"
        >
          {isOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
        </Button>
      </div>

      {/* Drawer */}
      <div 
        className={`absolute top-0 right-0 h-full w-96 bg-background/95 backdrop-blur-xl border-l z-50 flex flex-col transition-transform duration-300 ease-in-out shadow-2xl ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            {activeTab === 'summary' ? <FileText className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            {activeTab === 'summary' ? 'Agent Summary' : 'Live Preview'}
          </h2>
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground">
              <RefreshCw className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Tab Selection */}
        <div className="flex border-b px-4 gap-4">
          <button
            onClick={() => setActiveTab('preview')}
            className={`py-3 text-xs font-medium border-b-2 transition-colors -mb-px ${
              activeTab === 'preview' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            App
          </button>
          <button
            onClick={() => setActiveTab('summary')}
            className={`py-3 text-xs font-medium border-b-2 transition-colors -mb-px ${
              activeTab === 'summary' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Summary
          </button>
          <button
            onClick={() => setActiveTab('code')}
            className={`py-3 text-xs font-medium border-b-2 transition-colors -mb-px ${
              activeTab === 'code' ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Code
          </button>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-auto p-4 flex flex-col">
          {activeTab === 'preview' && (
            <div className="w-full h-full border rounded-lg border-dashed flex flex-col items-center justify-center bg-muted/20 text-muted-foreground">
              <Eye className="w-8 h-8 opacity-20 mb-2" />
              <p className="text-sm">App preview will render here</p>
            </div>
          )}

          {activeTab === 'summary' && (
            <div className="prose prose-invert prose-sm max-w-none">
              {agentSummary ? (
                <ReactMarkdown 
                  remarkPlugins={[remarkGfm]}
                  components={{
                    // Style markdown elements to fit the drawer
                    h1: ({node, ...props}) => <h1 className="text-lg font-bold mt-4 mb-2" {...props} />,
                    h2: ({node, ...props}) => <h2 className="text-base font-bold mt-4 mb-2" {...props} />,
                    h3: ({node, ...props}) => <h3 className="text-sm font-bold mt-3 mb-1" {...props} />,
                    p: ({node, ...props}) => <p className="text-xs leading-relaxed mb-3 text-muted-foreground" {...props} />,
                    ul: ({node, ...props}) => <ul className="list-disc list-inside mb-3 text-xs" {...props} />,
                    li: ({node, ...props}) => <li className="mb-1 text-muted-foreground" {...props} />,
                    code: ({node, ...props}) => <code className="bg-muted px-1 py-0.5 rounded text-[10px]" {...props} />,
                  }}
                >
                  {agentSummary}
                </ReactMarkdown>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground pt-20">
                  <FileText className="w-8 h-8 opacity-20 mb-2" />
                  <p className="text-sm">No agent summary available</p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'code' && (
            <div className="w-full h-full border rounded-lg bg-muted/30 p-4 font-mono text-xs overflow-auto text-muted-foreground">
              <pre>
                {`{
  "status": "idle",
  "components": []
}`}
              </pre>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
