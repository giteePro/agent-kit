// ============================================================
// Transcript Reader — 读取 JSONL transcript 文件并增量计数 Token
// ============================================================

import { readFileSync, existsSync } from "node:fs";
import { countTokens } from "./token-counter.js";

interface TranscriptLine {
  type?: string;
  role?: string;
  content?: string;
  message?: {
    role?: string;
    content?: string;
  };
  [key: string]: unknown;
}

export interface TokenCount {
  totalTokens: number;
  messageCount: number;
  /** 换行符数量 (用于增量追踪) */
  lineCount: number;
}

/**
 * Transcript Reader — 增量读取 JSONL 文件并计算 Token
 *
 * Claude Code 的 transcript 文件是 JSONL 格式，每行一条消息。
 * 每次 Hook 调用是独立进程，所以需要基于行数做增量计算：
 * - 首次读取全部内容并计数
 * - 后续只读取新增行并累加
 */
export class TranscriptReader {
  private cache = new Map<string, { lineCount: number; totalTokens: number }>();

  /**
   * 读取 transcript 文件并计算 Token 总数
   * @param transcriptPath JSONL 文件路径
   * @param forceFull 是否强制全量重算 (默认 false，增量)
   */
  getCount(transcriptPath: string, forceFull = false): TokenCount {
    if (!existsSync(transcriptPath)) {
      return { totalTokens: 0, messageCount: 0, lineCount: 0 };
    }

    const cached = forceFull ? undefined : this.cache.get(transcriptPath);

    try {
      const content = readFileSync(transcriptPath, "utf-8");
      if (!content.trim()) {
        return { totalTokens: 0, messageCount: 0, lineCount: 0 };
      }

      const lines = content.split("\n").filter((l) => l.trim());
      const totalLines = lines.length;

      // 增量计算：只处理新增行
      const startLine = cached ? cached.lineCount : 0;
      let incrementalTokens = 0;
      let newMessages = 0;

      for (let i = startLine; i < totalLines; i++) {
        try {
          const parsed: TranscriptLine = JSON.parse(lines[i]);
          const text = extractText(parsed);
          if (text) {
            incrementalTokens += countTokens(text);
            newMessages++;
          }
        } catch {
          // 跳过无法解析的行
        }
      }

      const totalTokens = (cached ? cached.totalTokens : 0) + incrementalTokens;

      // 更新缓存
      this.cache.set(transcriptPath, {
        lineCount: totalLines,
        totalTokens,
      });

      return {
        totalTokens,
        messageCount: newMessages + (cached ? 0 : 0), // 总消息数需全量才知道
        lineCount: totalLines,
      };
    } catch (error) {
      // 文件可能被锁定，返回缓存值或 0
      if (cached) {
        return {
          totalTokens: cached.totalTokens,
          messageCount: 0,
          lineCount: cached.lineCount,
        };
      }
      return { totalTokens: 0, messageCount: 0, lineCount: 0 };
    }
  }

  /**
   * 强制全量重新计算 (文件内容可能被外部修改)
   */
  forceRecount(transcriptPath: string): TokenCount {
    this.cache.delete(transcriptPath);
    return this.getCount(transcriptPath, true);
  }

  /**
   * 重置所有缓存
   */
  reset(): void {
    this.cache.clear();
  }

  /**
   * 获取缓存状态 (用于调试)
   */
  getCacheStats(): { path: string; lines: number; tokens: number }[] {
    return Array.from(this.cache.entries()).map(([path, data]) => ({
      path,
      lines: data.lineCount,
      tokens: data.totalTokens,
    }));
  }
}

// --- 内部辅助 ---

/**
 * 从 transcript JSONL 行中提取文本内容
 * 兼容多种可能的消息格式
 */
function extractText(line: TranscriptLine): string | null {
  // 格式 1: { type: "message", message: { role, content } }
  if (line.message?.content) {
    return typeof line.message.content === "string"
      ? line.message.content
      : JSON.stringify(line.message.content);
  }

  // 格式 2: { role: "user"|"assistant", content: "..." }
  if (line.content) {
    return typeof line.content === "string"
      ? line.content
      : JSON.stringify(line.content);
  }

  // 格式 3: 工具调用结果
  if (line.type === "tool_result" && line.content) {
    return typeof line.content === "string"
      ? line.content
      : JSON.stringify(line.content);
  }

  return null;
}
