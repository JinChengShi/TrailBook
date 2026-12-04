import { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx'

interface RunStyle {
  bold?: boolean
  italics?: boolean
  color?: string
  size?: number
}

function inlineRuns(text: string, style: RunStyle = {}): TextRun[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter((part) => part !== '')
  return parts.map((part) => {
    const isBold = part.startsWith('**') && part.endsWith('**') && part.length > 4
    return new TextRun({
      text: isBold ? part.slice(2, -2) : part.replace(/\*\*/g, ''),
      bold: isBold || style.bold,
      italics: style.italics,
      color: style.color,
      size: style.size,
    })
  })
}

function heading(text: string, level: (typeof HeadingLevel)[keyof typeof HeadingLevel], size: number): Paragraph {
  return new Paragraph({
    heading: level,
    spacing: { before: 260, after: 120 },
    children: inlineRuns(text, { bold: true, size, color: '1A1917' }),
  })
}

function bullet(text: string, level = 0): Paragraph {
  return new Paragraph({
    bullet: { level },
    spacing: { after: 60 },
    children: inlineRuns(text),
  })
}

function body(text: string): Paragraph {
  return new Paragraph({ spacing: { after: 90 }, children: inlineRuns(text) })
}

function quote(text: string): Paragraph {
  return new Paragraph({
    spacing: { after: 160 },
    indent: { left: 200 },
    children: inlineRuns(text, { italics: true, color: '8A8578', size: 20 }),
  })
}

/**
 * 把报告 Markdown 转成 Word 文档字节流。
 * 只处理报告模板会用到的语法：标题、引用、列表、斜体占位。
 */
export async function markdownToDocxBytes(markdown: string): Promise<Uint8Array> {
  const children: Paragraph[] = []

  for (const rawLine of markdown.split('\n')) {
    const trimmed = rawLine.trim()
    const indent = rawLine.length - rawLine.trimStart().length
    if (!trimmed) {
      children.push(new Paragraph({ spacing: { after: 40 } }))
      continue
    }
    if (trimmed === '---') continue
    if (trimmed.startsWith('# ')) {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 240 },
          children: inlineRuns(trimmed.slice(2), { bold: true, size: 36, color: '1A1917' }),
        }),
      )
      continue
    }
    if (trimmed.startsWith('## ')) {
      children.push(heading(trimmed.slice(3), HeadingLevel.HEADING_2, 26))
      continue
    }
    if (trimmed.startsWith('### ')) {
      children.push(heading(trimmed.slice(4), HeadingLevel.HEADING_3, 23))
      continue
    }
    if (trimmed.startsWith('> ')) {
      children.push(quote(trimmed.slice(2)))
      continue
    }
    if (trimmed.startsWith('- ')) {
      children.push(bullet(trimmed.slice(2), indent >= 2 ? 1 : 0))
      continue
    }
    if (trimmed.length > 2 && trimmed.startsWith('_') && trimmed.endsWith('_')) {
      children.push(quote(trimmed.slice(1, -1)))
      continue
    }
    children.push(body(trimmed))
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: { font: '微软雅黑', size: 21, color: '1A1917' },
          paragraph: { spacing: { line: 330 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: { margin: { top: 1134, right: 1134, bottom: 1134, left: 1134 } },
        },
        children,
      },
    ],
  })

  const blob = await Packer.toBlob(doc)
  return new Uint8Array(await blob.arrayBuffer())
}
