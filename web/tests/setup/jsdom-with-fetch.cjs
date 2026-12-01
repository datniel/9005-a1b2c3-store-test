/**
 * jsdom environment + Node's fetch API, which RTK Query's fetchBaseQuery needs.
 * Relative URLs ("/api/...") are resolved against http://localhost like in a browser.
 */
const { TestEnvironment } = require('jest-environment-jsdom');

class JsdomWithFetchEnvironment extends TestEnvironment {
  constructor(config, context) {
    super(config, context);
    const NodeRequest = Request;
    class RelativeRequest extends NodeRequest {
      constructor(input, init) {
        const url = typeof input === 'string' && input.startsWith('/') ? `http://localhost${input}` : input;
        super(url, init);
      }
    }
    Object.assign(this.global, {
      fetch,
      Request: RelativeRequest,
      Response,
      Headers,
      AbortController,
      AbortSignal,
      TextEncoder,
      TextDecoder,
      structuredClone,
    });
  }
}

module.exports = JsdomWithFetchEnvironment;
