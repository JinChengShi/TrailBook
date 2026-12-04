function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** 生成用于 Edge 无头打印的独立 HTML 文档 */
export function buildReportHtml(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  @page { size: A4; margin: 20mm 18mm 18mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif;
    font-size: 11pt;
    line-height: 1.85;
    color: #1a1917;
  }
  h1 { font-size: 20pt; text-align: center; margin: 0 0 18px; font-weight: 700; letter-spacing: 0.5px; }
  h2 { font-size: 13pt; margin: 26px 0 10px; padding-bottom: 7px; border-bottom: 1px solid #ddd8ce; }
  h3 { font-size: 11.5pt; margin: 16px 0 8px; color: #3f6b52; }
  p { margin: 0 0 8px; }
  ul { margin: 0 0 10px; padding-left: 20px; }
  li { margin: 3px 0; }
  blockquote {
    margin: 0 0 16px;
    padding: 8px 14px;
    border-left: 2px solid #cdd8ce;
    background: #f4f7f4;
    color: #5a554e;
    font-size: 10pt;
  }
  blockquote p { margin: 0; }
  em { color: #9a948a; }
  strong { font-weight: 600; }
  code { font-family: Consolas, monospace; background: #f1efe9; padding: 1px 4px; border-radius: 3px; }
  hr { border: none; border-top: 1px solid #e6e2da; margin: 18px 0; }
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`
}
