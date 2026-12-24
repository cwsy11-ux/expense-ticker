import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import webhookHandler from './api/webhook/transaction';

interface NodeReadableReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  on(event: 'data', cb: (chunk: unknown) => void): void;
  on(event: 'end', cb: () => void): void;
  on(event: 'error', cb: (err: unknown) => void): void;
}

interface NodeWritableRes {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(chunk?: string): void;
}

function readRawBody(req: NodeReadableReq): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += String(chunk);
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function localWebhookPlugin(): Plugin {
  const attachMiddleware = (middlewares: {
    use: (
      path: string,
      fn: (req: NodeReadableReq, res: NodeWritableRes) => void
    ) => void;
  }) => {
    middlewares.use('/api/webhook/transaction', async (req, res) => {
      const rawBody =
        req.method === 'POST' ? await readRawBody(req).catch(() => '') : '';
      await webhookHandler(
        {
          method: req.method,
          body: rawBody,
          headers: req.headers,
        },
        res
      );
    });
  };

  return {
    name: 'local-webhook-api',
    configureServer(server) {
      attachMiddleware(
        server.middlewares as unknown as Parameters<typeof attachMiddleware>[0]
      );
    },
    configurePreviewServer(server) {
      attachMiddleware(
        server.middlewares as unknown as Parameters<typeof attachMiddleware>[0]
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localWebhookPlugin()],
});
