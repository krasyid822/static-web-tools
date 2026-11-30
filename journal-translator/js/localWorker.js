/**
 * Web Worker for Local Offline Translation (@huggingface/transformers)
 * Runs Xenova/opus-mt-en-id with automatic single-thread fallback when !crossOriginIsolated.
 */

import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1';

env.allowLocalModels = false;
env.useBrowserCache = true;
// Disable ONNX multi-threading and proxy workers when loading @huggingface/transformers
// from a cross-origin CDN, as browsers block nested cross-origin Worker construction.
// Inference already runs off the main thread inside this Web Worker.
env.backends.onnx.wasm.proxy = false;
env.backends.onnx.wasm.numThreads = 1;

let translator = null;
let currentModelId = null;

const ABBREVIATIONS = new Set([
  'e.g.',
  'i.e.',
  'et al.',
  'vs.',
  'fig.',
  'eq.',
  'dr.',
  'no.',
  'al.',
]);

/**
 * Split multi-sentence paragraphs into individual sentences without splitting
 * on common academic abbreviations, filenames, or decimal numbers.
 */
function splitIntoSentences(text) {
  const input = (text || '').trim();
  if (!input) return [];

  const sentences = [];
  let start = 0;
  const regex = /([.!?])\s+/g;
  let match;

  while ((match = regex.exec(input)) !== null) {
    const endIdx = match.index + 1; // include punctuation
    const beforePunct = input.slice(start, endIdx);
    const lastToken = beforePunct.split(/\s+/).pop()?.toLowerCase() || '';

    // Skip abbreviations (e.g., "et al.", "Fig.")
    if (ABBREVIATIONS.has(lastToken)) continue;
    // Also check two-word abbreviation "et al."
    if (lastToken === 'al.' && /\bet\s+al\.$/i.test(beforePunct)) continue;

    sentences.push(beforePunct.trim());
    start = match.index + match[0].length;
  }

  const tail = input.slice(start).trim();
  if (tail) sentences.push(tail);
  return sentences;
}

/**
 * Collapse pathological syllable loops and repeated multi-word clauses
 * produced by NMT decoding.
 */
function cleanRepetition(text) {
  if (!text) return text;
  return text
    .replace(/(.{2,6}?)\1{4,}/g, '$1')
    .replace(/(\b\S+(?:\s+\S+){2,8}\b)(?:\s+\1){2,}/gi, '$1');
}

self.addEventListener('message', async (event) => {
  const { id, type, payload } = event.data;

  try {
    if (type === 'init') {
      const { modelId = 'Xenova/opus-mt-en-id', quantized = true } = payload || {};

      if (!translator || currentModelId !== modelId) {
        translator = await pipeline('translation', modelId, {
          quantized,
          progress_callback: (progress) => {
            self.postMessage({ id, type: 'progress', progress });
          },
        });
        currentModelId = modelId;
      }

      self.postMessage({
        id,
        type: 'ready',
        crossOriginIsolated: Boolean(self.crossOriginIsolated),
      });
    } else if (type === 'translate') {
      if (!translator) {
        throw new Error('Local translation model is not initialized.');
      }
      const { text } = payload;
      const sentences = splitIntoSentences(text);
      const translatedParts = [];

      for (const sentence of sentences) {
        const maxNewTokens = Math.min(256, Math.max(64, Math.ceil(sentence.length * 1.5)));
        const result = await translator(sentence, {
          repetition_penalty: 1.25,
          no_repeat_ngram_size: 3,
          max_new_tokens: maxNewTokens,
        });
        const rawPart = Array.isArray(result)
          ? result[0]?.translation_text || ''
          : result?.translation_text || '';
        let cleaned = cleanRepetition(rawPart.trim());

        // Guard against NMT babbling/hallucination on short or noisy inputs
        if (cleaned.length > sentence.length * 2.5 + 40) {
          const tightResult = await translator(sentence, {
            repetition_penalty: 1.25,
            no_repeat_ngram_size: 3,
            max_new_tokens: Math.max(32, Math.ceil(sentence.length * 1.1)),
          });
          const tightRaw = Array.isArray(tightResult)
            ? tightResult[0]?.translation_text || ''
            : tightResult?.translation_text || '';
          const tightCleaned = cleanRepetition(tightRaw.trim());
          cleaned = tightCleaned.length <= sentence.length * 2.5 + 40 ? tightCleaned : sentence;
        }

        translatedParts.push(cleaned);
      }

      const translatedText = translatedParts.filter(Boolean).join(' ');
      self.postMessage({ id, type: 'result', translatedText });
    }
  } catch (err) {
    self.postMessage({
      id,
      type: 'error',
      error: err?.message || String(err),
    });
  }
});
