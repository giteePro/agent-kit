// ============================================================
// Budget Tracker — Token 预算追踪器，含磁盘持久化
// ============================================================

import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import type { TokenBudget, TokenSnapshot, ContextSaverConfig } from "../core/types.js";

export interface BudgetState {
  sessionId: string;
  maxTokens: number;
  warningThreshold: number;
  auditThreshold: number;
  currentUsage: number;
  lastSnapshot: TokenSnapshot | null;
  snapshots: TokenSnapshot[];
  updatedAt: string;
}

/**
 * Budget Tracker — 追踪 Token 使用量并判断是否触发审计
 *
 * 关键设计：每次 Hook 调用是独立 Node.js 进程，所以状态必须持久化到磁盘。
 * 使用 JSON 文件存储状态，路径为 <storageDir>/state-<sessionId>.json
 */
export class BudgetTracker {
  private statePath: string;

  constructor(
    private config: ContextSaverConfig,
    sessionId: string
  ) {
    this.statePath = join(
      config.storageDir,
      `state-${sessionId}.json`
    );
  }

  // --- 核心操作 ---

  /**
   * 用新的 Token 快照更新预算追踪
   */
  update(snapshot: TokenSnapshot): BudgetState {
    const state = this.loadState();

    state.currentUsage = snapshot.totalTokens;
    state.lastSnapshot = snapshot;
    state.snapshots.push(snapshot);
    // 只保留最近 100 个快照，防止文件膨胀
    if (state.snapshots.length > 100) {
      state.snapshots = state.snapshots.slice(-100);
    }
    state.updatedAt = new Date().toISOString();

    this.saveState(state);
    return state;
  }

  /**
   * 直接设置当前 Token 用量 (来自 Hook 数据)
   */
  setUsage(totalTokens: number, source: TokenSnapshot["source"]): BudgetState {
    const state = this.loadState();
    const snapshot: TokenSnapshot = {
      timestamp: new Date().toISOString(),
      totalTokens,
      budget: state.maxTokens,
      percentage: totalTokens / state.maxTokens,
      source,
      sessionId: state.sessionId,
    };
    return this.update(snapshot);
  }

  // --- 状态查询 ---

  getUsage(): BudgetState {
    return this.loadState();
  }

  getPercentage(): number {
    const state = this.loadState();
    return state.currentUsage / state.maxTokens;
  }

  isWarning(): boolean {
    return this.getPercentage() >= this.config.warningThreshold;
  }

  isAuditNeeded(): boolean {
    return this.getPercentage() >= this.config.auditThreshold;
  }

  isCritical(): boolean {
    return this.getPercentage() >= 0.95;
  }

  getTokenBudget(): TokenBudget {
    const state = this.loadState();
    return {
      maxTokens: state.maxTokens,
      warningThreshold: state.warningThreshold,
      auditThreshold: state.auditThreshold,
      currentUsage: state.currentUsage,
    };
  }

  // --- 持久化 ---

  private loadState(): BudgetState {
    if (existsSync(this.statePath)) {
      try {
        const raw = readFileSync(this.statePath, "utf-8");
        return JSON.parse(raw) as BudgetState;
      } catch {
        // 文件损坏，重建
      }
    }
    return this.createInitialState();
  }

  private saveState(state: BudgetState): void {
    const dir = join(this.statePath, "..");
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(this.statePath, JSON.stringify(state, null, 2), "utf-8");
  }

  private createInitialState(): BudgetState {
    return {
      sessionId: this.statePath.match(/state-(.+)\.json$/)?.[1] ?? "unknown",
      maxTokens: this.config.maxContextTokens,
      warningThreshold: this.config.warningThreshold,
      auditThreshold: this.config.auditThreshold,
      currentUsage: 0,
      lastSnapshot: null,
      snapshots: [],
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * 获取状态文件路径
   */
  getStatePath(): string {
    return this.statePath;
  }
}
