use tauri_plugin_sql::{Migration, MigrationKind};

const INIT_SQL: &str = r##"
CREATE TABLE IF NOT EXISTS project (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#3f6b52',
  sort_order INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS entry (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  happened_at TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'progress',
  content TEXT NOT NULL,
  project_id INTEGER,
  minutes INTEGER,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_entry_happened ON entry(happened_at);
CREATE INDEX IF NOT EXISTS idx_entry_project ON entry(project_id);

CREATE TABLE IF NOT EXISTS tag (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS entry_tag (
  entry_id INTEGER NOT NULL,
  tag_id INTEGER NOT NULL,
  PRIMARY KEY (entry_id, tag_id)
);
CREATE INDEX IF NOT EXISTS idx_entry_tag_tag ON entry_tag(tag_id);

CREATE TABLE IF NOT EXISTS template (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS report (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  title TEXT NOT NULL,
  content_md TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  template_id INTEGER,
  entry_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_report_period ON report(kind, period_start);

CREATE TABLE IF NOT EXISTS setting (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT OR IGNORE INTO project (id, name, color, sort_order)
VALUES (1, '日常事务', '#8a8578', 0);

INSERT INTO template (kind, name, body, is_default) VALUES
('daily', '日报模板', '# {{title}}

> {{range}} ｜ 记录 {{count}} 条 ｜ 投入 {{minutes}} ｜ 活跃 {{active_days}} 天

## 一、本期概览

{{summary}}

## 二、关键成果

{{highlights}}

## 三、分项进展

{{by_project}}

## 四、问题与风险

{{issues}}

## 五、下期计划

{{next}}
', 1);

INSERT INTO template (kind, name, body, is_default)
SELECT 'weekly', '周报模板', body, 1 FROM template WHERE kind = 'daily';
INSERT INTO template (kind, name, body, is_default)
SELECT 'monthly', '月报模板', body, 1 FROM template WHERE kind = 'daily';
INSERT INTO template (kind, name, body, is_default)
SELECT 'quarterly', '季报模板', body, 1 FROM template WHERE kind = 'daily';
INSERT INTO template (kind, name, body, is_default)
SELECT 'yearly', '年报模板', body, 1 FROM template WHERE kind = 'daily';
"##;

#[tauri::command]
fn save_text_file(path: String, content: String) -> Result<String, String> {
    std::fs::write(&path, content).map_err(|e| format!("写入失败: {e}"))?;
    Ok(path)
}

#[tauri::command]
fn data_dir(app: tauri::AppHandle) -> Result<String, String> {
    use tauri::Manager;
    app.path()
        .app_data_dir()
        .map(|p| p.to_string_lossy().to_string())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn save_binary_file(path: String, data: Vec<u8>) -> Result<String, String> {
    std::fs::write(&path, data).map_err(|e| format!("写入失败: {e}"))?;
    Ok(path)
}

fn truncate(value: &str, limit: usize) -> String {
    let chars: Vec<char> = value.chars().collect();
    if chars.len() <= limit {
        return value.to_string();
    }
    chars[..limit].iter().collect::<String>() + "…"
}

#[tauri::command]
async fn ai_chat(
    base_url: String,
    api_key: String,
    model: String,
    system: String,
    user: String,
) -> Result<String, String> {
    let url = format!("{}/chat/completions", base_url.trim().trim_end_matches('/'));
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(180))
        .build()
        .map_err(|e| e.to_string())?;

    let payload = serde_json::json!({
        "model": model,
        "temperature": 0.3,
        "messages": [
            { "role": "system", "content": system },
            { "role": "user", "content": user }
        ]
    });

    let response = client
        .post(&url)
        .bearer_auth(api_key)
        .json(&payload)
        .send()
        .await
        .map_err(|e| format!("请求失败：{e}"))?;

    let status = response.status();
    let text = response.text().await.map_err(|e| e.to_string())?;

    if !status.is_success() {
        return Err(format!("接口返回 {}：{}", status.as_u16(), truncate(&text, 300)));
    }

    let value: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("解析响应失败：{e}"))?;

    value["choices"][0]["message"]["content"]
        .as_str()
        .map(|content| content.trim().to_string())
        .ok_or_else(|| "响应中没有 content 字段".to_string())
}

/// 找到可用于无头打印的 Chromium 内核浏览器（Windows: Edge / macOS: Edge、Chrome 等）
fn find_browser() -> Option<String> {
    let mut candidates: Vec<String> = Vec::new();

    #[cfg(target_os = "windows")]
    {
        candidates.extend(
            [
                "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
                "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
                "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
                "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
            ]
            .iter()
            .map(|s| s.to_string()),
        );
    }

    #[cfg(target_os = "macos")]
    {
        const APPS: [&str; 5] = [
            "Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
            "Google Chrome.app/Contents/MacOS/Google Chrome",
            "Chromium.app/Contents/MacOS/Chromium",
            "Brave Browser.app/Contents/MacOS/Brave Browser",
            "Vivaldi.app/Contents/MacOS/Vivaldi",
        ];
        for app in APPS {
            candidates.push(format!("/Applications/{app}"));
            if let Some(home) = std::env::var_os("HOME") {
                candidates.push(format!("{}/Applications/{app}", home.to_string_lossy()));
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        for bin in ["microsoft-edge", "google-chrome", "chromium", "chromium-browser"] {
            candidates.push(bin.to_string());
        }
    }

    candidates.into_iter().find(|p| {
        if p.contains('/') || p.contains('\\') {
            std::path::Path::new(p).exists()
        } else {
            // Linux 下按 PATH 查找
            std::env::var_os("PATH")
                .map(|paths| {
                    std::env::split_paths(&paths).any(|dir| dir.join(p).exists())
                })
                .unwrap_or(false)
        }
    })
}

#[tauri::command]
fn html_to_pdf(html: String, out_path: String) -> Result<String, String> {
    let edge = find_browser().ok_or_else(|| {
        "未找到 Edge 或 Chrome，无法导出 PDF（该功能依赖 Chromium 内核浏览器）".to_string()
    })?;

    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let html_path = std::env::temp_dir().join(format!("trailbook-{stamp}.html"));
    std::fs::write(&html_path, html).map_err(|e| format!("写入临时文件失败：{e}"))?;

    let raw_path = html_path.to_string_lossy().replace('\\', "/");
    // Windows 需要 file:///C:/...，类 Unix 的绝对路径自身以 / 开头，只需 file://
    let file_url = if raw_path.starts_with('/') {
        format!("file://{raw_path}")
    } else {
        format!("file:///{raw_path}")
    };
    let pdf_arg = format!("--print-to-pdf={out_path}");

    let mut last_error = String::new();
    for mode in ["--headless=new", "--headless"] {
        let _ = std::fs::remove_file(&out_path);
        let result = std::process::Command::new(&edge)
            .args([
                mode,
                "--disable-gpu",
                "--no-sandbox",
                "--no-pdf-header-footer",
                &pdf_arg,
                &file_url,
            ])
            .output();

        match result {
            Ok(output) => {
                if std::path::Path::new(&out_path).exists() {
                    let _ = std::fs::remove_file(&html_path);
                    return Ok(out_path);
                }
                last_error = truncate(&String::from_utf8_lossy(&output.stderr), 300);
            }
            Err(e) => last_error = e.to_string(),
        }
    }

    let _ = std::fs::remove_file(&html_path);
    Err(format!("PDF 生成失败：{last_error}"))
}

#[tauri::command]
fn open_dir(path: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "init",
            sql: INIT_SQL,
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "add entry progress",
            sql: "ALTER TABLE entry ADD COLUMN progress TEXT;",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "task and daily task update",
            sql: "CREATE TABLE IF NOT EXISTS task (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  completed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_task_status ON task(status);
CREATE INDEX IF NOT EXISTS idx_task_project ON task(project_id);
CREATE TABLE IF NOT EXISTS task_update (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL,
  entry_date TEXT NOT NULL,
  progress TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (task_id, entry_date)
);
CREATE INDEX IF NOT EXISTS idx_task_update_date ON task_update(entry_date);",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "template options and multiple templates",
            sql: "ALTER TABLE template ADD COLUMN options TEXT NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS idx_template_kind ON template(kind);",
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "compact task status template",
            sql: "INSERT INTO template (kind, name, body, options, is_default)
SELECT DISTINCT kind, '任务→状态（按项目）', '# {{title}}

> {{range}} ｜ 记录 {{count}} 条

{{by_project_compact}}', '{}', 0 FROM template;",
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:trailbook.db", migrations)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            save_text_file,
            save_binary_file,
            data_dir,
            open_dir,
            ai_chat,
            html_to_pdf
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
