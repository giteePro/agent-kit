// ============================================================
// Storage — 文件系统持久化层
// ============================================================

import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  readdirSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import type { AuditResult, HandoverBaton, ContextSaverConfig } from "../core/types.js";
import {
  AUDIT_FILENAME,
  BATON_FILENAME,
  SELECTIONS_FILENAME,
  STATE_FILENAME,
} from "../core/constants.js";

/**
 * Storage — 管理 .context-saver/ 目录下的所有文件
 *
 * 目录结构：
 * .context-saver/
 * ├── state-{sessionId}.json      # Budget Tracker 状态
 * ├── audit-{sessionId}.json      # Sub-Agent 审计结果
 * ├── selections-{sessionId}.json # 用户选择
 * ├── baton-{sessionId}.md        # 交接棒
 * └── archive/                    # 已使用的交接棒归档
 */
export class Storage {
  private baseDir: string;

  constructor(config: ContextSaverConfig) {
    this.baseDir = config.storageDir;
  }

  // --- 初始化 ---

  ensureDir(): void {
    if (!existsSync(this.baseDir)) {
      mkdirSync(this.baseDir, { recursive: true });
    }
    const archiveDir = join(this.baseDir, "archive");
    if (!existsSync(archiveDir)) {
      mkdirSync(archiveDir, { recursive: true });
    }
  }

  // --- Audit Result ---

  saveAuditResult(sessionId: string, result: AuditResult): void {
    this.ensureDir();
    const path = join(this.baseDir, AUDIT_FILENAME(sessionId));
    writeFileSync(path, JSON.stringify(result, null, 2), "utf-8");
  }

  loadAuditResult(sessionId: string): AuditResult | null {
    const path = join(this.baseDir, AUDIT_FILENAME(sessionId));
    if (!existsSync(path)) return null;
    try {
      return JSON.parse(readFileSync(path, "utf-8")) as AuditResult;
    } catch {
      return null;
    }
  }

  // --- Baton ---

  saveBaton(sessionId: string, baton: HandoverBaton): void {
    this.ensureDir();
    // 保存 JSON 元数据
    const jsonPath = join(this.baseDir, `baton-${sessionId}.json`);
    writeFileSync(jsonPath, JSON.stringify(baton, null, 2), "utf-8");
    // 保存 Markdown 文本（方便用户直接查看）
    const mdPath = join(this.baseDir, BATON_FILENAME(sessionId));
    writeFileSync(mdPath, baton.handoverPrompt, "utf-8");
  }

  loadBaton(sessionId: string): HandoverBaton | null {
    const path = join(this.baseDir, `baton-${sessionId}.json`);
    if (!existsSync(path)) return null;
    try {
      return JSON.parse(readFileSync(path, "utf-8")) as HandoverBaton;
    } catch {
      return null;
    }
  }

  /**
   * 查找最新的交接棒（用于新会话加载）
   */
  findLatestBaton(): HandoverBaton | null {
    this.ensureDir();
    const files = readdirSync(this.baseDir)
      .filter((f) => f.startsWith("baton-") && f.endsWith(".json"))
      .sort()
      .reverse();

    if (files.length === 0) return null;

    try {
      return JSON.parse(
        readFileSync(join(this.baseDir, files[0]), "utf-8")
      ) as HandoverBaton;
    } catch {
      return null;
    }
  }

  // --- Selections ---

  saveSelections(sessionId: string, selectedIds: string[]): void {
    this.ensureDir();
    const path = join(this.baseDir, SELECTIONS_FILENAME(sessionId));
    writeFileSync(path, JSON.stringify(selectedIds, null, 2), "utf-8");
  }

  loadSelections(sessionId: string): string[] | null {
    const path = join(this.baseDir, SELECTIONS_FILENAME(sessionId));
    if (!existsSync(path)) return null;
    try {
      return JSON.parse(readFileSync(path, "utf-8")) as string[];
    } catch {
      return null;
    }
  }

  // --- Archive ---

  archiveBaton(sessionId: string): void {
    const jsonPath = join(this.baseDir, `baton-${sessionId}.json`);
    const mdPath = join(this.baseDir, BATON_FILENAME(sessionId));
    const archiveDir = join(this.baseDir, "archive");

    for (const path of [jsonPath, mdPath]) {
      if (existsSync(path)) {
        const filename = path.split("/").pop()!;
        const archived = join(archiveDir, filename);
        writeFileSync(archived, readFileSync(path, "utf-8"), "utf-8");
        unlinkSync(path);
      }
    }
  }

  // --- Cleanup ---

  /**
   * 清理指定 session 的所有文件
   */
  cleanSession(sessionId: string): void {
    const patterns = [
      STATE_FILENAME(sessionId),
      AUDIT_FILENAME(sessionId),
      SELECTIONS_FILENAME(sessionId),
      `baton-${sessionId}.json`,
      BATON_FILENAME(sessionId),
    ];

    for (const filename of patterns) {
      const path = join(this.baseDir, filename);
      if (existsSync(path)) {
        unlinkSync(path);
      }
    }
  }
}
