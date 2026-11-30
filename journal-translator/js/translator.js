/**
 * Hybrid Cascade Translator
 * Primary: Local Offline NMT (Xenova/opus-mt-en-id in Web Worker) for 100% of prose blocks.
 * Secondary: OpenRouter Free AI Compressor ONLY for blocks that overflow availableHeight
 *            when an OpenRouter API key is configured.
 */

import { protectTerms, restoreTerms } from './glossary.js';

export class HybridTranslator {
  constructor(config) {
    this.config = config;
    this.worker = null;
    this.msgId = 0;
    this.pending = new Map();
    this.isReady = false;
    this.unavailableModels = new Set();
    this.authFailedProviders = new Set();
    this.rateLimitedUntil = new Map();
  }

  updateConfig(config) {
    this.config = config;
    this.unavailableModels.clear();
    this.authFailedProviders.clear();
    this.rateLimitedUntil.clear();
  }

  async init(onProgress = () => {}) {
    if (this.isReady && this.worker) return;

    if (!this.worker) {
      this.worker = new Worker('./js/localWorker.js?v=4', { type: 'module' });
      this.worker.addEventListener('message', (e) => {
        const { id, type, progress, translatedText, error, crossOriginIsolated } = e.data;
        const entry = this.pending.get(id);
        if (!entry) return;

        if (type === 'progress') {
          onProgress(progress);
        } else if (type === 'ready') {
          this.pending.delete(id);
          entry.resolve({ crossOriginIsolated });
        } else if (type === 'result') {
          this.pending.delete(id);
          entry.resolve(translatedText);
        } else if (type === 'error') {
          this.pending.delete(id);
          entry.reject(new Error(error));
        }
      });
    }

    const { model_id, quantized } = this.config.translation.local_model;
    await this._send('init', { modelId: model_id, quantized });
    this.isReady = true;
  }

