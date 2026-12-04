import { existsSync, readdirSync, rmSync, rmdirSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const releaseDir = join(root, 'src-tauri/target/release')

// 中间产物：删掉后不影响已生成的 trailbook.exe 和 bundle 里的安装包
const intermediateDirs = [
  'src-tauri/target/debug',
  'src-tauri/target/flycheck0',
  'src-tauri/target/release/build',
  'src-tauri/target/release/deps',
  'src-tauri/target/release/incremental',
  'src-tauri/target/release/examples',
  'src-tauri/target/release/.fingerprint',
  'src-tauri/target/release/nsis',
  'src-tauri/target/release/wix',
]

// 逐个文件删除：被 Rust 分析器占用的文件跳过，不让整个清理失败
function removeTree(path) {
  let freed = 0
  let skipped = 0

  function walk(dir) {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      skipped += 1
      return
    }
    for (const entry of entries) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
      } else {
        try {
          const size = statSync(full).size
          rmSync(full, { force: true })
          freed += size
        } catch {
          skipped += 1
        }
      }
    }
    try {
      rmdirSync(dir)
    } catch {
      // 目录非空（仍有被占用文件）或权限不足时保留
    }
  }

  walk(path)
  return { freed, skipped }
}

let freed = 0
let skipped = 0

for (const rel of intermediateDirs) {
  const path = join(root, rel)
  if (!existsSync(path)) continue
  const result = removeTree(path)
  freed += result.freed
  skipped += result.skipped
}

// release 根目录下的 .pdb 调试符号也可以安全删除
if (existsSync(releaseDir)) {
  for (const name of readdirSync(releaseDir)) {
    if (!name.endsWith('.pdb')) continue
    const full = join(releaseDir, name)
    try {
      const stat = statSync(full)
      if (!stat.isFile()) continue
      rmSync(full, { force: true })
      freed += stat.size
    } catch {
      skipped += 1
    }
  }
}

console.log(`clean:build 完成，释放约 ${(freed / 1024 ** 3).toFixed(2)} GB`)
if (skipped > 0) {
  console.log(`有 ${skipped} 个文件被进程占用已跳过（通常是 IDE 的 Rust 分析器），关闭后重新执行可继续清理`)
}
