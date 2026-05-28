// ============================================================
// Sub-Agent Client — 多 Provider LLM 客户端
// ============================================================

import type { AuditRequest, AuditResult, ContextSaverConfig } from "../core/types.js";
import { buildAuditUserPrompt, getAuditSystemPrompt } from "./audit-prompt.js";
import { parseAuditResponse } from "./response-parser.js";
import {
  ENV_API_KEY,
  ENV_OPENAI_KEY,
  ENV_ANTHROPIC_KEY,
} from "../core/constants.js";

/**
 * 调用 Sub-Agent 执行审计
 *
 * 支持 OpenAI、Anthropic、Ollama、自定义端点
 */
export async function callSubAgent(
  request: AuditRequest,
  config: ContextSaverConfig
): Promise<AuditResult> {
  const systemPrompt = getAuditSystemPrompt();
  const userPrompt = buildAuditUserPrompt(request);

  switch (config.subAgentProvider) {
    case "openai":
      return callOpenAI(systemPrompt, userPrompt, config);
    case "anthropic":
      return callAnthropic(systemPrompt, userPrompt, config);
    case "ollama":
      return callOllama(systemPrompt, userPrompt, config);
    case "custom":
      return callCustom(systemPrompt, userPrompt, config);
    default:
      throw new Error(`Unknown provider: ${config.subAgentProvider}`);
  }
}

// --- API Key 解析 ---

function getApiKey(config: ContextSaverConfig): string {
  // 优先级：CONTEXT_SAVER_API_KEY → Provider 特定 key → config 文件
  const keys = [
    process.env[ENV_API_KEY],
    config.subAgentProvider === "openai" ? process.env[ENV_OPENAI_KEY] : undefined,
    config.subAgentProvider === "anthropic" ? process.env[ENV_ANTHROPIC_KEY] : undefined,
    config.subAgentApiKey,
  ];
  const key = keys.find((k) => k && k.length > 0);
  if (!key) {
    throw new Error(
      `No API key found. Set ${ENV_API_KEY}, ${ENV_OPENAI_KEY}, or ${ENV_ANTHROPIC_KEY} env variable.`
    );
  }
  return key;
}

// --- OpenAI ---

async function callOpenAI(
  systemPrompt: string,
  userPrompt: string,
  config: ContextSaverConfig
): Promise<AuditResult> {
  const apiKey = getApiKey(config);

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: config.subAgentModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.1, // 低温度确保稳定 JSON 输出
      max_tokens: 4000,
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`OpenAI API error (${response.status}): ${errorBody}`);
  }

  const data = await response.json() as {
    choices: Array<{ message: { content: string } }>;
  };
  const content = data.choices[0]?.message?.content;

  if (!content) {
    throw new Error("Empty response from OpenAI");
  }

  return parseAuditResponse(content);
}

// --- Anthropic ---

async function callAnthropic(
  systemPrompt: string,
  userPrompt: string,
  config: ContextSaverConfig
): Promise<AuditResult> {
  const apiKey = getApiKey(config);

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({
      model: config.subAgentModel,
      max_tokens: 4000,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
      temperature: 0.1,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Anthropic API error (${response.status}): ${errorBody}`);
  }

  const data = await response.json() as {
    content: Array<{ type: string; text: string }>;
  };
  const content = data.content
    ?.filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");

  if (!content) {
    throw new Error("Empty response from Anthropic");
  }

  return parseAuditResponse(content);
}

// --- Ollama ---

async function callOllama(
  systemPrompt: string,
  userPrompt: string,
  config: ContextSaverConfig
): Promise<AuditResult> {
  const endpoint = config.subAgentEndpoint || "http://localhost:11434";

  const response = await fetch(`${endpoint}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: config.subAgentModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      stream: false,
      options: { temperature: 0.1 },
      format: "json",
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Ollama API error (${response.status}): ${errorBody}`);
  }

  const data = await response.json() as {
    message: { content: string };
  };
  const content = data.message?.content;

  if (!content) {
    throw new Error("Empty response from Ollama");
  }

  return parseAuditResponse(content);
}

// --- Custom (OpenAI-compatible endpoint) ---

async function callCustom(
  systemPrompt: string,
  userPrompt: string,
  config: ContextSaverConfig
): Promise<AuditResult> {
  const apiKey = config.subAgentApiKey || "";
  const endpoint = config.subAgentEndpoint;

  if (!endpoint) {
    throw new Error("Custom provider requires subAgentEndpoint in config");
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  const response = await fetch(`${endpoint}/v1/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: config.subAgentModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.1,
      max_tokens: 4000,
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Custom API error (${response.status}): ${errorBody}`);
  }

  const data = await response.json() as {
    choices: Array<{ message: { content: string } }>;
  };
  const content = data.choices[0]?.message?.content;

  if (!content) {
    throw new Error("Empty response from custom endpoint");
  }

  return parseAuditResponse(content);
}
