import {handleUpload} from '@vercel/blob/client';
import {authorize, reply, failure, method} from '../lib/http.js';
import {validMediaId, mediaLimit, mediaTypes} from '../lib/validation.js';
export function createMediaHandler({authorizeRequest = authorize} = {}) {
  return async function handler(req, res) {
    if (req.method !== 'POST') return method(res, 'POST');
    try {
      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const result = await handleUpload({
        body, request: req,
        onBeforeGenerateToken: async pathname => {
          await authorizeRequest(req);
          if (!validMediaId(pathname)) throw Object.assign(new Error('Unsupported filename.'), {status: 400});
          return {
            allowedContentTypes: [mediaTypes[pathname.split('.').pop()]],
            maximumSizeInBytes: mediaLimit, addRandomSuffix: false, allowOverwrite: false,
            validUntil: Date.now() + 10 * 60 * 1000,
          };
        },
      });
      return reply(res, 200, result);
    } catch (error) {
      if (error instanceof SyntaxError) return reply(res, 400, {error: 'Invalid JSON.'});
      return failure(res, error);
    }
  };
}

export default createMediaHandler();