  _send(type, payload) {
    return new Promise((resolve, reject) => {
      const id = ++this.msgId;
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, type, payload });
    });
  }

  /**
   * Build ordered list of active AI providers (OpenRouter primary, then configured fallbacks).
   */
  _getActiveProviders() {
    const aiCfg = this.config.translation?.ai_compressor;
    if (!aiCfg?.enabled) return [];

    const providers = [];
    const orKey = (aiCfg.openrouter_api_key || '').trim();
    if (orKey && !this.authFailedProviders.has('openrouter')) {
      providers.push({
        id: 'openrouter',
        name: 'OpenRouter',
        base_url: aiCfg.base_url || 'https://openrouter.ai/api/v1/chat/completions',
        api_key: orKey,
        model: aiCfg.model || 'openrouter/free',
        fallback_models: [...(aiCfg.fallback_models || []), 'openrouter/free'],
      });
    }

    for (const fb of aiCfg.fallback_providers || []) {
      if (!fb || fb.enabled === false) continue;
      if (this.authFailedProviders.has(fb.id)) continue;

      const apiKey = (fb.api_key || '').trim();
      if (!apiKey) continue;

      let baseUrl = (fb.base_url || '').trim();
      if (fb.id === 'cloudflare') {
        const accountId = (fb.account_id || '').trim();
        if (!accountId) continue;
        baseUrl = baseUrl.replace('{account_id}', accountId);
      }
      if (!baseUrl) continue;

      providers.push({
        id: fb.id,
        name: fb.name || fb.id,
        base_url: baseUrl,
        api_key: apiKey,
        model: fb.model,
        fallback_models: fb.fallback_models || [],
      });
    }

    return providers;
  }

  /**
   * Call OpenAI-compatible chat completions across active providers with 429 cooldown & fallback.
   */
  async _callChatCompletion(messages, { temperature = 0.2 } = {}) {
    const aiCfg = this.config.translation.ai_compressor;
    const providers = this._getActiveProviders();
    if (providers.length === 0) return null;

    const maxRetries = aiCfg.max_retries ?? 3;
    const baseDelay = aiCfg.retry_delay_ms ?? 1500;
    const now = Date.now();

    for (const provider of providers) {
      const cooldownUntil = this.rateLimitedUntil.get(provider.id) || 0;
      if (now < cooldownUntil) continue;

      const candidates = [provider.model, ...(provider.fallback_models || [])].filter(Boolean);
      const models = [...new Set(candidates)].filter(
        (m) => !this.unavailableModels.has(`${provider.id}:${m}`)
      );
      if (models.length === 0) continue;

      for (const model of models) {
        let hitRateLimit = false;
        for (let attempt = 0; attempt < maxRetries; attempt++) {
          try {
            const response = await fetch(provider.base_url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${provider.api_key}`,
              },
              body: JSON.stringify({
                model,
                messages,
                temperature,
              }),
            });

            if (response.status === 429) {
              hitRateLimit = true;
              const delay = baseDelay * Math.pow(2, attempt);
              await new Promise((r) => setTimeout(r, delay));
              continue;
            }

            if (response.status === 401 || response.status === 403) {
              this.authFailedProviders.add(provider.id);
              console.warn(
                `[translator] ${provider.name} API key rejected (HTTP ${response.status}); disabling for this session.`
              );
              break;
            }

            if (response.status === 404) {
              this.unavailableModels.add(`${provider.id}:${model}`);
              console.warn(
                `[translator] ${provider.name} model "${model}" returned 404 (unavailable) and will be skipped.`
              );
              break;
            }

            if (!response.ok) {
              break;
            }

            const data = await response.json();
            const content = data?.choices?.[0]?.message?.content?.trim();
            if (content) {
              return { content, provider: provider.name, model };
            }
          } catch (err) {
            console.warn(
              `[translator] ${provider.name} attempt failed (${model}):`,
              err?.message || err
            );
          }
        }

        if (this.authFailedProviders.has(provider.id)) break;
        if (hitRateLimit) {
          this.rateLimitedUntil.set(provider.id, Date.now() + 60_000);
          console.warn(
            `[translator] ${provider.name} rate-limited (429); cooling down 60s and trying next fallback provider.`
          );
          break;
        }
      }
    }

    return null;
  }

  /**
   * Call AI API to condense an overflowing Indonesian translation.
   */
  async _compressWithAI(indonesianText, maxChars) {
    const systemPrompt =
      'You are an academic Indonesian editor (EYD V). Condense the provided Indonesian academic text ' +
      `so its length is at most ${maxChars} characters without losing technical meaning. ` +
      'STRICT DATA INTEGRITY: Never alter, round, omit, or invent any numbers, statistics, percentages, years, metrics, or factual claims from the text. ' +
      'CRITICAL: Preserve all __GLOSS_N__ placeholder tokens exactly as written. Return ONLY the condensed Indonesian text.';

    const res = await this._callChatCompletion(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: indonesianText },
      ],
      { temperature: 0.2 }
    );
    return res ? res.content : null;
  }

  /**
   * Call AI API in batches to polish local Indonesian NMT drafts into
   * natural, fluent, EYD V academic Indonesian with proper SPOK word order.
   * @param {Array<{id: string|number, en: string, id_draft: string, maxChars: number}>} items
   * @returns {Promise<Map<string, string>>}
   */
  async _polishBatchWithAI(items) {
    const resultMap = new Map();
    if (!items || items.length === 0) return resultMap;

    const systemPrompt =
      'You are a native Indonesian academic translator and editor (EYD V / KBBI). ' +
      'Given a JSON array of items { id, en, id_draft, maxChars }, rewrite each id_draft ' +
      '(referring to en for exact meaning) into natural, fluent, clear Indonesian with proper ' +
      'Indonesian word order (SPOK) that is easy for native Indonesian readers to understand. ' +
      'STRICT RULES: ' +
      '(1) Never alter, round, omit, or invent any numbers, percentages, years, or metrics; ' +
      '(2) Preserve all __GLOSS_N__ placeholders verbatim; ' +
      '(3) Keep each output concise (ideally <= maxChars characters); ' +
      '(4) Return ONLY a valid JSON object mapping each id (as string key) to its polished Indonesian string, ' +
      'with no markdown fences or extra commentary.';

    const res = await this._callChatCompletion(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: JSON.stringify(items) },
      ],
      { temperature: 0.2 }
    );
    if (!res?.content) return resultMap;

    try {
      const content = res.content
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      const parsed = JSON.parse(content);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string' && v.trim()) {
            resultMap.set(String(k), v.trim());
          }
        }
      }
    } catch (err) {
      console.warn(
        `[translator] ${res.provider} batch polish JSON parse failed:`,
        err?.message || err
      );
    }

    return resultMap;
  }

  /**
   * Map __GLOSS_N__ tokens to collision-free numeric sentinels so MarianMT
   * preserves them without garbling underscores/letters.
   */
  _encodeNumericSentinels(maskedText) {
    let base = 7311;
    while (maskedText.includes(String(base).slice(0, 2))) {
      base += 100;
    }

    const sentinelToGloss = new Map();
    const shieldedText = maskedText.replace(/__GLOSS_(\d+)__/g, (_, idxStr) => {
      const idx = Number.parseInt(idxStr, 10);
      const sentinel = String(base + idx);
      sentinelToGloss.set(sentinel, `__GLOSS_${idx}__`);
      return sentinel;
    });

    return { shieldedText, sentinelToGloss };
  }

  _decodeNumericSentinels(translatedText, sentinelToGloss) {
    if (!translatedText || sentinelToGloss.size === 0) return translatedText;
    let restored = translatedText;
    const unmatched = [];

    for (const [sentinel, glossToken] of sentinelToGloss.entries()) {
      const flexiblePattern = sentinel.split('').join('[\\s.,]?');
      const regex = new RegExp(`(?<!\\d)${flexiblePattern}(?!\\d)`, 'g');
      let matched = false;
      restored = restored.replace(regex, () => {
        matched = true;
        return glossToken;
      });
      if (!matched) {
        unmatched.push([sentinel, glossToken]);
      }
    }

    if (unmatched.length > 0) {
      const prefixCounts = new Map();
      for (const [sentinel] of unmatched) {
        const prefix = sentinel.slice(0, 3);
        prefixCounts.set(prefix, (prefixCounts.get(prefix) || 0) + 1);
      }

      for (const [sentinel, glossToken] of unmatched) {
        const prefix = sentinel.slice(0, 3);
        if (sentinelToGloss.size === 1 || prefixCounts.get(prefix) === 1) {
          const prefixRegex = new RegExp(`(?<!\\d)${prefix}(?!\\d)`, 'g');
          restored = restored.replace(prefixRegex, glossToken);
        }
      }
    }

    return restored;
  }

  /**
   * Extract multi-digit numeric tokens and normalize away thousand/decimal separators
   * (., ,, ', ’, non-breaking/narrow spaces) so EN/Swiss/ID formats compare cleanly.
   */
  _extractNormalizedNumbers(text) {
    if (!text) return [];
    const matches = text.match(/\d+(?:[.,'’\u2018\u2019\u00A0\u202F]\d+)*/g) || [];
    return matches
      .map((m) => m.replace(/[.,'’\u2018\u2019\u00A0\u202F]/g, ''))
      .filter((digits) => digits.length >= 2);
  }

  /**
   * Return true if translatedText introduces any multi-digit number not present in sourceText.
   */
  _hasFabricatedNumbers(sourceText, translatedText) {
    const translatedNums = this._extractNormalizedNumbers(translatedText);
    if (translatedNums.length === 0) return false;

    const sourceDigits = (sourceText || '').replace(/[.,'’\u2018\u2019\u00A0\u202F\s]/g, '');
    const sourceNums = new Set(this._extractNormalizedNumbers(sourceText));

    for (const num of translatedNums) {
      if (!sourceNums.has(num) && !sourceDigits.includes(num)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Remove only multi-digit numeric tokens from translatedText that do not exist in sourceText,
   * preserving the rest of the Indonesian translation.
   */
  _stripFabricatedNumbers(sourceText, translatedText) {
    if (!translatedText) return translatedText;
    const sourceDigits = (sourceText || '').replace(/[.,'’\u2018\u2019\u00A0\u202F\s]/g, '');
    const sourceNums = new Set(this._extractNormalizedNumbers(sourceText));

    return translatedText
      .replace(/\d+(?:[.,'’\u2018\u2019\u00A0\u202F]\d+)*/g, (token) => {
        const digits = token.replace(/[.,'’\u2018\u2019\u00A0\u202F]/g, '');
        if (digits.length < 2 || sourceNums.has(digits) || sourceDigits.includes(digits)) {
          return token;
        }
        return '';
      })
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([.,;:!?])/g, '$1')
      .trim();
  }

  /**
   * Return true if any numeric sentinel or raw __GLOSS_N__ placeholder leaked into text.
   */
  _hasLeakedSentinels(text, sentinelToGloss) {
    if (!text) return false;
    if (/__GLOSS_\d+__/i.test(text)) return true;
    for (const sentinel of sentinelToGloss.keys()) {
      const regex = new RegExp(`(?<!\\d)${sentinel}(?!\\d)`);
      if (regex.test(text)) return true;
    }
    return false;
  }

  /**
   * Translate all blocks on a page using Local NMT + Conditional OpenRouter Overflow Compression.
   * @param {Array} blocks
   * @param {Function} measureOverflowFn - (block, translatedText) => boolean (true if overflows)
   * @param {Function} shouldStopFn - () => boolean
   */
  async translatePageBlocks(blocks, measureOverflowFn, shouldStopFn = () => false) {
    const terms = this.config.glossary?.custom_terms || [];
    const caseSensitive = Boolean(this.config.glossary?.case_sensitive);
    const aiEnabled = Boolean(
      this.config.translation?.ai_compressor?.enabled && this._getActiveProviders().length > 0
    );

    const polishFluency = Boolean(
      aiEnabled && this.config.translation?.ai_compressor?.polish_fluency !== false
    );

    let localCount = 0;
    let aiCompressedCount = 0;
    const drafts = [];

    for (const block of blocks) {
      if (shouldStopFn()) break;

      // 1. Glossary protection
      const { maskedText, map } = protectTerms(block.text, terms, caseSensitive);

      // 2. Primary Engine: Local Offline NMT (with MarianMT-safe numeric sentinels)
      const { shieldedText, sentinelToGloss } = this._encodeNumericSentinels(maskedText);
      const rawTranslated = await this._send('translate', { text: shieldedText });
      const translatedMasked = this._decodeNumericSentinels(rawTranslated, sentinelToGloss);
      localCount++;

      let finalText = restoreTerms(translatedMasked, map);

      // 2b. Numeric & Sentinel Integrity Guard
      if (
        this._hasFabricatedNumbers(block.text, finalText) ||
        this._hasLeakedSentinels(finalText, sentinelToGloss)
      ) {
        const directRetry = await this._send('translate', { text: block.text });
        if (!this._hasFabricatedNumbers(block.text, directRetry)) {
          console.warn(
            `[translator] Sentinel/number anomaly on block ${block.id}; used direct translation fallback.`
          );
          finalText = directRetry;
        } else {
          console.warn(
            `[translator] Fabricated number detected in local translation for block ${block.id}; stripped fabricated number tokens.`
          );
          finalText = this._stripFabricatedNumbers(block.text, directRetry);
        }
      }

      drafts.push({ block, maskedText, map, translatedMasked, finalText });
    }

    // 2c. Batched AI Fluency Polishing (if enabled & API key present)
    if (polishFluency && !shouldStopFn() && drafts.length > 0) {
      const CHUNK_SIZE = 10;
      for (let i = 0; i < drafts.length; i += CHUNK_SIZE) {
        if (shouldStopFn()) break;
        const chunk = drafts.slice(i, i + CHUNK_SIZE);
        const items = chunk.map((d) => ({
          id: String(d.block.id),
          en: d.maskedText,
          id_draft: d.translatedMasked,
          maxChars: d.block.maxChars,
        }));

        const polishedMap = await this._polishBatchWithAI(items);
        for (const d of chunk) {
          const polishedMasked = polishedMap.get(String(d.block.id));
          if (!polishedMasked) continue;

          const candidateText = restoreTerms(polishedMasked, d.map);
          if (
            !this._hasFabricatedNumbers(d.block.text, candidateText) &&
            !this._hasLeakedSentinels(candidateText, new Map())
          ) {
            d.finalText = candidateText;
            d.translatedMasked = polishedMasked;
            aiCompressedCount++;
          } else {
            console.warn(
              `[translator] OpenRouter polish altered numbers or placeholders on block ${d.block.id}; keeping local translation.`
            );
          }
        }
      }
    }

    // 3. Overflow Evaluation Gate & Conditional OpenRouter Compression
    const translatedBlocks = [];
    for (const d of drafts) {
      if (shouldStopFn()) break;
      let { finalText } = d;

      if (aiEnabled && measureOverflowFn(d.block, finalText)) {
        const compressedMasked = await this._compressWithAI(
          d.translatedMasked,
          d.block.maxChars
        );
        if (compressedMasked) {
          const candidateText = restoreTerms(compressedMasked, d.map);
          if (
            !this._hasFabricatedNumbers(d.block.text, candidateText) &&
            !this._hasLeakedSentinels(candidateText, new Map())
          ) {
            finalText = candidateText;
            aiCompressedCount++;
          } else {
            console.warn(
              `[translator] OpenRouter compression altered numbers or placeholders on block ${d.block.id}; keeping previous translation.`
            );
          }
        }
      }

      translatedBlocks.push({
        ...d.block,
        translatedText: finalText,
      });
    }

    return {
      blocks: translatedBlocks,
      stats: { localCount, aiCompressedCount },
    };
  }

  terminate() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.isReady = false;
      this.pending.clear();
    }
  }
}
